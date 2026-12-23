import { describe, expect, it } from "vitest";
import {
  clinicalAssets,
  clinicalStudies,
  indications,
  signals,
  latestSignals,
  getAsset,
  lineMatches,
  reviewedAsOf,
  pendingFDA,
  registryLink,
} from "./clinical-intelligence";
import type { RegulatoryEvent } from "../types";
describe("reviewed clinical intelligence", () => {
  it("preserves independent stable IDs and source URLs without unconditionally requiring a mutable snapshot record", () => {
    expect(new Set(clinicalAssets.map((x) => x.id)).size).toBe(
      clinicalAssets.length,
    );
    for (const group of [indications, clinicalStudies, signals]) {
      expect(new Set(group.map((x) => x.id)).size).toBe(group.length);
      for (const record of group) {
        expect(getAsset(record.assetId), record.id).toBeDefined();
        if (record.nct) {
          expect(record.nct).toMatch(/^NCT\d{8}$/);
          expect(registryLink(record.nct)).toContain(record.nct);
        }
        expect(record.source).toMatch(/^https:\/\//);
        expect(record.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });
  it("separates earlier-line study and actual FDA indication", () => {
    const a = indications.find((i) => i.id === "anito-approved")!,
      b = indications.find((i) => i.id === "anito-earlier")!;
    expect([2, 3, 4, 5].map((n) => lineMatches(a, n))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect([2, 3, 4, 5].map((n) => lineMatches(b, n))).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(a.status).toBe("Accelerated");
    expect(b.status).toBe("Phase 3 study");
    expect(a.nct).not.toBe(b.nct);
  });
  it("preserves the two teclistamab mono label clauses", () => {
    const a = indications.find((i) => i.id === "tec-1")!,
      b = indications.find((i) => i.id === "tec-2")!;
    expect([2, 3, 4, 5].map((n) => lineMatches(a, n))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect([2, 3, 4, 5].map((n) => lineMatches(b, n))).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });
  it("preserves analysis populations and avoids treating one action as multiple approvals", () => {
    const study = clinicalStudies.find((s) => s.id === "anito-fda")!;
    expect(
      study.results
        .filter((r) => r.endpoint === "ORR")
        .map((r) => r.population),
    ).toEqual([
      "107/113 efficacy-evaluable",
      "129 leukapheresed; FDA-adjudicated",
    ]);
    expect(
      latestSignals.filter(
        (s) =>
          s.assetId === "anitocabtagene-autoleucel" && s.kind === "FDA action",
      ),
    ).toHaveLength(1);
    expect(
      latestSignals.some(
        (s) => s.kind === "FDA obligation" || s.kind === "Review target",
      ),
    ).toBe(false);
    expect(clinicalStudies.find((s) => s.id === "bel-7")?.priorCD38).toBe(
      "Refractory excluded",
    );
  });
  it("a new weekly snapshot surfaces source notices without modifying clinical assertions or the clinical review date", () => {
    const make = (id: string, date: string): RegulatoryEvent => ({
      id,
      date,
      asset: "Example",
      title: "Source notice",
      detail: "Unreviewed notice",
      target: "",
      eventType: "Approval",
      sourceUrl: "https://www.fda.gov/example",
    });
    expect(
      pendingFDA([
        make("older", "2026-12-21"),
        make("newer", "2026-12-28"),
      ]).map((e) => e.id),
    ).toEqual(["newer"]);
    expect(pendingFDA([])).toEqual([]);
    expect(reviewedAsOf).toBe("2026-12-22");
    expect(indications.some((i) => i.assetId === "Example")).toBe(false);
  });
});
