import React from 'react';

// Exact vector path of the classic 1989 Batman bat silhouette mapped to 100x60 viewBox
export const BATMAN_BAT_PATH =
  'M 49.75,13.33 L 51.23,13.33 L 51.72,13.82 L 52.7,13.33 L 52.7,12.35 L 53.69,10.39 L 54.67,9.9 L 55.16,10.39 L 55.16,15.78 L 55.66,16.27 L 55.66,19.22 L 56.15,19.71 L 56.64,21.67 L 59.1,23.63 L 60.08,23.63 L 60.57,24.12 L 62.54,24.12 L 63.03,23.63 L 64.51,23.63 L 65.49,23.14 L 66.48,22.16 L 66.97,22.16 L 67.95,20.69 L 68.44,20.69 L 69.43,18.73 L 69.43,14.31 L 68.44,12.35 L 67.46,11.37 L 67.95,10.88 L 70.9,11.37 L 72.38,12.35 L 73.36,12.35 L 76.31,13.82 L 77.3,13.82 L 78.28,14.8 L 80.74,15.78 L 84.18,18.73 L 84.67,18.73 L 89.1,24.12 L 89.59,26.08 L 90.08,26.57 L 90.08,28.04 L 90.57,28.53 L 90.57,31.47 L 90.08,31.96 L 90.08,33.43 L 88.11,37.35 L 83.2,42.25 L 82.7,42.25 L 81.23,43.73 L 79.75,44.22 L 78.77,45.2 L 76.8,46.18 L 75.82,46.18 L 75.33,46.67 L 74.34,46.18 L 75.33,45.2 L 76.31,43.24 L 76.31,39.8 L 74.34,37.35 L 73.36,36.86 L 69.43,36.86 L 68.93,37.35 L 67.95,37.35 L 65.49,39.31 L 64.51,41.27 L 63.52,40.29 L 62.54,38.33 L 60.57,37.84 L 60.08,37.35 L 59.1,37.35 L 58.61,37.84 L 57.13,37.84 L 53.69,40.29 L 51.72,43.73 L 51.72,44.71 L 50.74,46.18 L 50.74,47.16 L 49.75,48.14 L 49.26,47.16 L 49.26,46.18 L 48.28,44.71 L 48.28,43.73 L 46.31,40.29 L 42.87,37.84 L 41.39,37.84 L 40.9,37.35 L 39.92,37.35 L 39.43,37.84 L 37.46,38.33 L 36.48,40.29 L 35.49,41.27 L 34.51,39.31 L 32.05,37.35 L 31.07,37.35 L 30.57,36.86 L 26.64,36.86 L 25.66,37.35 L 23.69,39.8 L 23.69,43.24 L 24.67,45.2 L 25.66,46.18 L 24.67,46.67 L 24.18,46.18 L 23.2,46.18 L 21.23,45.2 L 20.25,44.22 L 18.77,43.73 L 17.3,42.25 L 16.8,42.25 L 11.89,37.35 L 9.92,33.43 L 9.92,31.96 L 9.43,31.47 L 9.43,28.53 L 9.92,28.04 L 9.92,26.57 L 10.41,26.08 L 10.9,24.12 L 15.33,18.73 L 15.82,18.73 L 19.26,15.78 L 21.72,14.8 L 22.7,13.82 L 23.69,13.82 L 26.64,12.35 L 27.62,12.35 L 29.1,11.37 L 32.05,10.88 L 32.54,11.37 L 31.56,12.35 L 30.57,14.31 L 30.57,18.73 L 31.56,20.69 L 32.05,20.69 L 33.03,22.16 L 33.52,22.16 L 34.51,23.14 L 35.49,23.63 L 36.97,23.63 L 37.46,24.12 L 39.43,24.12 L 39.92,23.63 L 40.9,23.63 L 43.36,21.67 L 43.85,19.71 L 44.34,19.22 L 44.34,16.27 L 44.84,15.78 L 44.84,10.39 L 45.33,9.9 L 46.31,10.39 L 47.3,12.35 L 47.3,13.33 L 48.28,13.82 L 48.77,13.33 Z';

interface BatmanLogoProps {
  className?: string;
  variant?: 'oval' | 'silhouette';
  yellowColor?: string;
  batColor?: string;
  strokeColor?: string;
}

/**
 * Authentic Classic Batman Oval Emblem (1989 / Comic Classic)
 * Exactly matches the iconic yellow ellipse with symmetrical black bat silhouette
 */
export function BatmanLogo({
  className = 'w-6 h-4',
  variant = 'oval',
  yellowColor = '#FFE600',
  batColor = '#000000',
  strokeColor = '#000000',
}: BatmanLogoProps) {
  if (variant === 'silhouette') {
    return (
      <svg
        viewBox="0 0 100 60"
        className={className}
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d={BATMAN_BAT_PATH} />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 100 60"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer Yellow Oval Ring */}
      <ellipse
        cx="50"
        cy="30"
        rx="46"
        ry="26"
        fill={yellowColor}
        stroke={strokeColor}
        strokeWidth="2.5"
      />
      {/* Iconic Inner Bat Silhouette */}
      <path d={BATMAN_BAT_PATH} fill={batColor} />
    </svg>
  );
}

