'use client';

import React, { useState, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';

export function SpiderWebOverlay() {
  const { preferences } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  // Only render when Spider-Verse theme is active
  if (preferences.theme !== 'spider-verse') return null;

  const isDark = preferences.mode === 'dark' || (preferences.mode === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  // Dark mode: glowing white translucent webs; Light mode: sharp vibrant red webs
  const webStroke = isDark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(230, 36, 41, 0.55)';
  const webSecondaryStroke = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(230, 36, 41, 0.3)';
  const glowFilter = isDark
    ? 'drop-shadow(0 0 6px rgba(255, 255, 255, 0.4))'
    : 'drop-shadow(0 0 4px rgba(230, 36, 41, 0.3))';

  return (
    <div
      className="fixed inset-0 pointer-events-none z-30 overflow-hidden transition-opacity duration-500"
      aria-hidden="true"
    >
      {/* 1. TOP-RIGHT BIG CORNER WEB */}
      <div
        className="absolute top-0 right-0 w-72 h-72 sm:w-96 sm:h-96"
        style={{ filter: glowFilter }}
      >
        <svg
          viewBox="0 0 400 400"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Radial Spokes spreading from top-right corner (400, 0) */}
          <line x1="400" y1="0" x2="0" y2="400" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="40" y2="280" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="100" y2="180" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="200" y2="90" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="280" y2="40" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="160" y2="380" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="280" y2="390" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="350" y2="360" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="0" y2="200" stroke={webStroke} strokeWidth="1.5" />
          <line x1="400" y1="0" x2="0" y2="90" stroke={webStroke} strokeWidth="1.5" />

          {/* Web Spiral Arc 1 (Inner) */}
          <path
            d="M 370 0 Q 370 30 400 30 M 340 0 Q 340 60 400 60"
            stroke={webStroke}
            strokeWidth="1.2"
          />
          {/* Web Spiral Arc 2 */}
          <path
            d="M 310 0 Q 300 90 400 90 M 270 0 Q 260 130 400 130"
            stroke={webSecondaryStroke}
            strokeWidth="1.2"
          />
          {/* Web Spiral Arc 3 */}
          <path
            d="M 230 0 Q 210 170 400 170 M 180 0 Q 150 220 400 220"
            stroke={webStroke}
            strokeWidth="1.2"
          />
          {/* Web Spiral Arc 4 (Big Outer Ribs) */}
          <path
            d="M 130 0 Q 90 270 400 270 M 80 0 Q 40 330 400 330 M 20 0 Q 0 380 400 380"
            stroke={webSecondaryStroke}
            strokeWidth="1.2"
          />
          {/* Fine Web Strands connecting intersections */}
          <path
            d="M 280 40 Q 320 80 350 360 M 200 90 Q 260 160 280 390 M 100 180 Q 170 260 160 380 M 40 280 Q 120 340 0 400"
            stroke={webStroke}
            strokeWidth="1"
            strokeDasharray="2 3"
          />
        </svg>
      </div>

      {/* 2. BOTTOM-LEFT BIG CORNER WEB */}
      <div
        className="absolute bottom-0 left-0 w-64 h-64 sm:w-80 sm:h-80"
        style={{ filter: glowFilter }}
      >
        <svg
          viewBox="0 0 350 350"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Radial Spokes from bottom-left (0, 350) */}
          <line x1="0" y1="350" x2="350" y2="0" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="280" y2="80" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="200" y2="150" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="140" y2="230" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="80" y2="290" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="330" y2="180" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="340" y2="260" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="190" y2="0" stroke={webStroke} strokeWidth="1.5" />
          <line x1="0" y1="350" x2="90" y2="0" stroke={webStroke} strokeWidth="1.5" />

          {/* Web Spiral Rings from (0, 350) */}
          <path
            d="M 0 310 Q 40 310 40 350 M 0 270 Q 80 270 80 350 M 0 220 Q 130 220 130 350 M 0 160 Q 190 160 190 350 M 0 90 Q 260 90 260 350 M 0 20 Q 330 20 330 350"
            stroke={webStroke}
            strokeWidth="1.2"
          />
          <path
            d="M 80 290 Q 140 250 200 150 M 140 230 Q 220 180 280 80 M 190 350 Q 270 230 330 180"
            stroke={webSecondaryStroke}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        </svg>
      </div>

      {/* 3. RANDOM HANGING WEB THREAD WITH SPIDER-ICON */}
      <div className="absolute top-0 left-12 sm:left-24 hidden md:block">
        <svg
          width="40"
          height="160"
          viewBox="0 0 40 160"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ filter: glowFilter }}
        >
          {/* Hanging thread */}
          <line x1="20" y1="0" x2="20" y2="130" stroke={webStroke} strokeWidth="1.2" />
          {/* Subtle vibration anchor */}
          <line x1="0" y1="0" x2="20" y2="35" stroke={webSecondaryStroke} strokeWidth="1" />
          <line x1="40" y1="0" x2="20" y2="45" stroke={webSecondaryStroke} strokeWidth="1" />
          {/* Spider silhouette badge at end of thread */}
          <g transform="translate(13, 128) scale(0.6)">
            {/* Spider Body */}
            <ellipse cx="12" cy="12" rx="5" ry="7" fill={isDark ? '#FFFFFF' : '#E62429'} />
            <circle cx="12" cy="5" r="3.5" fill={isDark ? '#FFFFFF' : '#E62429'} />
            {/* Spider Legs */}
            <path
              d="M 8 7 Q 0 4 3 0 M 16 7 Q 24 4 21 0 M 7 11 Q -2 10 0 17 M 17 11 Q 26 10 24 17 M 7 15 Q -2 18 1 24 M 17 15 Q 26 18 23 24 M 8 18 Q 2 24 6 29 M 16 18 Q 22 24 18 29"
              stroke={isDark ? '#FFFFFF' : '#E62429'}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}

