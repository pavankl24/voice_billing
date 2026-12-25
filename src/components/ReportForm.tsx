import { useState } from "react";
import { Share } from "@capacitor/share";
import { reportText, SUPPORT_EMAIL } from "../lib/crashLog";

/** Report a problem: shows exactly what is sent; nothing goes until an app is chosen and send is pressed there. */
export default function ReportForm() {
  const [note, setNote] = useState("");
  const [done, setDone] = useState("");
  const text = reportText(note);

  const share = async () => {
    try {
      await Share.share({ title: "Opeska problem report", text });
    } catch (e) {
      if (/cancel|abort/i.test(String(e))) return;
      // a browser that can't share: copy it instead
      await navigator.clipboard.writeText(text).then(
        () => setDone("Copied. Paste it in a message."),
        () => setDone("Couldn't copy it. Take a screenshot instead."),
      );
    }
  };

  return (
    <div className="stack">
      <label className="lbl" htmlFor="report-note">What went wrong?</label>
      <textarea
        id="report-note"
        className="field"
        rows={4}
        placeholder="e.g. I said 2 kg rice and it added 2 packets"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <details className="small">
        <summary>See what is sent</summary>
        <pre className="report-text">{text}</pre>
      </details>
      <div className="small muted">No bills, customer names or recordings are added. Leave customers' names and numbers out of what you type.</div>
      {SUPPORT_EMAIL && (
        <a
          className={`btn primary block ${note.trim() ? "" : "off"}`}
          aria-disabled={!note.trim()}
          href={note.trim() ? `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Opeska problem report")}&body=${encodeURIComponent(text)}` : undefined}
        >
          Send by email
        </a>
      )}
      <button type="button" className={`btn block ${SUPPORT_EMAIL ? "" : "primary"}`} disabled={!note.trim()} onClick={() => void share()}>
        Share another way
      </button>
      {done && <div className="small" role="status">{done}</div>}
    </div>
  );
}
