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

/**
 * The function bag JUCE's WebBrowserComponent injects.
 *
 * Present only inside the plugin and the standalone app, and only once JUCE's
 * own script has run. Typed loosely because it is somebody else's object and
 * this file touches exactly one corner of it.
 */
interface JuceBridge {
  getNativeFunction?(name: string): (...args: unknown[]) => Promise<unknown>;
}

function bridge(): JuceBridge | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { __JUCE__?: JuceBridge }).__JUCE__ ??
    null) as JuceBridge | null;
}

/** True when running inside the VST3 plugin or the standalone app. */
export function isHostShell(): boolean {
  return typeof bridge()?.getNativeFunction === "function";
}

/**
 * Resolved once. `getNativeFunction` throws for a name the native side did not
 * register, which is the case for any host shell older than the function being
 * asked for — so a miss has to be permanent and silent rather than an
 * exception on every call.
 */
let resolveExtraHeight: ((...a: unknown[]) => Promise<unknown>) | null = null;
let resolved = false;

function extraHeightFn() {
  if (resolved) return resolveExtraHeight;
  resolved = true;
  try {
    resolveExtraHeight =
      bridge()?.getNativeFunction?.("setExtraHeight") ?? null;
  } catch {
    // Not registered by this shell. Browser behaviour is the fallback, and it
    // is a correct behaviour rather than a degraded one.
    resolveExtraHeight = null;
  }
  return resolveExtraHeight;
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
  if (want === lastRequested) return resolveExtraHeight !== null;

  const fn = extraHeightFn();
  if (!fn) return false;

  lastRequested = want;
  try {
    void fn(want);
  } catch {
    // The window refused or the shell went away mid-call. Nothing to recover:
    // the page is still correct, it is merely taller than the window.
  }
  return true;
}

export const hostShell = { isHostShell, requestExtraHeight };
