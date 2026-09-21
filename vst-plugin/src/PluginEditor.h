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
 * bridge — no per-shell props, no feature flags decided on this side. The two
 * features that differ (the serial drawer, the port picker) are decided by what
 * the transport reports it supports.
 */
class AlloyControllerEditor final : public juce::AudioProcessorEditor
{
  public:
    explicit AlloyControllerEditor(AlloyControllerProcessor&);
    ~AlloyControllerEditor() override = default;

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

    /** Window height with every drawer shut. The base the above adds to. */
    int baseHeight  = 800;
    int extraHeight = 0;

    juce::WebBrowserComponent webView;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AlloyControllerEditor)
};
