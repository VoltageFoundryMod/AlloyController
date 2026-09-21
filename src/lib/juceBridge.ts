/**
 * The JUCE WebView bridge, implemented against the injected object directly.
 *
 * ── Why this file exists rather than an import ───────────────────────────────
 *
 * JUCE's own `juce-framework-frontend` module provides `getNativeFunction`, and
 * using it would mean adding an npm dependency that only one of the three
 * shells can ever load — the browser build would pull in a module that throws
 * on import, because it dereferences `window.__JUCE__` at module scope.
 *
 * The part we need is about thirty lines and is a stable wire protocol rather
 * than an API: a call is an `__juce__invoke` event carrying a name, an argument
 * array and a promise id, and the reply is a `__juce__complete` event carrying
 * that id back. Reimplementing it here keeps the web build free of a plugin-only
 * dependency and keeps the "no component knows which shell it is in" rule
 * intact, because everything above this file sees promises and nothing else.
 *
 * ⚠️ **What `window.__JUCE__` actually carries.** Only `postMessage`,
 * `initialisationData` and `backend`. It does *not* carry `getNativeFunction` —
 * that lives in the frontend module and is built on top of `backend`. Code that
 * probes `window.__JUCE__.getNativeFunction` to decide whether it is running
 * inside the plugin therefore always decides "no", which is a silent failure:
 * the page runs, the native side is simply never called. This file exists partly
 * so that mistake has one place to not be made.
 */

/** The shape JUCE injects. Typed loosely — it is somebody else's object. */
interface JuceBackend {
  addEventListener(id: string, fn: (payload: unknown) => void): unknown;
  removeEventListener(handle: unknown): void;
  emitEvent(id: string, payload: unknown): void;
}

interface JuceGlobal {
  backend?: JuceBackend;
  initialisationData?: { __juce__functions?: string[] };
}

function juce(): JuceGlobal | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { __JUCE__?: JuceGlobal }).__JUCE__ ?? null;
}

/** True when running inside the VST3 plugin or the standalone app. */
export function isHostShell(): boolean {
  return typeof juce()?.backend?.emitEvent === "function";
}

/** Native function names the backend actually registered, for feature tests. */
export function nativeFunctions(): string[] {
  return juce()?.initialisationData?.__juce__functions ?? [];
}

// ── Call plumbing ────────────────────────────────────────────────────────────

let nextPromiseId = 0;
const pending = new Map<number, (result: unknown) => void>();
let completeWired = false;

function wireComplete(backend: JuceBackend) {
  if (completeWired) return;
  completeWired = true;

  backend.addEventListener("__juce__complete", (payload) => {
    const { promiseId, result } = (payload ?? {}) as {
      promiseId?: number;
      result?: unknown;
    };
    if (promiseId === undefined) return;

    const resolve = pending.get(promiseId);
    if (resolve) {
      pending.delete(promiseId);
      resolve(result);
    }
  });
}

/**
 * Call a function the native side registered with `withNativeFunction`.
 *
 * Resolves with whatever the backend passed to its completion handler. Outside
 * a host shell it resolves to `undefined` rather than throwing: every caller
 * has to read correctly when nobody is listening, because in the build most
 * people use, nobody is.
 *
 * ⚠️ The promise never rejects and never times out. A name the backend did not
 * register simply never completes — which is why `nativeFunctions()` exists and
 * why callers that care should check it rather than awaiting forever.
 */
export function callNative(name: string, ...args: unknown[]): Promise<unknown> {
  const backend = juce()?.backend;
  if (!backend) return Promise.resolve(undefined);

  wireComplete(backend);

  const promiseId = nextPromiseId++;
  const result = new Promise<unknown>((resolve) => {
    pending.set(promiseId, resolve);
  });

  backend.emitEvent("__juce__invoke", {
    name,
    params: args,
    resultId: promiseId,
  });

  return result;
}

/**
 * Subscribe to an event the native side emits with `emitEvent`.
 *
 * Returns an unsubscribe function; outside a host shell it is a no-op, so a
 * component can register unconditionally and tear down unconditionally.
 */
export function onNativeEvent(
  id: string,
  fn: (payload: unknown) => void,
): () => void {
  const backend = juce()?.backend;
  if (!backend) return () => {};

  const handle = backend.addEventListener(id, fn);
  return () => backend.removeEventListener(handle);
}
