'use client';
// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​​​​‌‌​‌​‌​‌​‌​‌​‌​​‌‌​‌​‌​‌​​​‌​​‌‌‌‌​‌​​‌‌​‌​‌​​‌​​‌​‌​‌‌​‌​​‌​​​‌​‌​‌​‌​​‌​​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍

import React, { useState } from 'react';
import { useTheme, DEFAULT_WALLPAPERS } from '@/context/ThemeContext';
import { ThemePreset, ColorMode, FontStyle, SpacingDensity } from '@/types/database';
import {
  Palette,
  Sparkles,
  Sliders,
  X,
  Check,
  Smartphone,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
  Calculator,
  Layers,
  Zap,
  Magnet,
  Shield,
  Box,
  CreditCard,
  Image as ImageIcon,
  Type,
} from 'lucide-react';
import { BatmanLogo } from '@/components/BatmanLogo';
import { DoctorDoomLogo } from '@/components/DoctorDoomLogo';

const BatmanThemeIcon = ({ className }: { className?: string }) => (
  <BatmanLogo className={className || 'w-4.5 h-3'} variant="oval" />
);

const DoctorDoomThemeIcon = ({ className }: { className?: string }) => (
  <DoctorDoomLogo className={className || 'w-4.5 h-4.5'} />
);

const THEME_PRESETS: {
  id: ThemePreset;
  name: string;
  tagline: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  badge?: string;
}[] = [
  {
    id: 'material-you',
    name: 'Material You',
    tagline: 'Google M3 dynamic tonal surfaces & organic pills',
    icon: Sparkles,
    accentColor: '#6750A4',
    badge: 'Default',
  },
  {
    id: 'calculator-core',
    name: 'Calculator Core',
    tagline: 'Tactile LCD keypad, beveled buttons & digital instrument look',
    icon: Calculator,
    accentColor: '#F59E0B',
  },
  {
    id: 'soft-neumorphic',
    name: 'Soft Neumorphic',
    tagline: 'Soft-clay dual shadow extrusion & velvety convex surfaces',
    icon: Layers,
    accentColor: '#4E88FF',
  },
  {
    id: 'futuristic-genz',
    name: 'Futuristic GENZ',
    tagline: 'Cyberpunk rave, electric neon pink & cyan acid glows',
    icon: Zap,
    accentColor: '#FF007F',
  },
  {
    id: 'paramagnetic',
    name: 'Paramagnetic',
    tagline: 'Magnetic flux induction, liquid cobalt & superconducting teal',
    icon: Magnet,
    accentColor: '#00F5D4',
  },
  {
    id: 'spider-verse',
    name: 'Spider-Verse',
    tagline: 'Iconic crimson red, web-matrix borders & electric blue action',
    icon: Shield,
    accentColor: '#E62429',
  },
  {
    id: 'dark-knight',
    name: 'Dark Knight',
    tagline: 'Batcave onyx, stealth tactical armor & Gotham amber gold',
    icon: BatmanThemeIcon,
    accentColor: '#FFB800',
  },
  {
    id: 'voxel-craft',
    name: 'Voxel Craft',
    tagline: '8-bit blocky voxel sandbox, pixel bevels & emerald accents',
    icon: Box,
    accentColor: '#55FF55',
  },
  {
    id: 'cred-luxury',
    name: 'CRED Luxury',
    tagline: 'Obsidian neo-brutalism & signature CRED yellow 3D action blocks',
    icon: CreditCard,
    accentColor: '#FFE600',
  },
  {
    id: 'doctor-doom',
    name: 'Doctor Doom',
    tagline: 'Latverian emerald, gunmetal armor, forged titanium & mystic arcane glow',
    icon: DoctorDoomThemeIcon,
    accentColor: '#1B5E20',
    badge: 'Monarch',
  },
  {
    id: 'custom-wallpaper',
    name: 'Custom Wallpaper',
    tagline: 'Your personal background image with frosted glass overlay',
    icon: ImageIcon,
    accentColor: '#38BDF8',
    badge: 'Custom',
  },
];

const ACCENT_SWATCHES = [
  { name: 'Electric Blue', hex: '#2563EB' },
  { name: 'Emerald Green', hex: '#10B981' },
  { name: 'Neon Pink', hex: '#FF007F' },
  { name: 'Signal Amber', hex: '#F59E0B' },
  { name: 'Spider Crimson', hex: '#E62429' },
  { name: 'Superconducting Teal', hex: '#00F5D4' },
  { name: 'Liquid Gold', hex: '#E6B800' },
  { name: 'Cyber Violet', hex: '#8B5CF6' },
  { name: 'M3 Purple', hex: '#6750A4' },
  { name: 'Stealth Graphite', hex: '#71717A' },
];

