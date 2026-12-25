import { useState } from "react";
import { setThemeMode, useThemeMode, type ThemeMode } from "../lib/theme";
import { toast } from "../lib/voiceController";
import { Dialog } from "./ui";

export const THEME_NAMES: Record<ThemeMode, string> = { auto: "Same as phone", light: "Light", dark: "Dark" };

/** Choose the look, then OK. Nothing changes before that. */
export default function ThemeDialog({ onClose }: { onClose: () => void }) {
  const now = useThemeMode();
  const [pick, setPick] = useState(now);
  return (
    <Dialog
      title="Theme"
      onClose={onClose}
      onOk={() => {
        setThemeMode(pick);
        if (pick !== now) toast({ kind: "ok", text: `Theme changed to ${THEME_NAMES[pick]}` });
      }}
    >
      {(Object.keys(THEME_NAMES) as ThemeMode[]).map((m) => (
        <label key={m} className="radio-row">
          <input type="radio" name="theme" checked={pick === m} onChange={() => setPick(m)} />
          {THEME_NAMES[m]}
        </label>
      ))}
    </Dialog>
  );
}
