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

# Release number, from `make vst ALLOY_VERSION=v1.2.3` or the Release workflow's
# tag. JUCE takes the plugin version from PROJECT_VERSION, so this reaches the
# VST3 moduleinfo, the Windows version resource and JucePlugin_VersionString.
# Parsed the same way as the firmware's (see the root Makefile): leading "v"
# optional, pre-release suffix dropped. Empty is a dev build, 0.0.0.
set(ALLOY_VERSION "" CACHE STRING "Release version, e.g. v1.2.3; empty = dev build")
if(ALLOY_VERSION)
    if(NOT ALLOY_VERSION MATCHES "^v?([0-9]+)\\.([0-9]+)\\.([0-9]+)(-.*)?$")
        message(FATAL_ERROR "ALLOY_VERSION=${ALLOY_VERSION} is not of the form v<major>.<minor>.<patch>")
    endif()
    set(ALLOY_PROJECT_VERSION "${CMAKE_MATCH_1}.${CMAKE_MATCH_2}.${CMAKE_MATCH_3}")
else()
    set(ALLOY_PROJECT_VERSION "0.0.0")
endif()

project(AlloyController VERSION ${ALLOY_PROJECT_VERSION} LANGUAGES C CXX)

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
# ⚠️ And it lives under _deps/, beside FetchContent's own bookkeeping. The
# Release workflow caches `build/_deps`; with the package anywhere else, a
# cache hit restored the "already downloaded" stamps without the files they
# vouch for, FetchContent skipped the download, and the build failed on a
# missing WebView2.h — on every run after the first.
#
# Version pinned to the one JUCE's own diagnostics name, so the headers and
# JUCE's use of them are known to agree.
# ─────────────────────────────────────────────────────────────────────────────
if(WIN32)
    set(ALLOY_WEBVIEW2_DIR "${CMAKE_BINARY_DIR}/_deps/webview2-pkg")

    FetchContent_Declare(webview2
        URL https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.1901.177
        DOWNLOAD_EXTRACT_TIMESTAMP TRUE
        SOURCE_DIR "${ALLOY_WEBVIEW2_DIR}/Microsoft.Web.WebView2")

    FetchContent_MakeAvailable(webview2)

    set(JUCE_WEBVIEW2_PACKAGE_LOCATION "${ALLOY_WEBVIEW2_DIR}")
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
# Registered as an **effect** (kFx) with a stereo in/out pass-through, so it
# drops onto an ordinary audio track as an insert. This reverses an earlier
# decision to register as kInstrument; the reasoning is recorded in the design
# doc's "Plugin category" section, and the short version is that the instrument
# slot bought a host note path we never implemented and cost the placement
# users actually wanted.
#
# ⚠️ The processor passes its input through untouched. An instrument that
# clears its buffer is correct; an insert that clears its buffer mutes the
# track. See the note on processBlock().
#
# NEEDS_MIDI_INPUT stays TRUE. Hosts differ on whether they will route MIDI to
# an insert, and the ones that will should be able to feed the module notes.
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
    # ⚠️ Set explicitly. Left to JUCE this is derived from COMPANY_NAME and
    # comes out as "com.Voltage Foundry Modular.AlloyController" — spaces and
    # all, which is not a valid bundle identifier and which macOS code signing
    # and notarisation reject. Cheap to fix now and expensive once released,
    # because the identifier is how the OS tells one build from another.
    BUNDLE_ID               "com.vfmod.alloycontroller"
    FORMATS                 VST3 Standalone
    PRODUCT_NAME            "Alloy Controller"
    # The app icon, mainly visible on the standalone build's window and .exe.
    # Taken from the Controller's own PWA icons rather than a separate file, so
    # the desktop app, the installed PWA and the phone apps carry one identity
    # generated from one source (`make web-icons`) and cannot drift apart.
    # `public/` and not `dist/`: these are the committed originals.
    ICON_BIG                "${CMAKE_CURRENT_SOURCE_DIR}/../web-configurator/public/pwa-512x512.png"
    ICON_SMALL              "${CMAKE_CURRENT_SOURCE_DIR}/../web-configurator/public/pwa-64x64.png"
    IS_SYNTH                FALSE
    NEEDS_MIDI_INPUT        TRUE
    NEEDS_MIDI_OUTPUT       FALSE
    IS_MIDI_EFFECT          FALSE
    # What a host shows in its plugin browser. Without this JUCE derives a
    # category from IS_SYNTH alone, and "Fx" on its own leaves the plugin in
    # whatever bucket the host uses for the uncategorised.
    VST3_CATEGORIES         "Fx" "Tools"
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    NEEDS_WEB_BROWSER       TRUE
    # Links WebView2 statically, so nothing has to ship or locate a loader DLL
    # beside the plugin. On Windows this is what triggers
    # find_package(WebView2), against the package fetched above.
    NEEDS_WEBVIEW2          TRUE
    COPY_PLUGIN_AFTER_BUILD FALSE)

target_sources(AlloyController PRIVATE
    src/PluginProcessor.cpp
    src/PluginEditor.cpp
    src/ParamBridge.cpp
    src/MidiLink.cpp)

# ⚠️ MSVC reads narrow string literals in the *system* codepage unless told
# otherwise, and these sources are UTF-8. Without this, every non-ASCII
# character in a user-facing string is transcoded twice and reaches the UI as
# mojibake — an em dash in a MIDI error message arrived as "â€"". It is a
# compiler default, not a source problem, so the fix belongs here rather than in
# a rule about which characters may appear in a literal.
if(MSVC)
    target_compile_options(AlloyController PRIVATE /utf-8)
endif()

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
    # The module's MIDI port is opened here rather than by the host, so the
    # plugin needs the device layer and not only the processor one.
    juce::juce_audio_devices
    juce::juce_audio_utils
    juce::juce_gui_extra
    PUBLIC
    juce::juce_recommended_config_flags
    juce::juce_recommended_lto_flags
    juce::juce_recommended_warning_flags)

# ─────────────────────────────────────────────────────────────────────────────
# Parameter check (M48)
#
# A console build of the parameter layer alone — no plugin instance, no MIDI
# port, no window — so it runs in CI on any platform the plugin configures on.
# See test/params_check.cpp for what it defends and why.
#
# Not part of ALL: `make vst` should not pay for it, and `make vst-params-check`
# is where it belongs.
# ─────────────────────────────────────────────────────────────────────────────
juce_add_console_app(AlloyParamsCheck PRODUCT_NAME "AlloyParamsCheck")

target_sources(AlloyParamsCheck PRIVATE
    test/params_check.cpp
    src/ParamBridge.cpp)

if(MSVC)
    target_compile_options(AlloyParamsCheck PRIVATE /utf-8)
endif()

target_compile_definitions(AlloyParamsCheck PUBLIC
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_STANDALONE_APPLICATION=1)

target_link_libraries(AlloyParamsCheck PRIVATE
    juce::juce_audio_processors
    PUBLIC
    juce::juce_recommended_config_flags
    juce::juce_recommended_warning_flags)

set_target_properties(AlloyParamsCheck PROPERTIES EXCLUDE_FROM_ALL TRUE)
