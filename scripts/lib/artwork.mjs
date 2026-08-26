/**
 * Generated key art for the seeded catalogue.
 *
 * The buckets have been empty since Phase 1 (docs/PLAN.md §9 item 8): the seed writes
 * `poster_path` values but uploads nothing, so every seeded film renders a broken image against
 * a real Supabase project. This draws stand-in art for those exact paths.
 *
 * It is deliberately typographic rather than photographic. A generated "photo" would look like a
 * failed asset; a designed title card reads as a placeholder that someone chose, and it obeys the
 * house rules from CLAUDE.md — near-black ground, one warm accent, poster art as the only
 * saturated colour on the page.
 *
 * Each film gets one hue, derived from its slug, so the same film is the same colour on every
 * machine and every regeneration. That determinism is the point: re-running the uploader must not
 * reshuffle the catalogue's colours.
 */

/** The ground and accent from the design tokens. Kept in sync with globals.css by hand. */
const GROUND = "#0B0B0F";
const INK = "#F4F4F5";
const INK_FAINT = "#8B8B95";
const ACCENT = "#F0B429";

/** A stable 32-bit hash. FNV-1a — small, well-distributed, and no dependency. */
function hash(text) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

/**
 * The hue for a slug, kept away from the accent's amber.
 *
 * The accent sits at roughly 43°. A poster landing on the same hue would make the play button
 * and the focus ring disappear into the art, so the 20°–70° wedge is skipped and the rest of the
 * wheel is used at full width.
 */
function hueFor(slug) {
  const raw = hash(slug) % 310;
  return raw < 20 ? raw + 70 : raw + 50;
}

function escapeXml(text) {
  return text.replace(
    /[<>&'"]/g,
    (character) =>
      ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[character],
  );
}

/**
 * Breaks a title into lines that fit the width.
 *
 * Measured in ex-widths rather than by rendering, because the whole point of this file is to run
 * without a browser. `0.56em` per character is a decent average for a bold sans at these sizes;
 * being slightly conservative costs a line break, and being wrong the other way costs a title
 * running off the edge.
 */
function wrap(title, maxChars) {
  const words = title.split(/\s+/);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (candidate.length <= maxChars || current === "") current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") lines.push(current);
  return lines;
}

/**
 * The shared background: a dark ground, one wide radial wash in the film's hue, and a fine
 * diagonal rule pattern that gives the JPEG something to compress and the eye something to read
 * as texture rather than as a gradient banding artefact.
 */
function backdropLayers(hue, width, height, id) {
  return `
  <defs>
    <radialGradient id="wash-${id}" cx="30%" cy="18%" r="95%">
      <stop offset="0%"  stop-color="hsl(${hue} 62% 46%)" stop-opacity="0.92" />
      <stop offset="46%" stop-color="hsl(${hue} 54% 22%)" stop-opacity="0.75" />
      <stop offset="100%" stop-color="${GROUND}" stop-opacity="1" />
    </radialGradient>
    <linearGradient id="veil-${id}" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%"  stop-color="${GROUND}" stop-opacity="0.96" />
      <stop offset="55%" stop-color="${GROUND}" stop-opacity="0.35" />
      <stop offset="100%" stop-color="${GROUND}" stop-opacity="0.1" />
    </linearGradient>
    <pattern id="rules-${id}" width="14" height="14" patternUnits="userSpaceOnUse"
             patternTransform="rotate(35)">
      <line x1="0" y1="0" x2="0" y2="14" stroke="${INK}" stroke-opacity="0.05" stroke-width="1" />
    </pattern>
  </defs>
  <rect width="${width}" height="${height}" fill="${GROUND}" />
  <rect width="${width}" height="${height}" fill="url(#wash-${id})" />
  <rect width="${width}" height="${height}" fill="url(#rules-${id})" />
  <rect width="${width}" height="${height}" fill="url(#veil-${id})" />`;
}

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

/** A 2:3 poster: title, a rule in the accent, and the year and director underneath. */
export function posterSvg({ title, year, director, slug }) {
  const width = 600;
  const height = 900;
  const hue = hueFor(slug);
  const lines = wrap(title, 13);
  const size = lines.length > 2 ? 62 : 76;
  const blockTop = height - 150 - lines.length * (size + 8);

  const titleLines = lines
    .map(
      (line, index) =>
        `<text x="56" y="${blockTop + index * (size + 8)}" font-family="${FONT}" font-size="${size}" ` +
        `font-weight="700" fill="${INK}" letter-spacing="-1.6">${escapeXml(line)}</text>`,
    )
    .join("\n    ");

  const meta = [year, director].filter(Boolean).join("  ·  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${backdropLayers(hue, width, height, "p")}
    <rect x="56" y="${blockTop + lines.length * (size + 8) + 6}" width="72" height="4" fill="${ACCENT}" />
    ${titleLines}
    <text x="56" y="${blockTop + lines.length * (size + 8) + 60}" font-family="${FONT}" font-size="22"
          font-weight="600" fill="${INK_FAINT}" letter-spacing="1.4">${escapeXml(meta)}</text>
</svg>`;
}

/** A 16:9 backdrop. The copy sits left, where the hero's own gradients guarantee contrast. */
export function backdropSvg({ title, slug }) {
  const width = 1600;
  const height = 900;
  const hue = hueFor(slug);
  const lines = wrap(title, 16);

  const titleLines = lines
    .map(
      (line, index) =>
        `<text x="110" y="${420 + index * 104}" font-family="${FONT}" font-size="96" ` +
        `font-weight="700" fill="${INK}" fill-opacity="0.9" letter-spacing="-2.4">${escapeXml(line)}</text>`,
    )
    .join("\n    ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${backdropLayers(hue, width, height, "b")}
    <rect x="110" y="${300}" width="96" height="5" fill="${ACCENT}" />
    ${titleLines}
</svg>`;
}

/** 16:10 category artwork — the aspect the category card actually renders. */
export function categorySvg({ name, slug }) {
  const width = 1200;
  const height = 750;
  const hue = hueFor(slug);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${backdropLayers(hue, width, height, "c")}
    <rect x="80" y="${height - 210}" width="80" height="5" fill="${ACCENT}" />
    <text x="80" y="${height - 120}" font-family="${FONT}" font-size="92" font-weight="700"
          fill="${INK}" letter-spacing="-2.2">${escapeXml(name)}</text>
</svg>`;
}
