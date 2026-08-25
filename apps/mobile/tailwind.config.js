/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        ground: "#0B0B0F",
        surface: "#131318",
        "surface-raised": "#1C1C23",
        ink: "#F4F4F5",
        "ink-muted": "#A1A1AA",
        "ink-faint": "#71717A",
        accent: "#F0B429",
        "accent-ink": "#0B0B0F",
        border: "#27272E",
      },
    },
  },
  plugins: [],
};
