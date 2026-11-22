import React from 'react';

export function DoctorDoomLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Emerald Green Latverian Cloak/Hood Outer */}
      <path
        d="M32 4C18 4 10 14 10 28C10 44 14 56 16 60H48C50 56 54 44 54 28C54 14 46 4 32 4Z"
        fill="#1B5E20"
        stroke="#2E7D32"
        strokeWidth="2"
      />
      
      {/* Inner Hood Shadow */}
      <path
        d="M32 10C21 10 15 18 15 30C15 44 19 54 21 57H43C45 54 49 44 49 30C49 18 43 10 32 10Z"
        fill="#0D110F"
      />

      {/* Titanium / Chrome Silver Forged Face Mask */}
      <path
        d="M21 24C21 20 25 18 32 18C39 18 43 20 43 24V46C43 51 38 54 32 54C26 54 21 51 21 46V24Z"
        fill="url(#doomMetalGradient)"
        stroke="#A8B2B8"
        strokeWidth="1.5"
      />

      {/* Mask Brow & Nose Ridge */}
      <path
        d="M26 26L32 30L38 26"
        stroke="#4A5550"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M32 30V40"
        stroke="#4A5550"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Arcane Mystic Green Eye Slits (Glow) */}
      <path
        d="M25 32H29"
        stroke="#00E676"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M35 32H39"
        stroke="#00E676"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Mouth Vent Grill Slits */}
      <path
        d="M27 44H37M28 47H36M29 50H35"
        stroke="#27302C"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Rivet Fasteners */}
      <circle cx="23" cy="22" r="1" fill="#FFFFFF" />
      <circle cx="41" cy="22" r="1" fill="#FFFFFF" />
      <circle cx="23" cy="46" r="1" fill="#FFFFFF" />
      <circle cx="41" cy="46" r="1" fill="#FFFFFF" />

      {/* Gradients */}
      <defs>
        <linearGradient id="doomMetalGradient" x1="21" y1="18" x2="43" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#CED6D8" />
          <stop offset="0.4" stopColor="#9AA5A0" />
          <stop offset="0.8" stopColor="#4A5550" />
          <stop offset="1" stopColor="#2F3632" />
        </linearGradient>
      </defs>
    </svg>
  );
}

