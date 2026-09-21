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

    juce::WebBrowserComponent webView;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AlloyControllerEditor)
};
