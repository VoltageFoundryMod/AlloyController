#pragma once

#include <juce_gui_extra/juce_gui_extra.h>

#include "PluginProcessor.h"

/**
 * The plugin window — a WebView showing the Alloy Controller.
 *
 * There is no JUCE UI here and there should never be one. The panel, the knobs
 * and the layout are the Svelte app in `web-configurator/`, embedded as the
 * binary `dist/` that `make web` produced, so a change to a control lands in
 * the browser, the phone apps and the plugin at once.
 *
 * ⚠️ The rule that keeps that true: **no component may know which shell it is
 * in.** Nothing here injects behaviour into the page beyond the transport
 * bridge — no per-shell props, no feature flags decided on this side. The
 * features that differ (the serial drawer, the port picker, the native MIDI
 * transport) are decided by what the transport reports it supports.
 *
 * ── The bridge ───────────────────────────────────────────────────────────────
 *
 * Five native functions and two events, and between them they are the whole
 * reason the plugin can be automated:
 *
 *   page → native   alloyPorts()         enumerate the machine's MIDI ports
 *                   alloyOpen(out, in)   open them; the plugin owns them, not
 *                                        the DAW — VST3 will not carry SysEx
 *                   alloySend(bytes)     put a message on the wire, snooped on
 *                                        the way past for parameter changes
 *                   alloyGesture(id, b)  a drag started or ended
 *                   alloyBind(mod, ch)   which module, which channel
 *
 *   native → page   alloyMidiIn          a *batch* of messages: bytes from the
 *                                        module, and the CC the native side
 *                                        synthesises when an automation lane
 *                                        moves — which is what makes the panel
 *                                        follow automation with no UI code at
 *                                        all. Batched because each event is a
 *                                        JSON round trip and the scan runs at
 *                                        128 Hz; see onMidiToEditor.
 *
 * ⚠️ `alloyGesture` is the one that is easy to leave out and impossible to work
 * around. A host latches its "automate this" affordance onto the parameter that
 * reports a *gesture*, not onto one whose value merely changed — so without it,
 * clicking a knob in this window does nothing in Reason's automation flow no
 * matter how complete the parameter list is.
 */
class AlloyControllerEditor final : public juce::AudioProcessorEditor
{
  public:
    explicit AlloyControllerEditor(AlloyControllerProcessor&);
    ~AlloyControllerEditor() override;

    void resized() override;

  private:
    /**
     * Serve one file out of the embedded bundle.
     *
     * ⚠️ `juce_add_binary_data` flattens paths to basenames, so `assets/x.js`
     * is looked up as `x.js`. Vite's output is content-hashed and flat within
     * `assets/`, so collisions cannot currently happen — but two files with the
     * same basename in different directories would silently resolve to one.
     */
    std::optional<juce::WebBrowserComponent::Resource>
    getResource(const juce::String& url);

    /**
     * Grow the window by `px` beyond its natural height, at the page's request.
     *
     * The bottom drawers (keyboard, MIDI monitor, serial console) extend the
     * interface downward rather than shrinking the control surface to make
     * room. In a browser that means the page scrolls, because a tab may not
     * resize its own window; here there *is* a window, so it grows instead and
     * nothing has to give.
     *
     * The page owns the number — it is the only side that knows how tall a
     * drawer is — and this side owns the base height, so neither has to model
     * the other.
     */
    void setExtraHeight(int px);

    /** The machine's MIDI ports, as the page's picker wants them. */
    juce::var portList() const;

    /** Push a batch of messages at the page as one `alloyMidiIn` event. */
    void toPage(const std::vector<AlloyControllerProcessor::RawMessage>&);

    /** Window height with every drawer shut. The base the above adds to. */
    int baseHeight  = 800;
    int extraHeight = 0;

    AlloyControllerProcessor& processor;
    juce::WebBrowserComponent webView;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AlloyControllerEditor)
};
