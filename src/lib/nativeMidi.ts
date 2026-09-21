/**
 * The plugin's MIDI transport — a third wire alongside Web MIDI and BLE.
 *
 * ⚠️ **Web MIDI does not work inside the plugin, and cannot be made to.** The
 * page is served from a custom resource-provider scheme inside an embedded
 * WebView with no permission UI to grant `navigator.requestMIDIAccess()`, so
 * the browser transport is not merely inconvenient there — it is unavailable.
 * That is why this exists rather than the plugin reusing the Web MIDI path.
 *
 * It is also the only arrangement that can carry our protocol at all. VST3
 * deliberately does not pass raw MIDI out, and SysEx framing does not survive
 * the wrapper's output event list in any host — so the plugin opens the
 * module's port itself and the DAW is not in the MIDI path. See
 * references/AlloyFlux-VST-Controller.md.
 *
 * ── The shape of the seam ────────────────────────────────────────────────────
 *
 * Exactly the shape `midi.ts` already has for BLE: bytes out through one
 * function, bytes in through one callback, and nothing above it knows which
 * wire it is on. The protocol layer — the discovery probe, the patch sync, the
 * traffic monitor — is untouched and cannot tell the difference.
 */

import { callNative, isHostShell, onNativeEvent } from "./juceBridge";

export interface NativePort {
  id: string;
  name: string;
}

export interface NativePortState {
  outputs: NativePort[];
  inputs: NativePort[];
  openOutput: string;
  /** How many input ports the native side currently has open. */
  openInputs: number;
  error: string;
}

const EMPTY: NativePortState = {
  outputs: [],
  inputs: [],
  openOutput: "",
  openInputs: 0,
  error: "",
};

/** True when the native transport is available — i.e. we are in the plugin. */
export function isAvailable(): boolean {
  return isHostShell();
}

/** The machine's MIDI ports, as the native side sees them right now. */
export async function ports(): Promise<NativePortState> {
  if (!isAvailable()) return EMPTY;
  const r = (await callNative("alloyPorts")) as Partial<NativePortState> | null;
  return { ...EMPTY, ...(r ?? {}) };
}

/**
 * Open the output port, and re-open every input.
 *
 * ⚠️ Only the *output* is named. Inbound is not a choice: the native side
 * listens on every port it can open, which is what Web MIDI does in a browser
 * and what the rest of the Controller assumes — the module is identified by
 * what answers, not by the port it answered on. It also happens to be the only
 * arrangement that survives a two-cable loopMIDI setup, where the port the
 * module answers on is a different port from the one we send to.
 *
 * ⚠️ `ok` reports the output alone. An input that would not open is common and
 * survivable — something else on the machine holds it — and does not stop the
 * module being driven. Callers should surface `error`: on Windows a port
 * belongs to one application at a time, and that is invisible from the page and
 * unguessable by the user.
 *
 * Calling this again is the retry: every input is re-enumerated and re-opened,
 * so a port released since last time is picked up.
 */
export async function open(
  outputId: string,
): Promise<{ ok: boolean; inputs: number; error: string }> {
  if (!isAvailable())
    return { ok: false, inputs: 0, error: "not running in the plugin" };

  const r = (await callNative("alloyOpen", outputId)) as {
    ok?: boolean;
    inputs?: number;
    error?: string;
  } | null;

  return {
    ok: r?.ok === true,
    inputs: r?.inputs ?? 0,
    error: r?.error ?? "",
  };
}

/**
 * Put one complete MIDI message on the wire.
 *
 * ⚠️ Sent as a plain array of numbers, not a Uint8Array: the value crosses the
 * bridge as JSON, and a typed array serialises to an object with numeric keys
 * rather than to a list. A `Uint8Array` handed straight to this would arrive on
 * the native side as an empty array and vanish without an error.
 */
export function send(bytes: number[] | Uint8Array): void {
  if (!isAvailable()) return;
  void callNative("alloySend", Array.from(bytes));
}

/**
 * Tell the host a drag started or ended on a control.
 *
 * ⚠️ This is what makes "click Automate, then click a control" work in a DAW.
 * A host latches its automation affordance onto the parameter that reports a
 * *gesture*, not onto one whose value merely changed — so a plugin with a
 * complete parameter list still looks unautomatable without it.
 *
 * `param` is the namespaced id the native table uses (`flux.cutoff`), which is
 * the module key plus the params.json name. The page knows both.
 */
export function gesture(param: string, begin: boolean): void {
  if (!isAvailable()) return;
  void callNative("alloyGesture", param, begin);
}

/** Tell the native side which module and channel this instance drives. */
export function bind(module: string, channel: number): void {
  if (!isAvailable()) return;
  void callNative("alloyBind", module, channel);
}

/**
 * Subscribe to inbound MIDI.
 *
 * Carries two things the page must not distinguish: bytes the module actually
 * sent, and the CC the native side synthesises when a host automation lane
 * moves a parameter. Treating them alike is what lets the existing `onCC`
 * listeners move the panel under automation with no new UI code.
 */
export function onMidiIn(fn: (bytes: Uint8Array) => void): () => void {
  return onNativeEvent("alloyMidiIn", (payload) => {
    // ⚠️ A batch, not a message. The native side's parameter scan runs at
    // 128 Hz and a multi-lane automation pass changes many parameters per
    // tick; one event per message would put thousands of JSON round trips a
    // second through the WebView IPC boundary and starve this page's own main
    // thread, so the panel would stop repainting exactly when it has the most
    // to show. The callback is still per-message — nothing above here has to
    // know the delivery is batched.
    const messages = (payload as { messages?: number[][] } | null)?.messages;
    if (!Array.isArray(messages)) return;

    for (const bytes of messages)
      if (Array.isArray(bytes) && bytes.length > 0) fn(new Uint8Array(bytes));
  });
}

export const nativeMidi = {
  isAvailable,
  ports,
  open,
  send,
  gesture,
  bind,
  onMidiIn,
};
