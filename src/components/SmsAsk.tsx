import { useEffect, useState } from "react";
import { askPhoneSms, canPhoneSms } from "../lib/phoneSms";
import { updateSettings, useStore } from "../lib/store";
import { toast } from "../lib/voiceController";
import { Dialog } from "./ui";

/** Turn SMS bills on: Android asks the shopkeeper. True when allowed. */
export async function allowPhoneSms(): Promise<boolean> {
  const ok = await askPhoneSms();
  updateSettings({ phoneSms: ok });
  toast(ok ? { kind: "ok", text: "Bills will be sent by SMS by themselves" } : { kind: "warn", text: "SMS not allowed. You can turn it on in Settings, Sending bills" });
  return ok;
}

/** Once, after the shop is set up: may Opeska send the bills by SMS by itself? */
export default function SmsAsk() {
  const allowed = useStore((s) => s.settings.phoneSms);
  const asked = allowed !== undefined;
  const [can, setCan] = useState(false);
  useEffect(
    () =>
      void canPhoneSms().then((ok) => {
        setCan(ok);
        if (!ok && allowed) updateSettings({ phoneSms: false }); // turned on in a build that could
      }),
    [],
  );
  if (asked || !can) return null;
  return (
    <Dialog title="Send bills by SMS?" ok="Allow" cancel="Not now" onOk={() => void allowPhoneSms()} onClose={() => updateSettings({ phoneSms: false })}>
      When you save a bill, Opeska sends it to the customer's number by itself, from this phone's SIM. The SMS app doesn't open. Your SIM's SMS charges apply.
    </Dialog>
  );
}
