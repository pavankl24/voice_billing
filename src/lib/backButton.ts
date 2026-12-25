// Android's Back button: closes the menu or the top sheet, then goes back to the Bill
// screen, and only then leaves the app. Escape does the same for sheets on a computer.
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef } from "react";

const open: object[] = [];

/** A sheet that is open: Back or Escape closes the newest one only. */
export function useBackCloses(onClose: () => void): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const me = {};
    open.push(me);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open.at(-1) === me) close.current();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      open.splice(open.indexOf(me), 1);
    };
  }, []);
}

/** Close the menu or top sheet, the way Escape does. False when nothing was open. */
export function closeTop(): boolean {
  if (!open.length && !document.querySelector("[role=menu]")) return false;
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return true;
}

/** `back` says whether it went back a step; when it didn't, the app goes to the background (it isn't closed). */
export function useBackButton(back: () => boolean): void {
  const step = useRef(back);
  useEffect(() => {
    step.current = back;
  });
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = App.addListener("backButton", () => {
      if (!step.current()) void App.minimizeApp();
    });
    return () => void sub.then((s) => s.remove());
  }, []);
}
