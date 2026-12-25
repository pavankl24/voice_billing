import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legalPage } from "../../legal-pages";
import { markdownToHtml } from "./markdown";


describe("privacy page", () => {
  it("turns the policy's markdown into safe HTML", () => {
    expect(markdownToHtml("## 1. A & B\n\nText **bold**:\n- one\n  more\n- [x](https://e.com/a)")).toBe(
      '<h2>1. A &amp; B</h2>\n<p>Text <b>bold</b>:</p><ul><li>one more</li><li><a href="https://e.com/a" target="_blank" rel="noopener">x</a></li></ul>',
    );
    expect(markdownToHtml("| A | B |\n| --- | --- |\n| <i> | 2 |")).toBe("<table><tr><th>A</th><th>B</th></tr><tr><td>&lt;i&gt;</td><td>2</td></tr></table>");
  });

  it.each(["privacy-policy", "terms"])("%s has no blanks or leftover markdown once the owner's details are set", (file) => {
    const html = legalPage("Opeska", readFileSync(`docs/${file}.md`, "utf8"), { email: "help@example.com", developer: "Example Shop Apps" });
    const body = html.slice(html.indexOf("<body>"));
    expect(body).toContain("help@example.com");
    expect(body).not.toMatch(/\[[^\]]*\]|\*\*|\]\(|^#/m);
    expect(body.match(/<h2>/g)!.length).toBeGreaterThan(10);
  });
});
