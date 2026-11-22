/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--bg-main)",
        foreground: "var(--text-main)",
        surface: {
          DEFAULT: "var(--surface)",
          card: "var(--surface-card)",
          elevated: "var(--surface-elevated)",
          subtle: "var(--surface-subtle)",
        },
        border: "var(--border-color)",
        accent: {
          DEFAULT: "var(--accent-color)",
          hover: "var(--accent-hover)",
          muted: "var(--accent-muted)",
          foreground: "var(--accent-foreground)",
        },
        muted: {
          DEFAULT: "var(--text-muted)",
          surface: "var(--surface-muted)",
        },
        danger: {
          DEFAULT: "#FF3B30",
          hover: "#D70015",
          muted: "rgba(255, 59, 48, 0.12)",
        },
        success: {
          DEFAULT: "#34C759",
          hover: "#248A3D",
          muted: "rgba(52, 199, 89, 0.12)",
        },
        warning: {
          DEFAULT: "#FF9500",
          muted: "rgba(255, 149, 0, 0.12)",
        },
      },
      borderRadius: {
        custom: "var(--app-radius)",
        squircle: "22px",
      },
      backdropBlur: {
        glass: "var(--glass-blur)",
      },
      boxShadow: {
        elevation: "0 8px 30px rgba(0, 0, 0, 0.08)",
        apple: "0 8px 30px rgba(0, 0, 0, 0.08)",
        "elevation-high": "0 20px 40px rgba(0, 0, 0, 0.12)",
        glow: "0 0 25px var(--accent-glow)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "Cascadia Code", "Menlo", "Consolas", "monospace"],
      },
      spacing: {
        "safe-top": "env(safe-area-inset-top, 0px)",
        "safe-bottom": "env(safe-area-inset-bottom, 0px)",
        "safe-left": "env(safe-area-inset-left, 0px)",
        "safe-right": "env(safe-area-inset-right, 0px)",
      },
    },
  },
  plugins: [],
};

