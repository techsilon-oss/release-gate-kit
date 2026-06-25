import { describe, it, expect } from "vitest";
import {
  parseJunitCounts,
  computeVerdict,
  renderReport,
  type CheckResult,
} from "./release-gate";

const mk = (label: string, status: CheckResult["status"], detail = ""): CheckResult => ({
  label,
  ciJob: "Job",
  status,
  durationMs: 0,
  detail,
});

describe("parseJunitCounts", () => {
  it("parses tests + failures", () => {
    expect(parseJunitCounts('<testsuites name="x" tests="2374" failures="0">')).toEqual({
      tests: 2374,
      failures: 0,
    });
  });
  it("parses regardless of attribute order", () => {
    expect(parseJunitCounts('<testsuites failures="3" tests="100">')).toEqual({
      tests: 100,
      failures: 3,
    });
  });
  it("returns null on garbage", () => {
    expect(parseJunitCounts("<nope>")).toBeNull();
  });
});

describe("computeVerdict", () => {
  it("ok when all pass", () => {
    expect(computeVerdict([mk("A", "pass"), mk("B", "pass")]).ok).toBe(true);
  });
  it("not ok when any fail, and names the failures", () => {
    const v = computeVerdict([mk("A", "pass"), mk("B", "fail")]);
    expect(v.ok).toBe(false);
    expect(v.failed).toEqual(["B"]);
  });
  it("skips do not flip ok", () => {
    expect(computeVerdict([mk("A", "pass"), mk("E2E", "skip")]).ok).toBe(true);
  });
  it("empty is ok", () => {
    expect(computeVerdict([]).ok).toBe(true);
  });
});

describe("renderReport", () => {
  const meta = {
    timestamp: "2026-01-01T00:00:00.000Z",
    branch: "feature/x",
    base: "origin/main",
    sha: "abc1234",
    full: false,
  };
  it("renders a GREEN verdict with rows, meta, and a SKIPPED marker", () => {
    const md = renderReport([mk("Lint", "pass", "0 errors"), mk("E2E", "skip", "run --full")], meta);
    expect(md).toContain("GREEN");
    expect(md).toContain("abc1234");
    expect(md).toContain("feature/x");
    expect(md).toContain("Lint");
    expect(md).toContain("SKIPPED");
  });
  it("renders a RED verdict naming the failed check", () => {
    const md = renderReport([mk("Unit & Integration", "fail", "2 failures")], meta);
    expect(md).toContain("RED");
    expect(md).toContain("Unit & Integration");
  });
});
