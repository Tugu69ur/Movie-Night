import { describe, expect, it } from "vitest";
import { formatCount, formatDate, formatRuntime, formatTimecode, metaLine } from "./format";

describe("formatRuntime", () => {
  it("renders short films in whole minutes", () => {
    expect(formatRuntime(840)).toBe("14 min");
    expect(formatRuntime(660)).toBe("11 min");
  });

  it("switches to hours past sixty minutes", () => {
    expect(formatRuntime(3600)).toBe("1 h");
    expect(formatRuntime(4320)).toBe("1 h 12 min");
  });

  it("treats a missing or zero runtime as nothing to say", () => {
    expect(formatRuntime(null)).toBeNull();
    expect(formatRuntime(0)).toBeNull();
  });
});

describe("formatTimecode", () => {
  it("pads minutes and seconds, and drops an empty hour", () => {
    expect(formatTimecode(0)).toBe("0:00");
    expect(formatTimecode(64)).toBe("1:04");
    expect(formatTimecode(3724)).toBe("1:02:04");
  });

  it("survives the NaN a media element reports before metadata loads", () => {
    expect(formatTimecode(Number.NaN)).toBe("0:00");
    expect(formatTimecode(-5)).toBe("0:00");
  });
});

describe("metaLine", () => {
  it("joins with a middot and drops the parts that are not there", () => {
    expect(metaLine([2024, "14 min", null, undefined, ""])).toBe("2024 · 14 min");
    expect(metaLine([null, null])).toBe("");
  });
});

describe("formatCount", () => {
  it("groups thousands", () => {
    expect(formatCount(1842)).toBe("1,842");
  });
});

describe("formatDate", () => {
  it("renders a stable, zone-independent date", () => {
    expect(formatDate("2026-08-25T13:52:00Z")).toBe("25 Aug 2026");
  });

  it("does not shift the day for a late-evening UTC timestamp", () => {
    expect(formatDate("2026-08-25T23:30:00Z")).toBe("25 Aug 2026");
  });

  it("shows a dash rather than 'Invalid Date' for a value that is not one", () => {
    expect(formatDate("not a date")).toBe("—");
  });
});
