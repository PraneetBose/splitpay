'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, X, Send, Bot, RotateCcw, ArrowDownLeft, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { ImpactStyle } from '@capacitor/haptics';
import { Profile, MoneyRequest } from '@/types/database';

interface Message {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
  details?: Array<{ label: string; amount: number; subtext?: string }>;
}

interface FinGeniAssistantProps {
  profile: Profile | null;
  pendingRequests: MoneyRequest[];
}

export function FinGeniAssistant({ profile, pendingRequests }: FinGeniAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const { triggerHaptic, preferences } = useTheme();
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Initialize welcoming message
  useEffect(() => {
    if (profile && messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          sender: 'bot',
          text: `Hi ${profile.full_name?.split(' ')[0] || 'there'}! 👋 I'm **FinGeni**, your smart expense assistant.\n\nTap any quick question below or ask me about your balances!`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  }, [profile, messages.length]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        if (chatContainerRef.current) {
          chatContainerRef.current.scrollTo({
            top: chatContainerRef.current.scrollHeight,
            behavior: 'smooth',
          });
        }
      }, 100);
    }
  }, [isOpen, messages]);

  const calculateAnswers = (queryType: string): { text: string; details?: Array<{ label: string; amount: number; subtext?: string }> } => {
    if (!profile) {
      return { text: "Please log in to check your financial standing." };
    }

    // Money current user owes (user is payer)
    const debtsOwed = pendingRequests.filter(
      (r) => r.payer_id === profile.id && (r.status === 'APPROVED_ACTIVE' || r.status === 'PENDING_APPROVAL')
    );
    const totalOwed = debtsOwed.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    // Money others owe current user (user is requester)
    const receivables = pendingRequests.filter(
      (r) => r.requester_id === profile.id && (r.status === 'APPROVED_ACTIVE' || r.status === 'PENDING_APPROVAL')
    );
    const totalReceivable = receivables.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    if (queryType === 'OWE') {
      if (totalOwed === 0) {
        return {
          text: "🎉 **Awesome news!** You are completely debt-free. You do not owe money to anyone right now.",
        };
      }

      // Group debts by creditor
      const creditorMap = new Map<string, { name: string; amount: number; notes: string[] }>();
      debtsOwed.forEach((r) => {
        const creditorName = r.requester?.full_name || r.requester?.email || 'Friend';
        const curr = creditorMap.get(r.requester_id) || { name: creditorName, amount: 0, notes: [] };
        curr.amount += Number(r.amount) || 0;
        if (r.note || r.category) curr.notes.push(r.note || r.category);
        creditorMap.set(r.requester_id, curr);
      });

      const details = Array.from(creditorMap.values()).map((c) => ({
        label: c.name,
        amount: c.amount,
        subtext: c.notes.slice(0, 2).join(', '),
      }));

      return {
        text: `You currently owe a total of **₹${totalOwed.toLocaleString('en-IN')}** across ${debtsOwed.length} request(s):`,
        details,
      };
    }

    if (queryType === 'RECEIVE') {
      if (totalReceivable === 0) {
        return {
          text: "You don't have any pending payments to collect right now. All settled up!",
        };
      }

      // Group receivables by debtor
      const debtorMap = new Map<string, { name: string; amount: number; notes: string[] }>();
      receivables.forEach((r) => {
        const debtorName = r.payer?.full_name || r.payer?.email || 'Friend';
        const curr = debtorMap.get(r.payer_id) || { name: debtorName, amount: 0, notes: [] };
        curr.amount += Number(r.amount) || 0;
        if (r.note || r.category) curr.notes.push(r.note || r.category);
        debtorMap.set(r.payer_id, curr);
      });

      const details = Array.from(debtorMap.values()).map((d) => ({
        label: d.name,
        amount: d.amount,
        subtext: d.notes.slice(0, 2).join(', '),
      }));

      return {
        text: `You are set to collect a total of **₹${totalReceivable.toLocaleString('en-IN')}** from ${details.length} friend(s):`,
        details,
      };
    }

    if (queryType === 'TOP_DEBTOR') {
      if (receivables.length === 0) {
        return { text: "No one currently owes you money." };
      }

      // Group receivables
      const debtorMap = new Map<string, { name: string; amount: number }>();
      receivables.forEach((r) => {
        const debtorName = r.payer?.full_name || r.payer?.email || 'Friend';
        const curr = debtorMap.get(r.payer_id) || { name: debtorName, amount: 0 };
        curr.amount += Number(r.amount) || 0;
        debtorMap.set(r.payer_id, curr);
      });

      const sorted = Array.from(debtorMap.values()).sort((a, b) => b.amount - a.amount);
      const top = sorted[0];

      return {
        text: `🏆 **${top.name}** owes you the highest amount: **₹${top.amount.toLocaleString('en-IN')}**!`,
        details: sorted.slice(0, 3).map((s) => ({ label: s.name, amount: s.amount })),
      };
    }

    if (queryType === 'NET_SUMMARY') {
      const net = totalReceivable - totalOwed;
      let summaryText = `📊 **Your Financial Summary:**\n\n• To Collect: **+₹${totalReceivable.toLocaleString('en-IN')}**\n• To Pay: **-₹${totalOwed.toLocaleString('en-IN')}**\n\n`;

      if (net > 0) {
        summaryText += `✨ You are overall **+₹${net.toLocaleString('en-IN')} in the green**!`;
      } else if (net < 0) {
        summaryText += `⚠️ You are overall **-₹${Math.abs(net).toLocaleString('en-IN')} in the negative**.`;
      } else {
        summaryText += `⚖️ Your overall ledger is perfectly balanced at **₹0**!`;
      }

      return { text: summaryText };
    }

    return {
      text: "I can help you check your balances! Choose one of the quick options below, such as **How much do I owe?** or **How much will I get?**.",
    };
  };

  const handleSelectQuestion = (questionText: string, queryType: string) => {
    triggerHaptic(ImpactStyle.Light);
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const userMsg: Message = {
      id: String(Date.now()),
      sender: 'user',
      text: questionText,
      timestamp: now,
    };

    const answer = calculateAnswers(queryType);

    const botMsg: Message = {
      id: String(Date.now() + 1),
      sender: 'bot',
      text: answer.text,
      details: answer.details,
      timestamp: now,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
  };

  const handleSendCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const query = input.trim();
    setInput('');
    triggerHaptic(ImpactStyle.Light);

    const lower = query.toLowerCase();
    let queryType = 'HELP';
    if (lower.includes('owe') || lower.includes('pay') || lower.includes('own') || lower.includes('debt')) {
      queryType = 'OWE';
    } else if (lower.includes('get') || lower.includes('collect') || lower.includes('receive') || lower.includes('whom')) {
      queryType = 'RECEIVE';
    } else if (lower.includes('top') || lower.includes('most') || lower.includes('highest')) {
      queryType = 'TOP_DEBTOR';
    } else if (lower.includes('net') || lower.includes('summary') || lower.includes('total') || lower.includes('balance')) {
      queryType = 'NET_SUMMARY';
    }

    handleSelectQuestion(query, queryType);
  };

  const handleResetChat = () => {
    triggerHaptic(ImpactStyle.Light);
    setMessages([
      {
        id: String(Date.now()),
        sender: 'bot',
        text: `Chat cleared! What would you like to check next, ${profile?.full_name?.split(' ')[0] || ''}?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  return (
    <>
      {/* Floating Action Button (Positioned gracefully right above the Profile section of Bottom Nav) */}
      <div className="fixed bottom-[84px] right-4 sm:right-6 z-40 pointer-events-auto">
        <button
          onClick={() => {
            triggerHaptic(ImpactStyle.Medium);
            setIsOpen((prev) => !prev);
          }}
          className="relative group flex items-center justify-center p-3 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 focus:outline-none"
          style={{
            background: 'linear-gradient(135deg, #6366F1 0%, #A855F7 50%, #EC4899 100%)',
            boxShadow: '0 8px 25px -4px rgba(168, 85, 247, 0.5), 0 0 15px 2px rgba(99, 102, 241, 0.3)',
          }}
          aria-label="Open FinGeni Assistant"
        >
          {/* Animated flowing / pulsing glow ring */}
          <span className="absolute -inset-1 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 opacity-60 blur-md group-hover:opacity-100 animate-pulse transition-opacity duration-500" />

          {/* Icon container */}
          <div className="relative flex items-center justify-center w-8 h-8 rounded-full text-white">
            {isOpen ? <X className="w-5 h-5 text-white" /> : <Sparkles className="w-5 h-5 text-white animate-spin-slow" />}
          </div>
        </button>
      </div>

      {/* Mini Chat Window Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end sm:p-6 p-3 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="w-full sm:max-w-md h-[560px] max-h-[85vh] bg-[#12131A]/95 text-white rounded-3xl border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.8)] backdrop-blur-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 duration-300"
            style={{
              borderColor: preferences.accent ? `${preferences.accent}40` : 'rgba(255,255,255,0.15)',
            }}
          >
            {/* Header with Title and Close Toggle Button */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/[0.03]">
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-2xl flex items-center justify-center text-white shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, #6366F1 0%, #A855F7 100%)',
                  }}
                >
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-sm tracking-tight text-white">FinGeni</h3>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      AI Live
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400">Instant Expense & Balance Answers</p>
                </div>
              </div>

              {/* Close and Reset Actions */}
              <div className="flex items-center gap-1">
                <button
                  onClick={handleResetChat}
                  title="Clear conversation"
                  className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    triggerHaptic(ImpactStyle.Light);
                    setIsOpen(false);
                  }}
                  title="Close mini chat"
                  className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Chat Body */}
            <div
              ref={chatContainerRef}
              className="flex-1 overflow-y-auto p-4 space-y-3.5 scrollbar-thin scrollbar-thumb-white/10"
            >
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'} space-y-1`}
                >
                  <div
                    className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-br-none shadow-md'
                        : 'bg-white/[0.08] text-neutral-200 border border-white/5 rounded-bl-none shadow-sm'
                    }`}
                  >
                    <p className="whitespace-pre-line">{m.text}</p>

                    {/* Breakdown list if available */}
                    {m.details && m.details.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 pt-2 border-t border-white/10">
                        {m.details.map((d, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/30 border border-white/5"
                          >
                            <div className="truncate">
                              <span className="font-semibold text-white block truncate">{d.label}</span>
                              {d.subtext && <span className="text-[10px] text-neutral-400 block truncate">{d.subtext}</span>}
                            </div>
                            <span className="font-mono font-bold text-amber-400 text-xs shrink-0">
                              ₹{d.amount.toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[9px] text-neutral-500 px-1">{m.timestamp}</span>
                </div>
              ))}
              <div ref={chatBottomRef} />
            </div>

            {/* Quick Pre-defined Questions Chips */}
            <div className="px-3 py-2 border-t border-white/5 bg-white/[0.02]">
              <p className="text-[10px] font-semibold text-neutral-400 mb-1.5 px-1 uppercase tracking-wider">
                Quick Questions
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => handleSelectQuestion('How much do I owe?', 'OWE')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25 active:scale-95 transition-all"
                >
                  <ArrowDownLeft className="w-3 h-3 text-red-400" />
                  How much do I owe?
                </button>
                <button
                  onClick={() => handleSelectQuestion('How much will I get and from whom?', 'RECEIVE')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 active:scale-95 transition-all"
                >
                  <ArrowUpRight className="w-3 h-3 text-emerald-400" />
                  How much will I get & from who?
                </button>
                <button
                  onClick={() => handleSelectQuestion('Who owes me the most?', 'TOP_DEBTOR')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 active:scale-95 transition-all"
                >
                  <CheckCircle2 className="w-3 h-3 text-amber-400" />
                  Who owes me the most?
                </button>
                <button
                  onClick={() => handleSelectQuestion('What is my overall net balance?', 'NET_SUMMARY')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25 active:scale-95 transition-all"
                >
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  Net Balance Summary
                </button>
              </div>
            </div>

            {/* Input Form */}
            <form onSubmit={handleSendCustom} className="p-3 border-t border-white/10 bg-white/[0.04] flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask FinGeni about your expenses..."
                className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-purple-500 transition-all"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                className="p-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 active:scale-95 transition-all shadow-md"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

