import type { Config } from "tailwindcss";

/**
 * FleetDash design tokens
 * ink     – road-sign navy: text, sidebar, map depot
 * brand   – route green: primary actions, routes on the map
 * signal  – number-plate yellow: "live", "you're next", the one loud colour
 * paper   – cool off-white page background
 */
const config: Config = {
  // src/lib holds the status colours (lib/tracking.ts), so it must be scanned too
  content: ["./src/pages/**/*.{js,ts,jsx,tsx,mdx}", "./src/components/**/*.{js,ts,jsx,tsx,mdx}", "./src/app/**/*.{js,ts,jsx,tsx,mdx}", "./src/lib/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#ecf7f3",
          100: "#d2eee4",
          200: "#a6dcc9",
          300: "#6fc3a8",
          400: "#3ba585",
          500: "#15896a",
          600: "#0b7a5c",
          700: "#086449",
          800: "#0a503c",
          900: "#0b4233",
          950: "#04261d",
        },
        ink: {
          DEFAULT: "#0e1b2a",
          900: "#0e1b2a",
          800: "#16273a",
          700: "#1f3550",
          600: "#34506f",
          500: "#5b7490",
        },
        signal: {
          100: "#fff4cc",
          300: "#ffd54d",
          400: "#ffc629",
          500: "#f5b400",
          600: "#d99a00",
          700: "#a87400",
        },
        paper: "#f3f5f4",
        sidebar: {
          DEFAULT: "#0e1b2a",
          light: "#16273a",
          hover: "#1f3550",
        },
      },
      fontFamily: {
        sans: ["Archivo Variable", "Archivo", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Archivo Variable", "Archivo", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: {
        xl: "0.75rem",
        "2xl": "1rem",
      },
      boxShadow: {
        card: "0 1px 0 0 rgb(14 27 42 / 0.04)",
        "card-hover": "0 6px 20px -8px rgb(14 27 42 / 0.18)",
        glow: "0 0 0 1px rgb(14 27 42 / 0.06)",
        lift: "0 18px 40px -18px rgb(14 27 42 / 0.35)",
      },
      animation: {
        "fade-in": "fadeIn 0.25s ease-out",
        "slide-up": "slideUp 0.3s cubic-bezier(.2,.8,.2,1)",
        "slide-in": "slideIn 0.25s cubic-bezier(.2,.8,.2,1)",
        "count-up": "countUp 0.4s ease-out",
      },
      keyframes: {
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideUp: { "0%": { opacity: "0", transform: "translateY(12px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        slideIn: { "0%": { opacity: "0", transform: "translateX(16px)" }, "100%": { opacity: "1", transform: "translateX(0)" } },
        countUp: { "0%": { opacity: "0", transform: "scale(0.9)" }, "100%": { opacity: "1", transform: "scale(1)" } },
      },
    },
  },
  plugins: [],
};
export default config;
