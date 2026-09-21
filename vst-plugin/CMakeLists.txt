# Alloy Controller — VST3 / Standalone build.
#
# This builds a *control surface*, not an instrument: it renders no audio and
# contains no SynthEngine. Design, constraints and open questions are in
# references/AlloyFlux-VST-Controller.md — read that before changing anything
# structural here.
#
# Build through the root Makefile (`make vst`), which checks the toolchain and
# enforces the `make web` dependency below.

cmake_minimum_required(VERSION 3.22)

project(AlloyController VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# ─────────────────────────────────────────────────────────────────────────────
# JUCE
#
# Fetched rather than vendored. JUCE is ~100 MB against daisysp's few hundred
# kilobytes, and unlike daisysp it carries no local patches — there is nothing
# to record and nothing to re-apply, so a pinned tag is the whole story. This
# also means a fresh clone needs no submodule dance and CI needs no extra step.
#
# ⚠️ Pinned deliberately. JUCE's WebBrowserComponent relay API is new enough
# that a floating tag would move under us.
# ─────────────────────────────────────────────────────────────────────────────
include(FetchContent)

FetchContent_Declare(JUCE
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG        8.0.6
    GIT_SHALLOW    TRUE
    GIT_PROGRESS   TRUE)

FetchContent_MakeAvailable(JUCE)

# ─────────────────────────────────────────────────────────────────────────────
# WebView2 (Windows only)
#
# JUCE does not ship or fetch the WebView2 SDK. Its `FindWebView2.cmake` looks
# for a NuGet package directory — by default under the developer's
# %LOCALAPPDATA%\PackageManagement, which would make the build depend on a
# machine-local NuGet install that CI does not have and that nothing records.
#
# So we fetch the package ourselves and point JUCE at it. The `.nupkg` is an
# ordinary zip; `build/native/include/WebView2.h` and
# `build/native/x64/WebView2LoaderStatic.lib` are what JUCE wants out of it.
#
# ⚠️ SOURCE_DIR is named exactly `Microsoft.Web.WebView2` on purpose:
# FindWebView2 globs for `*Microsoft.Web.WebView2*` inside the location below,
# and FetchContent's default directory name would not match it.
#
# ⚠️ JUCE_WEBVIEW2_PACKAGE_LOCATION must be set BEFORE juce_add_plugin(), which
# is where `find_package(WebView2 REQUIRED)` runs.
#
# Version pinned to the one JUCE's own diagnostics name, so the headers and
# JUCE's use of them are known to agree.
# ─────────────────────────────────────────────────────────────────────────────
if(WIN32)
    FetchContent_Declare(webview2
        URL https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.1901.177
        DOWNLOAD_EXTRACT_TIMESTAMP TRUE
        SOURCE_DIR "${CMAKE_BINARY_DIR}/webview2/Microsoft.Web.WebView2")

    FetchContent_MakeAvailable(webview2)

    set(JUCE_WEBVIEW2_PACKAGE_LOCATION "${CMAKE_BINARY_DIR}/webview2")
endif()

# ─────────────────────────────────────────────────────────────────────────────
# The embedded GUI
#
# `make vst` never builds the web app — it embeds the exact dist/ that
# `make web` produced, so one bundle serves the browser, the phone apps and the
# plugin and cannot drift between them.
#
# ⚠️ The glob runs at *configure* time. Adding a file to dist/ (rather than
# changing one) needs a re-configure, which `make vst` does not do for you.
# Vite emits hashed filenames, so in practice every rebuild changes names and
# the Makefile re-configures; this note is for when that stops being true.
# ─────────────────────────────────────────────────────────────────────────────
set(WEB_DIST "${CMAKE_CURRENT_SOURCE_DIR}/../web-configurator/dist")

file(GLOB_RECURSE WEB_ASSETS "${WEB_DIST}/*")

if(NOT WEB_ASSETS)
    message(FATAL_ERROR
        "web-configurator/dist is empty or missing.\n"
        "The plugin embeds the web build rather than producing its own:\n"
        "    make web\n"
        "then re-run `make vst`.")
endif()

juce_add_binary_data(AlloyControllerWeb SOURCES ${WEB_ASSETS})

# Binary data is linked into a shared library on Linux; without this the link
# fails on relocations.
set_target_properties(AlloyControllerWeb PROPERTIES POSITION_INDEPENDENT_CODE TRUE)

# ─────────────────────────────────────────────────────────────────────────────
# The plugin
#
# Registered as an **instrument** with a silent stereo output. It costs an idle
# bus and buys the three things that matter: it lands on a MIDI track in every
# host, it can receive host note events to forward to the module, and it is
# automatable. An effect-category build would sit on an audio track, where MIDI
# cannot reach it.
#
# NEEDS_MIDI_OUTPUT is deliberately FALSE. The plugin opens the module's MIDI
# port itself and the DAW is not in the MIDI path — VST3 will not carry our
# SysEx, which is the constraint the whole design is built around.
# ─────────────────────────────────────────────────────────────────────────────
set_directory_properties(PROPERTIES JUCE_COMPANY_COPYRIGHT "Copyright © 2026 Voltage Foundry Modular")
juce_add_plugin(AlloyController
    COMPANY_NAME            "Voltage Foundry Modular"
    COMPANY_WEBSITE         "https://vfmod.com"
    COMPANY_COPYRIGHT       "Copyright © 2026 Voltage Foundry Modular"
    PLUGIN_MANUFACTURER_CODE Vfmd
    PLUGIN_CODE             Alcn
    FORMATS                 VST3 Standalone
    PRODUCT_NAME            "Alloy Controller"
    # The app icon, mainly visible on the standalone build's window and .exe.
    # Taken from the Controller's own PWA icons rather than a separate file, so
    # the desktop app, the installed PWA and the phone apps carry one identity
    # generated from one source (`make web-icons`) and cannot drift apart.
    # `public/` and not `dist/`: these are the committed originals.
    ICON_BIG                "${CMAKE_CURRENT_SOURCE_DIR}/../web-configurator/public/pwa-512x512.png"
    ICON_SMALL              "${CMAKE_CURRENT_SOURCE_DIR}/../web-configurator/public/pwa-64x64.png"
    IS_SYNTH                TRUE
    NEEDS_MIDI_INPUT        TRUE
    NEEDS_MIDI_OUTPUT       FALSE
    IS_MIDI_EFFECT          FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    NEEDS_WEB_BROWSER       TRUE
    # Links WebView2 statically, so nothing has to ship or locate a loader DLL
    # beside the plugin. On Windows this is what triggers
    # find_package(WebView2), against the package fetched above.
    NEEDS_WEBVIEW2          TRUE
    COPY_PLUGIN_AFTER_BUILD FALSE)

target_sources(AlloyController PRIVATE
    src/PluginProcessor.cpp
    src/PluginEditor.cpp)

target_compile_definitions(AlloyController PUBLIC
    JUCE_WEB_BROWSER=1
    # ⚠️ Not JUCE_USE_WIN_WEBVIEW2. That flag selects the *DLL* backend, which
    # then wants a WebView2Loader.dll located at runtime. The static-linking
    # flag is the one that pairs with NEEDS_WEBVIEW2 above, and juce_gui_extra
    # derives JUCE_USE_WIN_WEBVIEW2 from it:
    #
    #     #ifndef JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING
    #      #define JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING 0
    #     #else
    #      #define JUCE_USE_WIN_WEBVIEW2 1
    #     #endif
    #
    # Setting the derived flag alone compiles the WebView2 code path without
    # ever linking the library — which is the missing-WebView2.h failure.
    JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0)

target_link_libraries(AlloyController PRIVATE
    AlloyControllerWeb
    juce::juce_audio_utils
    juce::juce_gui_extra
    PUBLIC
    juce::juce_recommended_config_flags
    juce::juce_recommended_lto_flags
    juce::juce_recommended_warning_flags)
