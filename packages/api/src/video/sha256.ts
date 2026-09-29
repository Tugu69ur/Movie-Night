/**
 * SHA-256 and HMAC-SHA256, synchronous and dependency-free.
 *
 * This exists rather than an import of `node:crypto` because `packages/api` is runtime-agnostic
 * (CLAUDE.md rule 4) and the mobile app bundles it. `VideoProvider.verifyWebhook` is synchronous by
 * contract — changing it to `async` would redesign an interface CLAUDE.md calls "not up for
 * redesign" — and `globalThis.crypto.subtle` is the only built-in that is both sync-capable and
 * available, which it is not. So the digest lives here, in ~100 lines, and is checked against the
 * published test vectors in `test/sha256.test.ts`.
 *
 * ## Why DataView and not a typed array
 *
 * The whole compression function is indexing: 64 rounds, each reading a round constant and two
 * message-schedule words. `noUncheckedIndexedAccess` types `arr[i]` as `number | undefined`, and the
 * honest-looking fixes are all bad — `?? 0` is a lie that would quietly produce a wrong digest if
 * an index were ever wrong, and a non-null assertion is banned without a justification on the same
 * line. `DataView.getUint32` returns a plain `number` with no such caveat, and costs the same.
 */

/** The first 32 bits of the fractional parts of the cube roots of the first 64 primes. */
const ROUND_CONSTANT_WORDS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const BLOCK_BYTES = 64;
const DIGEST_BYTES = 32;
const WORDS = 64;

/**
 * The round constants, laid out as big-endian words.
 *
 * Written by hand into a buffer rather than read back out of a `Uint32Array`, because a typed
 * array stores each value in the *platform's* byte order while the algorithm specifies big-endian.
 * `getUint32(0, false)` over a `Uint32Array([0x428a2f98])` returns `0x982f8a42` on any little-endian
 * host, and every digest is then wrong in a way that looks like an arithmetic bug rather than an
 * endianness one.
 */
const K = ((): DataView => {
  const view = new DataView(new ArrayBuffer(ROUND_CONSTANT_WORDS.length * 4));
  for (const [i, word] of ROUND_CONSTANT_WORDS.entries()) view.setUint32(i * 4, word, false);
  return view;
})();

/** JavaScript bitwise operators are 32-bit, so every add has to be truncated back explicitly. */
function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function sha256(input: Uint8Array): Uint8Array {
  // The chaining value is the fractional part of the square roots of the first eight primes. Eight
  // plain variables rather than an array, so the hot loop never indexes it.
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  // message || 0x80 || zeros || 64-bit big-endian bit length, rounded up to a whole block.
  const padded = new Uint8Array((((input.length + 8) >> 6) + 1) << 6);
  padded.set(input);
  padded[input.length] = 0x80;

  const block = new DataView(padded.buffer);
  const bitLength = input.length * 8;
  block.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000), false);
  block.setUint32(padded.length - 4, bitLength >>> 0, false);

  // The message schedule. Sixteen words come from the block, the other forty-eight are derived
  // from earlier ones, and all sixty-four are read back in the round loop.
  const w = new DataView(new ArrayBuffer(WORDS * 4));

  for (let offset = 0; offset < padded.length; offset += BLOCK_BYTES) {
    for (let i = 0; i < 16; i++) w.setUint32(i * 4, block.getUint32(offset + i * 4, false), false);

    for (let i = 16; i < WORDS; i++) {
      const x = w.getUint32((i - 15) * 4, false);
      const y = w.getUint32((i - 2) * 4, false);
      const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
      const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
      w.setUint32(
        i * 4,
        (w.getUint32((i - 16) * 4, false) + s0 + w.getUint32((i - 7) * 4, false) + s1) >>> 0,
        false,
      );
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < WORDS; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K.getUint32(i * 4, false) + w.getUint32(i * 4, false)) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const digest = new Uint8Array(DIGEST_BYTES);
  const out = new DataView(digest.buffer);
  out.setUint32(0, h0, false);
  out.setUint32(4, h1, false);
  out.setUint32(8, h2, false);
  out.setUint32(12, h3, false);
  out.setUint32(16, h4, false);
  out.setUint32(20, h5, false);
  out.setUint32(24, h6, false);
  out.setUint32(28, h7, false);
  return digest;
}

export function toHex(bytes: Uint8Array): string {
  const out = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let hex = "";
  for (let i = 0; i < out.byteLength; i++) hex += out.getUint8(i).toString(16).padStart(2, "0");
  return hex;
}

const encoder = new TextEncoder();

export function utf8(value: string): Uint8Array {
  return encoder.encode(value);
}

/** Accepts the two shapes these digests are ever fed: text and raw bytes. */
function bytes(value: string | Uint8Array): Uint8Array {
  return typeof value === "string" ? utf8(value) : value;
}

export function sha256Hex(value: string | Uint8Array): string {
  return toHex(sha256(bytes(value)));
}

/**
 * HMAC-SHA256, returned as lowercase hex.
 *
 * A key longer than one block is hashed first, which is what RFC 2104 requires and what makes a
 * Bunny access key safe to use directly rather than demanding a pre-digested one.
 */
export function hmacSha256Hex(secret: string | Uint8Array, message: string | Uint8Array): string {
  const key = bytes(secret);

  // A zero-padded copy of the key, or of its digest when the key does not fit in a block.
  const keyBlock = new Uint8Array(BLOCK_BYTES);
  keyBlock.set(key.length > BLOCK_BYTES ? sha256(key) : key);
  const keyView = new DataView(keyBlock.buffer);

  const messageBytes = bytes(message);
  // `inner` is key ⊕ ipad || message, so its length follows the message. `outer` is key ⊕ opad ||
  // SHA256(inner), so its length follows the digest. Getting these swapped throws a RangeError as
  // soon as the message is longer or shorter than 32 bytes, which is why both are spelled out.
  const inner = new Uint8Array(BLOCK_BYTES + messageBytes.length);
  const outer = new Uint8Array(BLOCK_BYTES + DIGEST_BYTES);
  const innerView = new DataView(inner.buffer);
  const outerView = new DataView(outer.buffer);

  for (let i = 0; i < BLOCK_BYTES; i++) {
    const byte = keyView.getUint8(i);
    innerView.setUint8(i, byte ^ 0x36);
    outerView.setUint8(i, byte ^ 0x5c);
  }

  inner.set(messageBytes, BLOCK_BYTES);
  outer.set(sha256(inner), BLOCK_BYTES);

  return toHex(sha256(outer));
}

/**
 * Compares two lowercase hex digests without an early return on the first differing character.
 *
 * Length is not secret — both halves are fixed-width digests, or a digest and a fixed-width
 * constant — so returning early on a length mismatch leaks nothing that matters.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
