// The terms and the privacy policy (docs/*.md) as HTML: for the pages in the app and the public ones (legal-pages.ts).
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

/** Only what the policy uses: headings, paragraphs, "- " lists and tables. */
export function markdownToHtml(md: string): string {
  return md
    .replace(/\r/g, "")
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const h = /^(#{1,3}) (.+)$/.exec(block);
      if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
      if (block.startsWith("|")) {
        const rows = block.split("\n").map((r) => r.slice(1, r.lastIndexOf("|")).split("|").map((c) => inline(c.trim())));
        const row = (cells: string[], tag: string) => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;
        return `<table>${row(rows[0], "th")}${rows.slice(2).map((r) => row(r, "td")).join("")}</table>`;
      }
      // a paragraph, a list, or a paragraph with a list right under it
      const [text, ...items] = `\n${block}`.split(/\n- /);
      const p = text.trim();
      const flat = (s: string) => inline(s.replace(/\s*\n\s*/g, " ").trim());
      return (p ? `<p>${flat(p)}</p>` : "") + (items.length ? `<ul>${items.map((i) => `<li>${flat(i)}</li>`).join("")}</ul>` : "");
    })
    .join("\n");
}

export interface Contact {
  email: string;
  developer: string;
}

/** The owner's name and email from .env; until they are set, words that still make sense. */
export const fillContact = (s: string, c: Contact) =>
  s.replaceAll("[contact email]", c.email || "us through Report a problem in the app").replaceAll("[developer name]", c.developer || "the maker of Opeska");
