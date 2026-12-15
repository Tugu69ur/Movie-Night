import { describe, expect, it } from "vitest";
import { phoneNumberSchema, phoneOtpSchema } from "./auth";

describe("phone auth schemas", () => {
  it("accepts E.164 phone numbers and rejects local-only formats", () => {
    expect(phoneNumberSchema.safeParse("+97699112233").success).toBe(true);
    expect(phoneNumberSchema.safeParse("99112233").success).toBe(false);
  });

  it("accepts six-digit SMS codes only", () => {
    expect(phoneOtpSchema.safeParse("123456").success).toBe(true);
    expect(phoneOtpSchema.safeParse("12345").success).toBe(false);
    expect(phoneOtpSchema.safeParse("12a456").success).toBe(false);
  });
});
