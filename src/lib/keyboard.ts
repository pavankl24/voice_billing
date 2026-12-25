// The phone's keyboard takes half the screen. While it is open, <html> has class "kb-open" and
// the tab bar and the mic row step aside (styles.css), so what is typed and the total stay in view
// and nothing lies on top of anything else.

const TYPING = "input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable=true]";

/** Is the keyboard open? Someone is typing, and the page is clearly shorter than it has been at this width. */
export function keyboardOpen(typing: boolean, height: number, fullHeight: number): boolean {
  return typing && height < fullHeight * 0.78;
}

export function watchKeyboard() {
  const full = new Map<number, number>(); // tallest page seen, per width (turning the phone changes both)
  const check = () => {
    const h = window.visualViewport ? Math.min(window.visualViewport.height, innerHeight) : innerHeight;
    const tallest = Math.max(full.get(innerWidth) ?? 0, h);
    full.set(innerWidth, tallest);
    const open = keyboardOpen(Boolean(document.activeElement?.matches(TYPING)), h, tallest);
    document.documentElement.classList.toggle("kb-open", open);
  };
  check();
  window.addEventListener("resize", check);
  window.visualViewport?.addEventListener("resize", check);
  document.addEventListener("focusin", check);
  document.addEventListener("focusout", () => setTimeout(check, 50));
}
