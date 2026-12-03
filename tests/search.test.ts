import { describe, expect, it } from "vitest";
import { mlToRoman, phon, lev, searchItems, synonyms } from "@/lib/search";

const items = [
  { id: 1, title: "Kasavu Set Saree", category: "Sarees", description: "Traditional Kerala cotton saree with golden border" },
  { id: 2, title: "Cotton Kurti", category: "Women", description: "Soft daily wear kurti" },
  { id: 3, title: "Men's Formal Shirt", category: "Men", description: "Slim fit office shirt" },
  { id: 4, title: "Leather Slippers", category: "Footwear", description: "Comfortable chappal for daily use" },
  { id: 5, title: "Gold Plated Earrings", category: "Jewellery", description: "Light weight jhumka style" },
  { id: 6, title: "Steel Water Bottle", category: "Kitchen", description: "1 litre insulated bottle" },
];
const ids = (q: string, o = {}) => searchItems(q, items, o).hits.map((h) => h.id);

describe("Malayalam transliteration", () => {
  it("turns Malayalam letters into Latin", () => {
    expect(mlToRoman("സാരി")).toBe("saari");
    expect(mlToRoman("ചായ")).toBe("chaaya");
    expect(mlToRoman("മുണ്ട്")).toBe("muntu");
  });
  it("gives spelling variants the same sound key", () => {
    expect(phon("saree")).toBe(phon("sari"));
    expect(phon("saree")).toBe(phon("saari"));
    expect(phon("സാരി")).toBe(phon("saree"));
    expect(phon("thenga")).toBe(phon("tenga"));
    expect(phon("മുണ്ട്")).toBe(phon("mundu"));
  });
  it("keeps different words apart", () => {
    expect(phon("shirt")).not.toBe(phon("short"));
  });
});

describe("edit distance", () => {
  it("counts changes and stops early", () => {
    expect(lev("kitten", "sitting", 5)).toBe(3);
    expect(lev("abc", "abc")).toBe(0);
    expect(lev("a", "abcdefgh", 2)).toBeGreaterThan(2);
  });
});

describe("product search", () => {
  it("finds exact and partial words", () => {
    expect(ids("saree")[0]).toBe(1);
    expect(ids("cotton").sort()).toEqual([1, 2]);
    expect(ids("shi")).toContain(3); // prefix
  });
  it("needs every word to match", () => {
    expect(ids("cotton kurti")).toEqual([2]);
  });
  it("finds Manglish spellings", () => {
    expect(ids("sari")).toContain(1);
    expect(ids("saari")).toContain(1);
    expect(ids("kurthi")).toContain(2);
  });
  it("finds products from a Malayalam query", () => {
    expect(ids("സാരി")).toContain(1);
    expect(ids("ചെരുപ്പ്")).toContain(4);
    expect(ids("chappal")).toContain(4);
  });
  it("does not match random description words by typo", () => {
    expect(ids("kathi")).toEqual([]);
    expect(ids("കത്തി")).toEqual([]);   // no product with this sound anywhere
  });
  it("understands synonyms", () => {
    expect(synonyms("chappal")).toContain("slippers");
    expect(ids("sandals")).toContain(4);
    expect(ids("jhumka")).toContain(5);
  });
  it("fixes typos and says what it used", () => {
    const r = searchItems("slipers", items);
    expect(r.hits.map((h) => h.id)).toContain(4);
    const t = searchItems("formla", items);
    expect(t.hits.map((h) => h.id)).toContain(3);
  });
  it("offers \"did you mean\" next to results found despite a typo", () => {
    const r = searchItems("bottel", items);
    expect(r.hits[0].id).toBe(6);
    expect(r.suggestion).toBe("bottle");
  });
  it("switches to the corrected spelling when nothing matches as typed", () => {
    const r = searchItems("kasovu", items);
    expect(r.hits.map((h) => h.id)).toContain(1);
    expect(r.suggestion).toBe("kasavu");
  });
  it("gives no suggestion for correct words", () => {
    expect(searchItems("saree", items).suggestion).toBeNull();
  });
  it("returns nothing for unrelated words", () => {
    const r = searchItems("zzzzqqq", items);
    expect(r.hits).toEqual([]);
    expect(r.mode).toBe("none");
  });
  it("falls back to partial matches when only some words match", () => {
    const r = searchItems("cotton bottle", items);
    expect(r.mode).toBe("partial");
    expect(r.hits.length).toBeGreaterThan(0);
  });
  it("ranks title matches above description matches", () => {
    const r = searchItems("kurti", items).hits;
    expect(r[0].id).toBe(2);
  });
  it("search-as-you-type matches unfinished words", () => {
    expect(ids("sli", { typing: true })).toContain(4);
    expect(ids("kasa", { typing: true })).toContain(1);
    expect(ids("", { typing: true })).toEqual([]);
  });
});