const FONT_OPTIONS: { id: FontStyle; name: string; desc: string }[] = [
  { id: 'sans', name: 'Universal Modern', desc: 'Clean, neutral and high-readability sans' },
  { id: 'mono', name: 'Tabular Precision', desc: 'Fixed-width numbers for financial balance' },
  { id: 'geometric', name: 'Geometric Modern', desc: 'Distinct architectural modernist type' },
  { id: 'pixel', name: '8-Bit Retro', desc: 'Blocky pixel typeface for voxel gaming' },
  { id: 'cyber', name: 'Cyber Display', desc: 'Bold futuristic high-impact HUD typography' },
];

export function ThemeCustomizer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const {
    preferences,
    setThemePreset,
    setColorMode,
    setAccentColor,
    setFontStyle,
    setSpacingDensity,
    setHapticsEnabled,
    setWallpaperUrl,
    triggerHaptic,
  } = useTheme();

  const [customHex, setCustomHex] = useState(preferences.accent);
  const [customWallpaperInput, setCustomWallpaperInput] = useState(preferences.wallpaper_url || '');

  if (!isOpen) return null;

  const handleApplyWallpaper = (url: string) => {
    setCustomWallpaperInput(url);
    setWallpaperUrl(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-neutral-900 border border-white/10 shadow-2xl p-6 transition-all duration-300 text-white">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div
              className="p-2.5 rounded-2xl text-white shadow-md"
              style={{ backgroundColor: preferences.accent }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Appearance & Theme Studio</h2>
              <p className="text-xs text-neutral-400">10 Top-Notch UI Styles for Web, Android & iOS</p>
            </div>
          </div>
          <button
            onClick={() => {
              triggerHaptic();
              onClose();
            }}
            className="p-2 rounded-full hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 space-y-6">
          {/* Section 1: Curated 10 Theme Presets */}
          <div>
            <label className="text-xs font-semibold tracking-wider uppercase text-neutral-400 mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Select Theme Style (10 Custom Designs)
              </span>
              <span className="text-[10px] text-neutral-500 font-mono">100% Unique</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const Icon = preset.icon;
                const isActive = preferences.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => {
                      setThemePreset(preset.id);
                      setCustomHex(preset.accentColor);
                    }}
                    className={`text-left p-3.5 rounded-2xl border transition-all relative overflow-hidden group ${
                      isActive
                        ? 'border-white/40 bg-white/10 shadow-lg ring-1 ring-white/30'
                        : 'border-white/5 bg-neutral-950/40 hover:border-white/20 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
                          style={{ backgroundColor: `${preset.accentColor}30`, color: preset.accentColor }}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-sm font-bold text-white group-hover:text-amber-200 transition-colors">
                          {preset.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {preset.badge && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md font-mono bg-white/15 text-white/90">
                            {preset.badge}
                          </span>
                        )}
                        {isActive && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-neutral-400 leading-snug pl-9">{preset.tagline}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Custom Wallpaper Background Picker */}
          {preferences.theme === 'custom-wallpaper' && (
            <div className="p-4 rounded-2xl bg-neutral-950/70 border border-white/10 space-y-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                Custom Background Image
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DEFAULT_WALLPAPERS.map((wp) => {
                  const isSelected = preferences.wallpaper_url === wp.url;
                  return (
                    <button
                      key={wp.name}
                      onClick={() => handleApplyWallpaper(wp.url)}
                      className={`relative h-20 rounded-xl overflow-hidden border transition-all group ${
                        isSelected ? 'border-sky-400 ring-2 ring-sky-400' : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <img
                        src={wp.url}
                        alt={wp.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/40 flex items-end p-1.5">
                        <span className="text-[10px] font-medium text-white truncate drop-shadow">
                          {wp.name}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] text-neutral-400">Or paste any custom image URL:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customWallpaperInput}
                    onChange={(e) => setCustomWallpaperInput(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    className="flex-1 px-3 py-2 text-xs rounded-xl bg-neutral-900 border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                  />
                  <button
                    onClick={() => handleApplyWallpaper(customWallpaperInput)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-sky-500 hover:bg-sky-600 text-white transition shrink-0"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Color Mode */}
          <div>
            <label className="text-xs font-semibold tracking-wider uppercase text-neutral-400 mb-2.5 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-neutral-400" /> Color Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'system', name: 'Auto System', icon: Monitor },
                { id: 'light', name: 'Crisp Light', icon: Sun },
                { id: 'dark', name: 'OLED Dark', icon: Moon },
              ].map((mode) => {
                const Icon = mode.icon;
                const isActive = preferences.mode === mode.id;
                return (
                  <button
                    key={mode.id}
                    onClick={() => setColorMode(mode.id as ColorMode)}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-medium transition-all ${
                      isActive
                        ? 'border-white bg-white/20 text-white shadow-sm ring-1 ring-white/30 font-bold'
                        : 'border-white/5 bg-neutral-950/40 text-neutral-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {mode.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 4: Accent Color Studio */}
          <div>
            <label className="text-xs font-semibold tracking-wider uppercase text-neutral-400 mb-2.5 block">
              Accent Color Studio
            </label>
            <div className="flex flex-wrap gap-2.5 items-center mb-3">
              {ACCENT_SWATCHES.map((swatch) => {
                const isActive = preferences.accent.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    onClick={() => {
                      setAccentColor(swatch.hex);
                      setCustomHex(swatch.hex);
                    }}
                    title={swatch.name}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 shadow-sm ${
                      isActive ? 'ring-2 ring-offset-2 ring-offset-neutral-900 ring-white scale-110' : ''
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {isActive && <Check className="w-4 h-4 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>

            {/* Custom Hex Color Picker */}
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-neutral-950/40 border border-white/10">
              <input
                type="color"
                value={customHex}
                onChange={(e) => {
                  setCustomHex(e.target.value);
                  setAccentColor(e.target.value);
                }}
                className="w-7 h-7 rounded-lg border-0 cursor-pointer bg-transparent"
              />
              <span className="text-xs text-neutral-400 font-mono">Custom Hex:</span>
              <input
                type="text"
                value={customHex}
                onChange={(e) => {
                  setCustomHex(e.target.value);
                  if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
                    setAccentColor(e.target.value);
                  }
                }}
                placeholder="#6750A4"
                className="w-24 text-xs font-mono font-medium bg-transparent border-0 focus:outline-none text-white uppercase"
              />
            </div>
          </div>

          {/* Section 5: Universal Typography (Trademark-Free) */}
          <div>
            <label className="text-xs font-semibold tracking-wider uppercase text-neutral-400 mb-2.5 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-neutral-400" /> Universal Typography Styles
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FONT_OPTIONS.map((f) => {
                const isActive = preferences.font === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setFontStyle(f.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      isActive
                        ? 'border-white/40 bg-white/15 text-white font-bold ring-1 ring-white/30'
                        : 'border-white/5 bg-neutral-950/40 text-neutral-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{f.name}</span>
                      {isActive && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                    <p className="text-[10px] text-neutral-400 mt-0.5">{f.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 6: Spacing Density & Mobile Haptics */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-white">Card Spacing Density</span>
                <p className="text-[11px] text-neutral-400">Adjust padding across ledger lists and screens</p>
              </div>
              <button
                onClick={() => setSpacingDensity(preferences.density === 'compact' ? 'comfortable' : 'compact')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-white/10 bg-neutral-950/40 hover:bg-white/5 text-white"
              >
                {preferences.density === 'compact' ? 'Compact Density' : 'Comfortable Density'}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-neutral-400" />
                <div>
                  <span className="text-xs font-semibold text-white">Tactile Mobile Haptics</span>
                  <p className="text-[11px] text-neutral-400">Vibration feedback on tap and payment steps</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setHapticsEnabled(!preferences.haptics);
                  triggerHaptic();
                }}
                className={`w-11 h-6 rounded-full transition-colors relative ${
                  preferences.haptics ? 'bg-emerald-500' : 'bg-neutral-800 border border-white/10'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform ${
                    preferences.haptics ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Synced across Web, Android & iOS</span>
          </div>
          <button
            onClick={() => {
              triggerHaptic();
              onClose();
            }}
            className="px-5 py-2 rounded-xl text-white text-xs font-bold shadow-md hover:brightness-110 active:scale-95 transition-all"
            style={{ backgroundColor: preferences.accent }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
