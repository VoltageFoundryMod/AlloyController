/**
 * The native shell seam — things only a host window can do.
 *
 * Small on purpose, and nothing like the transport seam in `bleLink.ts`: that
 * one has two real implementations of one interface because both platforms can
 * do the job. This one is asymmetric. A plugin or standalone window can resize
 * itself; a browser tab cannot and never will — `window.resizeTo` is refused
 * outside popups, and that is not a gap to be filled but a rule of the
 * platform.
 *
 * So the shape here is "ask, and find out whether anyone was listening",
 * not "call the right implementation". Every caller must read correctly when
 * the answer is nobody, because in the build most people use, it is.
 *
 * ⚠ **This is not the MIDI bridge.** The plugin's transport — the one that
 * takes MIDI off Web MIDI and onto a native port owned by the plugin — is a
 * separate and much larger piece of work (see
 * references/AlloyFlux-VST-Controller.md). This file deliberately does not
 * anticipate it: it is one function that predates the bridge and would be
 * wrong to grow into it.
 */

import { callNative, isHostShell, nativeFunctions } from "./juceBridge";

export { isHostShell };

/**
 * Whether this shell registered the resize function.
 *
 * ⚠️ Resolved by *asking the backend what it registered*, not by calling and
 * seeing what happens. An earlier version of this file probed
 * `window.__JUCE__.getNativeFunction` — which JUCE does not put there; it lives
 * in the frontend module and is built on top of `window.__JUCE__.backend`. The
 * probe therefore answered "not a host shell" in the plugin as well as in the
 * browser, and the drawer resize silently never happened anywhere. See
 * juceBridge.ts.
 */
let hasResize: boolean | null = null;

function canResize(): boolean {
  if (hasResize === null)
    hasResize = isHostShell() && nativeFunctions().includes("setExtraHeight");
  return hasResize;
}

let lastRequested = -1;

/**
 * Ask the host window to stand `px` taller than its natural height.
 *
 * Called with the bottom dock's overflow — 0 with every drawer shut, the
 * drawer's height when one is open — so the window grows as a drawer opens and
 * shrinks back as it closes, and the control surface never gives up room to
 * make space for one.
 *
 * Returns false when there is no host to ask, which is the browser and the
 * phone apps. The caller does nothing differently: the shell scrolls there,
 * which is the documented fallback and needs no code.
 *
 * Idempotent. The caller is an effect that re-runs on any dock change, and
 * handing the same number to the native side repeatedly would bounce the
 * window against its own resize notifications.
 */
export function requestExtraHeight(px: number): boolean {
  const want = Math.max(0, Math.round(px));
  if (want === lastRequested) return canResize();

  if (!canResize()) return false;

  lastRequested = want;
  // Fire and forget: the page does not branch on the answer, it only needs the
  // call to have arrived.
  void callNative("setExtraHeight", want);
  return true;
}

export const hostShell = { isHostShell, requestExtraHeight };
