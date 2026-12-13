import { describe, expect, it } from "vitest";
import { localizeValidationMessage } from "./validation";

describe("localizeValidationMessage", () => {
  it("translates shared schema messages and numeric length bounds", () => {
    expect(localizeValidationMessage("Check the fields above.")).toBe(
      "Дээрх талбаруудыг шалгана уу.",
    );
    expect(localizeValidationMessage("Too small: expected string to have >=3 characters")).toBe(
      "Дор хаяж 3 тэмдэгт оруулна уу.",
    );
    expect(localizeValidationMessage("Too big: expected number to be <=2030")).toBe(
      "Утга 2030-аас ихгүй байна.",
    );
  });

  it("keeps undefined absent and gives unknown schema messages a Mongolian fallback", () => {
    expect(localizeValidationMessage(undefined)).toBeUndefined();
    expect(localizeValidationMessage("Unexpected schema message")).toBe(
      "Оруулсан мэдээллээ шалгана уу.",
    );
  });
});
