import { useState } from "react";
import privacy from "../../docs/privacy-policy.md?raw";
import terms from "../../docs/terms.md?raw";
import { fillContact, markdownToHtml } from "../lib/markdown";
import { Sheet } from "./ui";

const PAGES = { terms: { title: "Terms of Use", text: terms }, privacy: { title: "Privacy Policy", text: privacy } };
export type LegalPage = keyof typeof PAGES;

const contact = { email: (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ?? "", developer: (import.meta.env.VITE_DEVELOPER_NAME as string | undefined) ?? "" };

/** The terms or the privacy policy, as a page of the app (our own text, also without internet). */
export default function PrivacySheet({ page, onClose }: { page: LegalPage; onClose: () => void }) {
  const [html] = useState(() => markdownToHtml(fillContact(PAGES[page].text.replace(/^# .*\n/, ""), contact)));
  return (
    <Sheet title={PAGES[page].title} className="full" onClose={onClose}>
      <article className="legal" dangerouslySetInnerHTML={{ __html: html }} />
    </Sheet>
  );
}
