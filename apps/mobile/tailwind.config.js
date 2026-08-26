/**
 * NativeWind theme.
 *
 * The palette is the one fixed in the Phase 3 design pass and recorded in CLAUDE.md; it is the
 * same set of tokens `apps/web/src/app/globals.css` defines, spelled as a Tailwind 3 config
 * because NativeWind 4 is built on Tailwind 3's engine.
 *
 * `ink-faint` is #8B8B95, not the #71717A this file carried from Phase 0. That value is 4.06:1
 * on the ground colour, fails WCAG AA, and was replaced on web when the axe sweep caught it —
 * mobile kept the failing grey until Phase 5. Any new grey has to clear 4.5:1 against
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
        ground: "#0B0B0F",
        surface: "#131318",
        "surface-raised": "#1C1C23",
        "surface-hover": "#24242C",
        ink: "#F4F4F5",
        "ink-muted": "#A1A1AA",
        "ink-faint": "#8B8B95",
        accent: "#F0B429",
        "accent-strong": "#FFC94A",
        "accent-ink": "#0B0B0F",
        border: "#27272E",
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
