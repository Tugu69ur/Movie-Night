/**
 * NativeWind theme.
 *
 * The palette is the one fixed in the Phase 3 design pass and recorded in CLAUDE.md; it is the
 * same set of tokens `apps/web/src/app/globals.css` defines, spelled as a Tailwind 3 config
 * because NativeWind 4 is built on Tailwind 3's engine.
 *
 * `ink-faint` stays above the WCAG AA contrast floor on every raised surface. Any new grey has to clear 4.5:1 against
 * `surface-raised`, the darkest thing text sits on.
 *
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        ground: "#0B0B10",
        surface: "#16161E",
        "surface-raised": "#20202B",
        "surface-hover": "#282833",
        ink: "#F4F4F5",
        "ink-muted": "#A3A3B2",
        "ink-faint": "#9B9BAD",
        accent: "#FF4757",
        "accent-strong": "#FF6975",
        "accent-ink": "#0B0B10",
        gold: "#FFC53D",
        border: "#2C2C3A",
        danger: "#F87171",
      },
      borderRadius: {
        card: "10px",
        pill: "999px",
      },
    },
  },
  plugins: [],
};
