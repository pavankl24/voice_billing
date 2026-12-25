// Phones let people make all text bigger (Settings → Display → Font size). Android's web view
// then draws every font larger, but sizes written in px or em stay as they were. Screens that
// have little room need to know: <html> gets class "big-text", and --text-scale says how much.

/** 1 = normal text, 1.3 = the phone shows text 30% bigger */
export function textScale(): number {
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;visibility:hidden;display:block;font-size:100px;line-height:1;white-space:nowrap";
  probe.textContent = "0";
  document.body.append(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h > 0 ? Math.round(h) / 100 : 1;
}

export function watchTextSize() {
  const set = () => {
    const k = textScale();
    const root = document.documentElement;
    root.classList.toggle("big-text", k >= 1.12);
    root.style.setProperty("--text-scale", String(k));
  };
  set();
  window.addEventListener("resize", set);
  document.addEventListener("visibilitychange", () => !document.hidden && set()); // back from the phone's settings
}
