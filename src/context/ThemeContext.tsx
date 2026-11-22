'use client';
// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌​​​‌​​‌​​​​‌​​​‌​‌​‌​​‌‌​‌​‌​​​‌​‌​​‌​​​​​​‌​​​‌​‌​‌​​‌‌‌​​‌​​​‌‌‌​‌​​‌​​‌​‌​​‌‌‌​​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍
// @author Praneet Bose (SplitPay)

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  ThemePreferences,
  ThemePreset,
  ColorMode,
  CornerRadius,
  GlassIntensity,
  FontStyle,
  SpacingDensity,
} from '@/types/database';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export interface ThemeContextType {
  preferences: ThemePreferences;
  setThemePreset: (preset: ThemePreset) => void;
  setColorMode: (mode: ColorMode) => void;
  setAccentColor: (hex: string) => void;
  setCornerRadius: (radius: CornerRadius) => void;
  setGlassIntensity: (glass: GlassIntensity) => void;
  setFontStyle: (font: FontStyle) => void;
  setSpacingDensity: (density: SpacingDensity) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setWallpaperUrl: (url: string) => void;
  triggerHaptic: (style?: ImpactStyle) => Promise<void>;
  savePreferences: (newPrefs?: ThemePreferences) => Promise<void>;
}

export const DEFAULT_WALLPAPERS = [
  { name: 'Aurora Waves', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=80' },
  { name: 'Cyberpunk Tokyo', url: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1920&q=80' },
  { name: 'Obsidian Mountain', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80' },
  { name: 'Cosmic Nebula', url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1920&q=80' },
];

export const THEME_PRESET_CONFIGS: Record<
  ThemePreset,
  {
    accent: string;
    radius: CornerRadius;
    font: FontStyle;
  }
> = {
  'material-you': { accent: '#6750A4', radius: 'pill', font: 'sans' },
  'calculator-core': { accent: '#F59E0B', radius: 'sharp', font: 'mono' },
  'soft-neumorphic': { accent: '#4E88FF', radius: 'balanced', font: 'sans' },
  'futuristic-genz': { accent: '#FF007F', radius: 'sharp', font: 'cyber' },
  'paramagnetic': { accent: '#00F5D4', radius: 'balanced', font: 'geometric' },
  'spider-verse': { accent: '#E62429', radius: 'balanced', font: 'geometric' },
  'dark-knight': { accent: '#FFB800', radius: 'sharp', font: 'geometric' },
  'voxel-craft': { accent: '#55FF55', radius: 'sharp', font: 'pixel' },
  'cred-luxury': { accent: '#FFE600', radius: 'balanced', font: 'geometric' },
  'custom-wallpaper': { accent: '#38BDF8', radius: 'apple', font: 'sans' },
  'doctor-doom': { accent: '#1B5E20', radius: 'sharp', font: 'geometric' },
};

const defaultPreferences: ThemePreferences = {
  theme: 'material-you',
  mode: 'system',
  accent: '#6750A4',
  radius: 'pill',
  glass: 'subtle',
  font: 'sans',
  density: 'comfortable',
  haptics: true,
  wallpaper_url: DEFAULT_WALLPAPERS[0].url,
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<ThemePreferences>(defaultPreferences);
  const [mounted, setMounted] = useState(false);

  // Load saved preferences from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('splitpay_theme_prefs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.theme === 'apple-frosted') parsed.theme = 'material-you';
        if (parsed.theme === 'midnight-fintech') parsed.theme = 'cred-luxury';
        if (parsed.theme === 'warm-paper') parsed.theme = 'calculator-core';
        setPreferences({ ...defaultPreferences, ...parsed });
      }
    } catch (e) {
      console.warn('Could not read saved theme preferences', e);
    }
    setMounted(true);
  }, []);

  // Apply theme attributes, variables & custom styles
  useEffect(() => {
    if (!mounted) return;

    const root = document.documentElement;

    // 1. Set data-theme attribute on root (Enables full-app thematic styling in CSS)
    root.setAttribute('data-theme', preferences.theme);

    // 2. Determine effective mode (light vs dark)
    let isDark = false;
    if (preferences.mode === 'system') {
      isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else {
      isDark = preferences.mode === 'dark';
    }

    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // 3. Preset Surface & Palette Configurations (10 Custom Themes)
    let bgMain = '#141218';
    let surface = '#1D1B20';
    let surfaceCard = 'rgba(33, 31, 38, 0.85)';
    let surfaceElevated = '#2B2930';
    let surfaceSubtle = 'rgba(208, 188, 255, 0.08)';
    let borderColor = 'rgba(255, 255, 255, 0.08)';
    let textMain = '#E6E1E5';
    let textMuted = '#CAC4D0';
    let wallpaperCss = 'none';

    switch (preferences.theme) {
      // 1. MATERIAL YOU (Default)
      case 'material-you':
      default:
        if (isDark) {
          bgMain = '#141218';
          surface = '#1D1B20';
          surfaceCard = 'rgba(33, 31, 38, 0.92)';
          surfaceElevated = '#2B2930';
          surfaceSubtle = '#25222C';
          borderColor = 'rgba(255, 255, 255, 0.08)';
          textMain = '#E6E1E5';
          textMuted = '#CAC4D0';
        } else {
          bgMain = '#FEF7FF';
          surface = '#F7F2FA';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#ECE6F0';
          surfaceSubtle = '#F0EAF5';
          borderColor = 'rgba(0, 0, 0, 0.08)';
          textMain = '#1D1B20';
          textMuted = '#49454F';
        }
        break;

      // 2. CALCULATOR CORE
      case 'calculator-core':
        if (isDark) {
          bgMain = '#16191B';
          surface = '#1F2427';
          surfaceCard = '#262C30';
          surfaceElevated = '#2E353B';
          surfaceSubtle = '#191D20';
          borderColor = '#3D464D';
          textMain = '#E5EAEF';
          textMuted = '#8C97A1';
        } else {
          bgMain = '#E4E8EC';
          surface = '#D8DEE4';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#FFFFFF';
          surfaceSubtle = '#CCD4DA';
          borderColor = '#B1BAC2';
          textMain = '#1A2024';
          textMuted = '#586570';
        }
        break;

      // 3. SOFT NEUMORPHIC
      case 'soft-neumorphic':
        if (isDark) {
          bgMain = '#1E2024';
          surface = '#1E2024';
          surfaceCard = '#1E2024';
          surfaceElevated = '#23262B';
          surfaceSubtle = '#191B1F';
          borderColor = 'transparent';
          textMain = '#E4E8EE';
          textMuted = '#8A92A0';
        } else {
          bgMain = '#E0E5EC';
          surface = '#E0E5EC';
          surfaceCard = '#E0E5EC';
          surfaceElevated = '#E8EDF4';
          surfaceSubtle = '#D6DCE5';
          borderColor = 'transparent';
          textMain = '#2D3748';
          textMuted = '#718096';
        }
        break;

      // 4. FUTURISTIC - GENZ
      case 'futuristic-genz':
        if (isDark) {
          bgMain = '#090710';
          surface = '#120D22';
          surfaceCard = 'rgba(23, 17, 43, 0.9)';
          surfaceElevated = '#1F163A';
          surfaceSubtle = '#160E2A';
          borderColor = 'rgba(255, 0, 127, 0.35)';
          textMain = '#FFFFFF';
          textMuted = '#A796CB';
        } else {
          bgMain = '#FFF5FA';
          surface = '#FFEBF4';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#FFFFFF';
          surfaceSubtle = '#FFE6F2';
          borderColor = 'rgba(255, 0, 127, 0.25)';
          textMain = '#210A1D';
          textMuted = '#835F7B';
        }
        break;

      // 5. PARAMAGNETIC
      case 'paramagnetic':
        if (isDark) {
          bgMain = '#050B18';
          surface = '#091329';
          surfaceCard = '#0D1A38';
          surfaceElevated = '#152B5C';
          surfaceSubtle = '#0B1732';
          borderColor = 'rgba(0, 245, 212, 0.28)';
          textMain = '#EDF2F7';
          textMuted = '#8FA3C7';
        } else {
          bgMain = '#F0F7FF';
          surface = '#FFFFFF';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#F5FAFF';
          surfaceSubtle = '#E3F0FF';
          borderColor = 'rgba(2, 132, 199, 0.22)';
          textMain = '#0A192F';
          textMuted = '#47627E';
        }
        break;

      // 6. SPIDER-VERSE
      case 'spider-verse':
        if (isDark) {
          bgMain = '#07090F';
          surface = '#0E1626';
          surfaceCard = '#131F36';
          surfaceElevated = '#1C2B4A';
          surfaceSubtle = '#101B30';
          borderColor = 'rgba(230, 36, 41, 0.35)';
          textMain = '#F8FAFC';
          textMuted = '#9AAEC9';
        } else {
          bgMain = '#F6F8FA';
          surface = '#FFFFFF';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#F8FAFC';
          surfaceSubtle = '#EEF3F8';
          borderColor = 'rgba(230, 36, 41, 0.25)';
          textMain = '#0F172A';
          textMuted = '#475569';
        }
        break;

      // 7. BATMAN / DARK KNIGHT
      case 'dark-knight':
        if (isDark) {
          bgMain = '#070709';
          surface = '#0E0E12';
          surfaceCard = '#14141A';
          surfaceElevated = '#1C1C24';
          surfaceSubtle = '#121218';
          borderColor = 'rgba(255, 184, 0, 0.24)';
          textMain = '#F4F4F5';
          textMuted = '#9E9EA8';
        } else {
          bgMain = '#F4F5F8';
          surface = '#FFFFFF';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#ECEEF2';
          surfaceSubtle = '#E8EAF0';
          borderColor = '#141418';
          textMain = '#0F1117';
          textMuted = '#52525B';
        }
        break;

      // 8. MINECRAFT / VOXEL CRAFT
      case 'voxel-craft':
        if (isDark) {
          bgMain = '#181614';
          surface = '#231F1C';
          surfaceCard = '#2C2723';
          surfaceElevated = '#36302B';
          surfaceSubtle = '#1D1A17';
          borderColor = '#4A4036';
          textMain = '#FFFFFF';
          textMuted = '#A79E90';
        } else {
          bgMain = '#ECE6DE';
          surface = '#FFFFFF';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#F5EFE8';
          surfaceSubtle = '#F0E9E1';
          borderColor = '#B7ABA0';
          textMain = '#2C231A';
          textMuted = '#6B5F52';
        }
        break;

      // 9. CRED LUXURY
      case 'cred-luxury':
        if (isDark) {
          bgMain = '#0C0C0C';
          surface = '#141414';
          surfaceCard = '#181818';
          surfaceElevated = '#222222';
          surfaceSubtle = '#191919';
          borderColor = '#2A2A2A';
          textMain = '#FFFFFF';
          textMuted = '#9E9E9E';
        } else {
          bgMain = '#F8F6F2';
          surface = '#FFFFFF';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#F2EFE9';
          surfaceSubtle = '#EFEBE2';
          borderColor = '#181818';
          textMain = '#0A0A0A';
          textMuted = '#555555';
        }
        break;

      // 10. CUSTOM WALLPAPER
      case 'custom-wallpaper':
        const bgImg = preferences.wallpaper_url || DEFAULT_WALLPAPERS[0].url;
        wallpaperCss = `url("${bgImg}")`;
        if (isDark) {
          bgMain = 'transparent';
          surface = 'rgba(20, 20, 24, 0.85)';
          surfaceCard = 'rgba(28, 28, 34, 0.78)';
          surfaceElevated = 'rgba(38, 38, 46, 0.9)';
          surfaceSubtle = 'rgba(255, 255, 255, 0.08)';
          borderColor = 'rgba(255, 255, 255, 0.16)';
          textMain = '#FFFFFF';
          textMuted = '#CBD5E1';
        } else {
          bgMain = 'transparent';
          surface = 'rgba(255, 255, 255, 0.85)';
          surfaceCard = 'rgba(255, 255, 255, 0.82)';
          surfaceElevated = '#FFFFFF';
          surfaceSubtle = 'rgba(0, 0, 0, 0.05)';
          borderColor = 'rgba(0, 0, 0, 0.12)';
          textMain = '#0F172A';
          textMuted = '#475569';
        }
        break;

      // 11. DOCTOR DOOM (Latverian Monarch)
      case 'doctor-doom':
        if (isDark) {
          bgMain = '#0D110F';
          surface = '#141A17';
          surfaceCard = '#1E2421';
          surfaceElevated = '#27302C';
          surfaceSubtle = '#171E1A';
          borderColor = '#4A5550';
          textMain = '#F0F4F2';
          textMuted = '#9AA5A0';
        } else {
          bgMain = '#EBF0EC';
          surface = '#F5F8F6';
          surfaceCard = '#FFFFFF';
          surfaceElevated = '#DEE5E1';
          surfaceSubtle = '#E2EAE5';
          borderColor = '#A8B2B8';
          textMain = '#141A17';
          textMuted = '#4A5550';
        }
        break;
    }

    // 4. Corner Radius Geometry
    const radiusMap: Record<CornerRadius, string> = {
      sharp: '6px',
      balanced: '14px',
      apple: '22px',
      pill: '28px',
    };

    // 5. Glass Blur Intensity
    const glassMap: Record<GlassIntensity, string> = {
      matte: '0px',
      subtle: '16px',
      ultra: '32px',
    };

    // 6. Spacing Density
    const paddingMap: Record<SpacingDensity, string> = {
      compact: '12px',
      comfortable: '18px',
    };

    // 7. Universal Typography
    const fontMap: Record<FontStyle, string> = {
      sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      mono: 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "Courier New", monospace',
      geometric: '"Trebuchet MS", "Century Gothic", "Segoe UI", Futura, sans-serif',
      pixel: '"Courier New", Courier, monospace',
      cyber: 'Impact, "Arial Black", "Trebuchet MS", sans-serif',
    };

    root.style.setProperty('--bg-main', bgMain);
    root.style.setProperty('--surface', surface);
    root.style.setProperty('--surface-card', surfaceCard);
    root.style.setProperty('--surface-elevated', surfaceElevated);
    root.style.setProperty('--surface-subtle', surfaceSubtle);
    root.style.setProperty('--border-color', borderColor);
    root.style.setProperty('--text-main', textMain);
    root.style.setProperty('--text-muted', textMuted);

    root.style.setProperty('--accent-color', preferences.accent);
    root.style.setProperty('--accent-hover', preferences.accent);
    root.style.setProperty('--accent-muted', `${preferences.accent}25`);
    root.style.setProperty('--accent-glow', `${preferences.accent}45`);

    root.style.setProperty('--app-radius', radiusMap[preferences.radius] || '22px');
    root.style.setProperty('--glass-blur', glassMap[preferences.glass] || '16px');
    root.style.setProperty('--card-padding', paddingMap[preferences.density] || '18px');
    root.style.setProperty('--font-sans', fontMap[preferences.font] || fontMap.sans);
    root.style.setProperty('--app-wallpaper', wallpaperCss);

    try {
      localStorage.setItem('splitpay_theme_prefs', JSON.stringify(preferences));
    } catch {}
  }, [preferences, mounted]);

  const triggerHaptic = async (style: ImpactStyle = ImpactStyle.Light) => {
    if (!preferences.haptics) return;
    try {
      await Haptics.impact({ style });
    } catch {}
  };

  const savePreferences = async (newPrefs?: ThemePreferences) => {
    const toSave = newPrefs || preferences;
    try {
      localStorage.setItem('splitpay_theme_prefs', JSON.stringify(toSave));
      const userStr = localStorage.getItem('splitpay_user_id');
      if (userStr) {
        await fetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': userStr },
          body: JSON.stringify({ theme_preferences: toSave }),
        });
      }
    } catch (e) {
      console.warn('Failed to sync theme preferences to server', e);
    }
  };

  // ATOMIC THEME PRESET SWITCHING (Fixes race condition and updates signature look in 1 go)
  const setThemePreset = (theme: ThemePreset) => {
    triggerHaptic(ImpactStyle.Medium);
    const cfg = THEME_PRESET_CONFIGS[theme] || THEME_PRESET_CONFIGS['material-you'];

    setPreferences((prev) => {
      const updated: ThemePreferences = {
        ...prev,
        theme,
        accent: cfg.accent,
        radius: cfg.radius,
        font: cfg.font,
      };
      savePreferences(updated);
      return updated;
    });
  };

  const setColorMode = (mode: ColorMode) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated = { ...prev, mode };
      savePreferences(updated);
      return updated;
    });
  };

  const setAccentColor = (accent: string) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated = { ...prev, accent };
      savePreferences(updated);
      return updated;
    });
  };

  const setCornerRadius = (radius: CornerRadius) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated = { ...prev, radius };
      savePreferences(updated);
      return updated;
    });
  };

  const setGlassIntensity = (glass: GlassIntensity) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated = { ...prev, glass };
      savePreferences(updated);
      return updated;
    });
  };

  const setFontStyle = (font: FontStyle) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated = { ...prev, font };
      savePreferences(updated);
      return updated;
    });
  };

  const setSpacingDensity = (density: SpacingDensity) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated = { ...prev, density };
      savePreferences(updated);
      return updated;
    });
  };

  const setHapticsEnabled = (haptics: boolean) => {
    setPreferences((prev) => {
      const updated = { ...prev, haptics };
      savePreferences(updated);
      return updated;
    });
  };

  const setWallpaperUrl = (wallpaper_url: string) => {
    triggerHaptic(ImpactStyle.Light);
    setPreferences((prev) => {
      const updated: ThemePreferences = {
        ...prev,
        theme: 'custom-wallpaper',
        wallpaper_url,
      };
      savePreferences(updated);
      return updated;
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        preferences,
        setThemePreset,
        setColorMode,
        setAccentColor,
        setCornerRadius,
        setGlassIntensity,
        setFontStyle,
        setSpacingDensity,
        setHapticsEnabled,
        setWallpaperUrl,
        triggerHaptic,
        savePreferences,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
