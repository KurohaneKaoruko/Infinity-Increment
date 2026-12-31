import { createSignal } from "solid-js";
import { LocalStorage } from "./platform";
import { isDesktop } from "./target";

const preferences = new LocalStorage();
const [focused, setFocused] = createSignal(false);
const [settings, setSettings] = createSignal(false);
const [fullscreen, setFullscreen] = createSignal(false);
const [reduced, setReduced] = createSignal(preferences.load("infinity.reduced") === "1");
const [large, setLarge] = createSignal(preferences.load("infinity.large") === "1");
export { focused, settings, setSettings, fullscreen, reduced, large };

function applyDisplay(): void {
  document.documentElement.classList.toggle("reduced-motion", reduced());
  document.documentElement.classList.toggle("large-text", large());
}

export function toggleReduced(): void {
  setReduced(!reduced());
  preferences.save("infinity.reduced", reduced() ? "1" : "0");
  applyDisplay();
}

export function toggleLarge(): void {
  setLarge(!large());
  preferences.save("infinity.large", large() ? "1" : "0");
  applyDisplay();
}

export function toggleFocus(): void {
  setFocused(!focused());
  document.documentElement.scrollTop = 0;
  document.querySelector<HTMLButtonElement>(".focus-toggle")?.focus({ preventScroll: true });
}

export const canFullscreen = () => isDesktop || !!document.fullscreenEnabled;

export async function toggleFullscreen(): Promise<void> {
  if (isDesktop) {
    const win = window.__TAURI__.window.getCurrentWindow();
    await win.setFullscreen(!await win.isFullscreen());
    setFullscreen(await win.isFullscreen());
  } else if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}

export function initDisplay(notify: (s: string) => void): void {
  applyDisplay();
  if (!isDesktop) document.addEventListener("fullscreenchange", () => setFullscreen(!!document.fullscreenElement));
  document.addEventListener("keydown", e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || document.querySelector(".modal")) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
    const key = e.key.toLowerCase();
    if ((key === "f" && canFullscreen()) || (isDesktop && key === "escape" && fullscreen())) {
      e.preventDefault();
      void toggleFullscreen().catch(() => notify("当前窗口无法切换全屏。"));
    } else if (key === "z" || (key === "escape" && focused() && !fullscreen())) {
      e.preventDefault();
      toggleFocus();
    }
  });
}
