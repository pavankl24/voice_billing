// The public privacy page (/privacy.html) and terms (/terms.html) are made from docs/privacy-policy.md
// and docs/terms.md, so there is one text to keep right. The contact email and developer name come from .env, for it and for
// public/delete-account.html.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { fillContact, markdownToHtml, type Contact } from "./src/lib/markdown";

export const legalPage = (title: string, md: string, c: Contact) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { font: 16px/1.55 system-ui, "Noto Sans Kannada", sans-serif; max-width: 720px; margin: 0 auto; padding: 20px 18px 40px; color: #15211f; background: #fff; color-scheme: light; }
  h1 { font-size: 26px; } h2 { font-size: 19px; margin-top: 28px; } a { color: #00565e; } li { margin: 4px 0; }
  table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #c5d3d8; padding: 8px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
</style>
</head>
<body>
${markdownToHtml(fillContact(md, c))}
</body>
</html>
`;

const PAGES = [
  { file: "privacy.html", title: "Opeska privacy policy", from: "docs/privacy-policy.md" },
  { file: "terms.html", title: "Opeska terms of use", from: "docs/terms.md" },
] as const;

export function legalPages(contact: Contact): Plugin {
  const page = (p: (typeof PAGES)[number]) => legalPage(p.title, readFileSync(p.from, "utf8"), contact);
  let out = "dist";
  return {
    name: "opeska-legal-pages",
    configResolved(c) {
      out = resolve(c.root, c.build.outDir);
    },
    configureServer(s) {
      for (const p of PAGES) {
        s.middlewares.use(`/${p.file}`, (_req, res) => {
          res.setHeader("content-type", "text/html; charset=utf-8");
          res.end(page(p));
        });
      }
    },
    // after Vite has copied public/ into dist/
    closeBundle() {
      for (const p of PAGES) writeFileSync(resolve(out, p.file), page(p));
      const del = resolve(out, "delete-account.html");
      writeFileSync(del, fillContact(readFileSync(del, "utf8"), contact));
      if (!contact.email || !contact.developer) {
        console.warn("\n! The privacy and terms pages have no name and email yet: set VITE_SUPPORT_EMAIL and VITE_DEVELOPER_NAME in .env before publishing.\n");
      }
    },
  };
}
