import { describe, expect, it } from "vitest";
import { slugSchema } from "@movienight/types";
import { slugify } from "./slug";

describe("slugify", () => {
  it("lowercases and joins words with hyphens", () => {
    expect(slugify("The Last Tram")).toBe("the-last-tram");
  });

  it("folds accents to their base letter rather than dropping the vowel", () => {
    expect(slugify("Café Noir")).toBe("cafe-noir");
    expect(slugify("Jörmungandr")).toBe("jormungandr");
  });

  it("drops apostrophes instead of turning them into separators", () => {
    expect(slugify("Don't Look Away")).toBe("dont-look-away");
    expect(slugify("Don’t Look Away")).toBe("dont-look-away");
  });

  it("collapses runs of punctuation and trims the ends", () => {
    expect(slugify("  ...Hello --- World!!  ")).toBe("hello-world");
  });

  it("never ends on a hyphen, even when the 80-character cut lands on one", () => {
    const long = `${"a".repeat(79)} tail`;
    const result = slugify(long);
    expect(result.endsWith("-")).toBe(false);
    expect(result.length).toBeLessThanOrEqual(80);
  });

  it("produces only what the database's own slug schema accepts", () => {
    for (const title of ["The Last Tram", "Café Noir", "90 Seconds of Silence", "A — B"]) {
      expect(slugSchema.safeParse(slugify(title)).success).toBe(true);
    }
  });

  it("returns an empty string when there is nothing sluggable, rather than a stray hyphen", () => {
    expect(slugify("")).toBe("");
    expect(slugify("!!!")).toBe("");
  });
});
