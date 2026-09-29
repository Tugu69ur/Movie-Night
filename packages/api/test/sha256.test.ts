/**
 * The published digests, not digests this implementation produced.
 *
 * `video/sha256.ts` is a hand-written SHA-256 that exists because `packages/api` cannot import
 * `node:crypto` without breaking the mobile bundle, and because `verifyWebhook` has to be
 * synchronous so `crypto.subtle` is out. A wrong-but-consistent implementation would pass every
 * test written against itself, so every assertion here is an RFC 6234 / FIPS 180-4 vector that a
 * real implementation is known to satisfy.
 */
import { describe, expect, it } from "vitest";
import { constantTimeEqual, hmacSha256Hex, sha256Hex, toHex, utf8 } from "../src/video/sha256";

const fill = (byte: number, count: number): Uint8Array => new Uint8Array(count).fill(byte);

describe("sha256", () => {
  it("hashes the empty string", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("hashes a one-block message", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("hashes a message that is not a whole number of blocks", () => {
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });

  it("hashes a message that spans many blocks", () => {
    expect(sha256Hex(fill(0x61, 1_000_000))).toBe(
      "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0",
    );
  });

  it("encodes text as UTF-8 rather than one byte per code unit", () => {
    // A multi-byte input is only correct if the encoder is real; treating each char as a byte
    // happens to work for ASCII and silently breaks for everything else.
    expect(sha256Hex("café")).toBe(sha256Hex(utf8("café")));
    expect(utf8("café")).toHaveLength(5);
  });

  it("renders bytes as zero-padded lowercase hex", () => {
    expect(toHex(new Uint8Array([0x00, 0x0f, 0xa0, 0xff]))).toBe("000fa0ff");
  });
});

describe("hmacSha256Hex", () => {
  // RFC 4231 §4.
  it("matches test case 1", () => {
    expect(hmacSha256Hex(fill(0x0b, 20), "Hi There")).toBe(
      "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
    );
  });

  it("matches test case 2", () => {
    expect(hmacSha256Hex("Jefe", "what do ya want for nothing?")).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
  });

  it("matches test case 3", () => {
    expect(hmacSha256Hex(fill(0xaa, 20), fill(0xdd, 50))).toBe(
      "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe",
    );
  });

  it("matches test case 6, whose key is longer than one block", () => {
    expect(
      hmacSha256Hex(fill(0xaa, 131), "Test Using Larger Than Block-Size Key - Hash Key First"),
    ).toBe("60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54");
  });
});

describe("constantTimeEqual", () => {
  it("accepts identical digests", () => {
    expect(constantTimeEqual("abc123", "abc123")).toBe(true);
  });

  it("rejects a difference in the last character", () => {
    expect(constantTimeEqual("abc123", "abc124")).toBe(false);
  });

  it("rejects a difference of length", () => {
    expect(constantTimeEqual("abc123", "abc1234")).toBe(false);
  });

  it("rejects the empty string against the empty string only", () => {
    expect(constantTimeEqual("", "")).toBe(true);
    expect(constantTimeEqual("", "a")).toBe(false);
  });
});
