import { describe, expect, it } from "vitest";
import { keyboardOpen } from "./keyboard";

describe("is the keyboard open", () => {
  it.each([
    ["typing, half the page gone", true, 430, 752, true],
    ["typing on a keyboard plugged in: the page is as tall as ever", true, 752, 752, false],
    ["a shorter page, but nothing is typed (split screen)", false, 400, 752, false],
    ["only the address bar came back", true, 700, 752, false],
  ])("%s", (_, typing, h, full, want) => expect(keyboardOpen(typing, h, full)).toBe(want));
});
