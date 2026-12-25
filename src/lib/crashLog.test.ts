import { beforeEach, describe, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
const { clearProblems, logProblem, mask, problems, reportText } = await import("./crashLog");

beforeEach(() => kept.clear());

describe("problem log", () => {
  it("leaves out phone numbers, emails and UPI IDs", () => {
    expect(mask("Ramesh 98765 43210, +91-9876543210, a.b@mail.com, shop@okaxis")).toBe("Ramesh [number], +[number], [id], [id]");
    expect(mask("line 42 of 150")).toBe("line 42 of 150");
  });

  it("counts the same problem instead of repeating it, and keeps the last 20", () => {
    const same = new Error("boom");
    logProblem("app", same);
    logProblem("app", same);
    expect(problems()).toHaveLength(1);
    expect(problems()[0].times).toBe(2);
    for (let i = 0; i < 30; i++) logProblem("app", `different ${i}`);
    expect(problems()).toHaveLength(20);
    expect(problems().at(-1)!.text).toBe("app: different 29");
  });

  it("survives a damaged log and can be cleared", () => {
    kept.set("opeska:problems", "{not json");
    expect(problems()).toEqual([]);
    logProblem("app", "x");
    clearProblems();
    expect(problems()).toEqual([]);
  });

  it("the report has the note, the version and what went wrong", () => {
    logProblem("background", new Error("no answer for 9876543210"));
    const text = reportText("The total is wrong");
    expect(text).toMatch(/^The total is wrong\n/);
    expect(text).toMatch(/Opeska \d+\.\d+\.\d+/);
    expect(text).toContain("background: Error: no answer for [number]");
    expect(text).not.toContain("9876543210");
  });
});
