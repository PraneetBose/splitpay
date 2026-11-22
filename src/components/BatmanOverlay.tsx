'use client';

import React, { useState, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { BATMAN_BAT_PATH } from '@/components/BatmanLogo';

export function BatmanOverlay() {
  const { preferences } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  // Only render when Batman / Dark Knight theme is active
  if (preferences.theme !== 'dark-knight') return null;

  const isDark =
    preferences.mode === 'dark' ||
    (preferences.mode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const goldColor = '#FFB800';

  return (
    <div
      className="fixed inset-0 pointer-events-none z-10 overflow-hidden transition-opacity duration-500"
      aria-hidden="true"
    >
      {/* =====================================================================
          1. DYNAMIC GOTHAM YELLOW CORNER SWOOSH & BAT-SIGNAL (DARK MODE)
          Matches the reference image's classic yellow oval emblem and bat
          ===================================================================== */}
      {isDark ? (
        <div className="absolute top-0 right-0 w-80 h-80 sm:w-[460px] sm:h-[460px]">
          <svg
            viewBox="0 0 460 460"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              {/* Dynamic Yellow Corner Glow Sweep */}
              <radialGradient id="batYellowSweep" cx="460" cy="0" r="460" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFB800" stopOpacity="0.35" />
                <stop offset="30%" stopColor="#FFB800" stopOpacity="0.18" />
                <stop offset="60%" stopColor="#FFB800" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
              </radialGradient>

              {/* Bat-Signal Spotlight Cone */}
              <radialGradient id="batSpotlightCore" cx="370" cy="80" r="150" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFE600" stopOpacity="0.5" />
                <stop offset="50%" stopColor="#FFB800" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
              </radialGradient>

              {/* Bat Emblem Glow Filter */}
              <filter id="batSignalGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" result="glow" />
                <feComposite in="SourceGraphic" in2="glow" operator="over" />
              </filter>
            </defs>

            {/* Corner Swoosh */}
            <path
              d="M 460 0 L 230 0 Q 320 170 460 280 Z"
              fill="url(#batYellowSweep)"
            />

            {/* Tactical Sonar Radar Rings */}
            <circle cx="370" cy="85" r="140" stroke="rgba(255, 184, 0, 0.22)" strokeWidth="1" strokeDasharray="6 4" />
            <circle cx="370" cy="85" r="95" stroke="rgba(255, 184, 0, 0.3)" strokeWidth="1.2" strokeDasharray="3 5" />
            <circle cx="370" cy="85" r="50" stroke="rgba(255, 184, 0, 0.4)" strokeWidth="1" />
            <line x1="370" y1="0" x2="370" y2="240" stroke="rgba(255, 184, 0, 0.25)" strokeWidth="0.8" strokeDasharray="4 4" />
            <line x1="220" y1="85" x2="460" y2="85" stroke="rgba(255, 184, 0, 0.25)" strokeWidth="0.8" strokeDasharray="4 4" />

            {/* Tactical HUD Sector Coordinates */}
            <text x="250" y="44" fill="rgba(255, 184, 0, 0.55)" fontSize="9" fontFamily="ui-monospace, monospace" fontWeight="bold" letterSpacing="1.5">
              GOTHAM // SEC-04
            </text>
            <text x="275" y="58" fill="rgba(255, 184, 0, 0.35)" fontSize="8" fontFamily="ui-monospace, monospace">
              74°00&apos;W 40°43&apos;N
            </text>

            {/* Spotlight Core Beam */}
            <circle cx="370" cy="85" r="100" fill="url(#batSpotlightCore)" />

            {/* EXACT CLASSIC BATMAN OVAL EMBLEM IN SPOTLIGHT */}
            <g transform="translate(370, 85) scale(1.35) translate(-50, -30)" filter="url(#batSignalGlow)">
              {/* Outer Yellow Ellipse */}
              <ellipse cx="50" cy="30" rx="46" ry="26" fill="#FFE600" stroke="#000000" strokeWidth="2.5" />
              {/* Authentic Black Bat Silhouette */}
              <path d={BATMAN_BAT_PATH} fill="#000000" />
            </g>
          </svg>
        </div>
      ) : (
        /* =====================================================================
           3. LIGHT MODE WAYNE ENTERPRISES TITANIUM BAT-SIGNAL CORNER ACCENT
           Crisp high-contrast bat emblem with gold and graphite accents
           ===================================================================== */
        <div className="absolute top-0 right-0 w-80 h-80 sm:w-96 sm:h-96">
          <svg
            viewBox="0 0 400 400"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id="batLightSpotlight" cx="350" cy="50" r="300" fx="350" fy="50" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFB800" stopOpacity="0.22" />
                <stop offset="40%" stopColor="#FFB800" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Subtle Gold Aura in Light Mode */}
            <circle cx="340" cy="70" r="130" fill="url(#batLightSpotlight)" />

            {/* Radar Lines in Crisp Graphite */}
            <circle cx="340" cy="70" r="85" stroke="rgba(20, 20, 30, 0.18)" strokeWidth="1" strokeDasharray="5 4" />
            <circle cx="340" cy="70" r="120" stroke="rgba(255, 184, 0, 0.35)" strokeWidth="1" strokeDasharray="3 5" />
            <line x1="340" y1="0" x2="340" y2="200" stroke="rgba(20, 20, 30, 0.15)" strokeWidth="0.8" strokeDasharray="4 4" />
            <line x1="210" y1="70" x2="400" y2="70" stroke="rgba(20, 20, 30, 0.15)" strokeWidth="0.8" strokeDasharray="4 4" />

            <text x="240" y="38" fill="rgba(20, 20, 30, 0.45)" fontSize="9" fontFamily="ui-monospace, monospace" fontWeight="bold" letterSpacing="1.5">
              WAYNE TECH // LABS
            </text>

            {/* EXACT CLASSIC BATMAN OVAL EMBLEM IN LIGHT MODE */}
            <g transform="translate(340, 70) scale(1.2) translate(-50, -30)">
              <ellipse cx="50" cy="30" rx="46" ry="26" fill="#FFE600" stroke="#000000" strokeWidth="2.5" />
              <path d={BATMAN_BAT_PATH} fill="#000000" />
            </g>
          </svg>
        </div>
      )}

      {/* =====================================================================
          4. BOTTOM-LEFT FLOCK OF BATS IN FLIGHT SILHOUETTE
          Bats ascending from bottom-left corner across both dark and light modes
          ===================================================================== */}
      <div className="absolute bottom-3 left-3 w-64 h-64 sm:w-80 sm:h-80">
        <svg
          viewBox="0 0 320 320"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Bat 1 (Large - Lead Bat) */}
          <g
            transform="translate(145, 55) scale(0.65) rotate(-22) translate(-50, -30)"
            opacity={isDark ? '0.9' : '0.8'}
            style={isDark ? { filter: 'drop-shadow(0 0 6px rgba(255, 184, 0, 0.6))' } : undefined}
          >
            <path d={BATMAN_BAT_PATH} fill={isDark ? goldColor : '#0E0E14'} />
          </g>

          {/* Bat 2 (Medium - Left Wing) */}
          <g
            transform="translate(65, 115) scale(0.5) rotate(-15) translate(-50, -30)"
            opacity={isDark ? '0.78' : '0.65'}
          >
            <path d={BATMAN_BAT_PATH} fill={isDark ? '#FFE600' : '#181822'} />
          </g>

          {/* Bat 3 (Medium - Right Wing) */}
          <g
            transform="translate(205, 145) scale(0.42) rotate(-30) translate(-50, -30)"
            opacity={isDark ? '0.7' : '0.6'}
          >
            <path d={BATMAN_BAT_PATH} fill={isDark ? goldColor : '#0E0E14'} />
          </g>

          {/* Bat 4 (Small - Mid Trajectory) */}
          <g
            transform="translate(35, 195) scale(0.32) rotate(-10) translate(-50, -30)"
            opacity={isDark ? '0.6' : '0.5'}
          >
            <path d={BATMAN_BAT_PATH} fill={isDark ? '#FFE600' : '#282836'} />
          </g>

          {/* Bat 5 (Distant silhouette rising from ground) */}
          <g
            transform="translate(115, 235) scale(0.24) rotate(-20) translate(-50, -30)"
            opacity={isDark ? '0.45' : '0.38'}
          >
            <path d={BATMAN_BAT_PATH} fill={isDark ? goldColor : '#3A3A4A'} />
          </g>

          {/* Bat 6 (Tiny horizon bat) */}
          <g
            transform="translate(55, 275) scale(0.18) rotate(-8) translate(-50, -30)"
            opacity={isDark ? '0.35' : '0.28'}
          >
            <path d={BATMAN_BAT_PATH} fill={isDark ? '#FFE600' : '#4E4E5E'} />
          </g>
        </svg>
      </div>
    </div>
  );
}
