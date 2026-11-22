'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { ImpactStyle } from '@capacitor/haptics';
import {
  Calculator as CalcIcon,
  X,
  Copy,
  Check,
  Delete,
  CornerDownLeft,
  Users,
} from 'lucide-react';

interface QuickCalculatorProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyResult?: (result: number) => void;
  initialValue?: number | string;
  title?: string;
}

export function QuickCalculator({
  isOpen,
  onClose,
  onApplyResult,
  initialValue,
  title = 'Quick Split Calculator',
}: QuickCalculatorProps) {
  const { preferences, triggerHaptic } = useTheme();
  const [expression, setExpression] = useState<string>('');
  const [result, setResult] = useState<string>('0');
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      if (initialValue && !isNaN(Number(initialValue)) && Number(initialValue) > 0) {
        setExpression(String(initialValue));
        setResult(String(initialValue));
      } else {
        setExpression('');
        setResult('0');
      }
      setCopied(false);
    }
  }, [isOpen, initialValue]);

  // Safe evaluation of simple math (+, -, *, /, %)
  const evaluateExpression = useCallback((expr: string): string => {
    try {
      if (!expr || expr.trim() === '') return '0';
      // Replace display symbols with JS math operators
      let sanitized = expr
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/%/g, '/100');

      // Only allow safe math characters: digits, ., +, -, *, /, (, )
      if (!/^[0-9+\-*/().\s]+$/.test(sanitized)) {
        return '0';
      }

      // Avoid trailing operator errors
      while (['+', '-', '*', '/'].includes(sanitized.slice(-1))) {
        sanitized = sanitized.slice(0, -1);
      }
      if (!sanitized) return '0';

      // Use Function constructor in safe regex sandbox
      // eslint-disable-next-line no-new-func
      const evalResult = new Function(`return (${sanitized})`)();
      if (typeof evalResult === 'number' && !isNaN(evalResult) && isFinite(evalResult)) {
        const rounded = Math.round(evalResult * 100) / 100;
        return rounded.toString();
      }
      return '0';
    } catch {
      return '0';
    }
  }, []);

  const handleInput = useCallback((char: string) => {
    triggerHaptic(ImpactStyle.Light);
    setExpression((prev) => {
      let next = prev;
      if (['+', '-', '×', '÷'].includes(char)) {
        if (!prev) {
          next = result !== '0' ? result + char : '0' + char;
        } else if (['+', '-', '×', '÷'].includes(prev.slice(-1))) {
          next = prev.slice(0, -1) + char;
        } else {
          next = prev + char;
        }
      } else if (char === '.') {
        const lastNumber = prev.split(/[+\-×÷]/).pop() || '';
        if (lastNumber.includes('.')) return prev;
        next = prev + '.';
      } else {
        next = prev + char;
      }
      setResult(evaluateExpression(next));
      return next;
    });
  }, [evaluateExpression, result, triggerHaptic]);

  const handleClear = () => {
    triggerHaptic(ImpactStyle.Medium);
    setExpression('');
    setResult('0');
  };

  const handleBackspace = useCallback(() => {
    triggerHaptic(ImpactStyle.Light);
    setExpression((prev) => {
      const next = prev.slice(0, -1);
      setResult(evaluateExpression(next));
      return next;
    });
  }, [evaluateExpression, triggerHaptic]);

  const handleQuickDivide = (divisor: number) => {
    triggerHaptic(ImpactStyle.Medium);
    const currentVal = parseFloat(result) || parseFloat(expression) || 0;
    if (currentVal > 0) {
      const splitVal = Math.round((currentVal / divisor) * 100) / 100;
      setExpression(`${currentVal} ÷ ${divisor}`);
      setResult(splitVal.toString());
    }
  };

  const handleCopy = () => {
    triggerHaptic(ImpactStyle.Light);
    const num = parseFloat(result) || 0;
    navigator.clipboard.writeText(num.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApply = useCallback(() => {
    triggerHaptic(ImpactStyle.Medium);
    const num = parseFloat(result) || 0;
    if (onApplyResult) {
      onApplyResult(num);
    }
    onClose();
  }, [onApplyResult, onClose, result, triggerHaptic]);

  // Keyboard navigation support
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleInput(e.key);
      } else if (e.key === '+') {
        handleInput('+');
      } else if (e.key === '-') {
        handleInput('-');
      } else if (e.key === '*' || e.key === 'x') {
        handleInput('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleInput('÷');
      } else if (e.key === '.') {
        handleInput('.');
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleApply();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleInput, handleBackspace, handleApply, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        className="w-full max-w-sm rounded-3xl border border-border bg-surface text-foreground shadow-2xl overflow-hidden flex flex-col transition-all"
        style={{
          boxShadow: `0 20px 45px rgba(0,0,0,0.4), 0 0 25px ${preferences.accent}20`,
        }}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border bg-surface-subtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shadow-xs"
              style={{
                backgroundColor: `${preferences.accent}20`,
                color: preferences.accent,
                borderColor: `${preferences.accent}40`,
              }}
            >
              <CalcIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-foreground">{title}</h3>
              <p className="text-[10px] text-muted">Tap numbers or use physical keyboard</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-surface-elevated text-muted hover:text-foreground transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* LCD Digital Display Screen */}
        <div className="p-4 bg-surface-subtle/70 border-b border-border text-right select-all">
          <div className="h-6 text-xs font-mono text-muted overflow-x-auto whitespace-nowrap">
            {expression || '0'}
          </div>
          <div className="text-3xl font-mono font-black text-foreground tracking-tight overflow-x-auto whitespace-nowrap mt-1">
            <span className="text-base text-accent mr-1 font-sans">₹</span>
            {result}
          </div>
        </div>

        {/* Quick Split Bar: ÷2, ÷3, ÷4, ÷5 */}
        <div className="px-3 py-2 bg-surface border-b border-border flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-muted flex items-center gap-1 uppercase tracking-wider mr-1">
            <Users className="w-3 h-3 text-accent" /> Split:
          </span>
          {[2, 3, 4, 5].map((divisor) => (
            <button
              key={divisor}
              onClick={() => handleQuickDivide(divisor)}
              className="flex-1 py-1 rounded-lg text-xs font-mono font-extrabold bg-surface-elevated hover:bg-accent/15 hover:text-accent border border-border text-foreground transition active:scale-95"
            >
              ÷{divisor}
            </button>
          ))}
        </div>

        {/* Squareish Tactile Keypad */}
        <div className="p-3 grid grid-cols-4 gap-2 bg-surface">
          {/* Row 1 */}
          <button
            onClick={handleClear}
            className="h-11 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 font-extrabold text-sm border border-rose-500/30 transition active:scale-95"
          >
            AC
          </button>
          <button
            onClick={handleBackspace}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-bold text-sm border border-border transition flex items-center justify-center active:scale-95"
          >
            <Delete className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleInput('%')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-bold text-sm border border-border transition active:scale-95"
          >
            %
          </button>
          <button
            onClick={() => handleInput('÷')}
            className="h-11 rounded-xl bg-accent/15 text-accent font-black text-base border border-accent/25 transition active:scale-95"
          >
            ÷
          </button>

          {/* Row 2 */}
          <button
            onClick={() => handleInput('7')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            7
          </button>
          <button
            onClick={() => handleInput('8')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            8
          </button>
          <button
            onClick={() => handleInput('9')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            9
          </button>
          <button
            onClick={() => handleInput('×')}
            className="h-11 rounded-xl bg-accent/15 text-accent font-black text-base border border-accent/25 transition active:scale-95"
          >
            ×
          </button>

          {/* Row 3 */}
          <button
            onClick={() => handleInput('4')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            4
          </button>
          <button
            onClick={() => handleInput('5')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            5
          </button>
          <button
            onClick={() => handleInput('6')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            6
          </button>
          <button
            onClick={() => handleInput('-')}
            className="h-11 rounded-xl bg-accent/15 text-accent font-black text-base border border-accent/25 transition active:scale-95"
          >
            -
          </button>

          {/* Row 4 */}
          <button
            onClick={() => handleInput('1')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            1
          </button>
          <button
            onClick={() => handleInput('2')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            2
          </button>
          <button
            onClick={() => handleInput('3')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            3
          </button>
          <button
            onClick={() => handleInput('+')}
            className="h-11 rounded-xl bg-accent/15 text-accent font-black text-base border border-accent/25 transition active:scale-95"
          >
            +
          </button>

          {/* Row 5 */}
          <button
            onClick={() => handleInput('0')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            0
          </button>
          <button
            onClick={() => handleInput('00')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-sm border border-border transition active:scale-95"
          >
            00
          </button>
          <button
            onClick={() => handleInput('.')}
            className="h-11 rounded-xl bg-surface-elevated hover:bg-surface-subtle text-foreground font-mono font-bold text-base border border-border transition active:scale-95"
          >
            .
          </button>
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setResult(evaluateExpression(expression));
            }}
            className="h-11 rounded-xl bg-accent text-white font-black text-base border border-accent/40 shadow-sm transition active:scale-95"
          >
            =
          </button>
        </div>

        {/* Bottom Actions: Apply Amount & Copy */}
        <div className="p-3 border-t border-border bg-surface-subtle flex items-center gap-2">
          <button
            onClick={handleCopy}
            className="px-3 py-2.5 rounded-xl border border-border bg-surface-elevated hover:bg-surface text-foreground text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          {onApplyResult && (
            <button
              onClick={handleApply}
              className="flex-1 py-2.5 rounded-xl bg-accent text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md hover:brightness-105 transition active:scale-95"
            >
              <CornerDownLeft className="w-3.5 h-3.5" />
              <span>Use ₹{result}</span>
            </button>
          )}

          {!onApplyResult && (
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-surface-elevated hover:bg-surface border border-border text-foreground font-bold text-xs flex items-center justify-center transition"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Squareish Calculator Trigger Button
 * Reusable component to place anywhere in inputs, modals, or navbars
 */
export function CalculatorTriggerButton({
  onClick,
  label = 'Calc',
  className = '',
  size = 'md',
}: {
  onClick: () => void;
  label?: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const { preferences, triggerHaptic } = useTheme();

  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic(ImpactStyle.Light);
        onClick();
      }}
      title="Open Quick Split Calculator"
      className={`rounded-xl border border-border bg-surface-elevated hover:bg-surface text-foreground font-bold transition flex items-center justify-center gap-1 shadow-xs active:scale-95 ${
        size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-xs'
      } ${className}`}
    >
      <div
        className="w-4 h-4 rounded-md flex items-center justify-center shrink-0"
        style={{
          backgroundColor: `${preferences.accent}20`,
          color: preferences.accent,
        }}
      >
        <CalcIcon className="w-3 h-3" />
      </div>
      {label && <span>{label}</span>}
    </button>
  );
}
