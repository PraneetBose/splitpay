'use client';

import React, { useState, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';

export function BatmanHeaderSilhouette() {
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

  return (
    <div
      className="absolute top-0 left-0 right-0 pointer-events-none z-10 overflow-hidden flex justify-center"
      aria-hidden="true"
    >
      <div className="w-full max-w-6xl h-24 sm:h-32 relative">
        {/* Scalloped Bat-Wing Silhouette Curve */}
        <svg
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="batWingDarkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B0B0F" stopOpacity="0.95" />
              <stop offset="70%" stopColor="#050507" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="batWingLightGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0E0E12" stopOpacity="0.92" />
              <stop offset="85%" stopColor="#14141A" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#14141A" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="batGoldRim" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFB800" stopOpacity="0" />
              <stop offset="35%" stopColor="#FFB800" stopOpacity="0.5" />
              <stop offset="50%" stopColor="#FFD700" stopOpacity="0.85" />
              <stop offset="65%" stopColor="#FFB800" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Bat-Wing Silhouette Path */}
          <path
            d="M 0 0 L 1200 0 L 1200 45 Q 1000 95 850 40 Q 700 115 600 70 Q 500 115 350 40 Q 200 95 0 45 Z"
            fill={isDark ? 'url(#batWingDarkGrad)' : 'url(#batWingLightGrad)'}
          />

          {/* Golden Tactical Edge Highlight */}
          <path
            d="M 0 45 Q 200 95 350 40 Q 500 115 600 70 Q 700 115 850 40 Q 1000 95 1200 45"
            stroke="url(#batGoldRim)"
            strokeWidth="1.8"
            fill="none"
          />

          {/* Center Bat Silhouette Signal Emblem */}
          <g transform="translate(584, 52) scale(1.3)" opacity={isDark ? 0.75 : 0.9}>
            <path
              d="M 12 2 Q 13 6 15 5 Q 19 0 24 4 Q 22 10 17 12 Q 19 18 12 21 Q 5 18 7 12 Q 2 10 0 4 Q 5 0 9 5 Q 11 6 12 2 Z"
              fill="#FFB800"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}

