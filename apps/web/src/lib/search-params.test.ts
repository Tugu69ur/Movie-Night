import { describe, expect, it } from "vitest";
import { readNext, readPage, readQuery, readSort } from "./search-params";

describe("readPage", () => {
  it("reads a valid page", () => {
    expect(readPage({ page: "4" })).toBe(4);
  });

  it("falls back to page 1 rather than throwing at a bored visitor", () => {
    expect(readPage({})).toBe(1);
    expect(readPage({ page: "banana" })).toBe(1);
    expect(readPage({ page: "0" })).toBe(1);
    expect(readPage({ page: "-3" })).toBe(1);
    expect(readPage({ page: "999999999" })).toBe(1);
  });
});

describe("readSort", () => {
  it("accepts the catalogue's sorts and rejects everything else", () => {
    expect(readSort({ sort: "most_viewed" })).toBe("most_viewed");
    expect(readSort({ sort: "curated" })).toBe("curated");
    expect(readSort({ sort: "drop table" })).toBe("newest");
    expect(readSort({})).toBe("newest");
  });
});

describe("readQuery", () => {
  it("trims, and takes the first of a repeated parameter", () => {
    expect(readQuery({ q: "  tram " })).toBe("tram");
    expect(readQuery({ q: ["first", "second"] })).toBe("first");
    expect(readQuery({})).toBe("");
  });

  it("refuses a query longer than the schema allows", () => {
    expect(readQuery({ q: "x".repeat(500) })).toBe("");
  });
});

describe("readNext", () => {
  it("passes the raw value through — validation belongs to safeNext", () => {
    expect(readNext({ next: "/film/salt-flats" })).toBe("/film/salt-flats");
    expect(readNext({})).toBeNull();
  });
});
