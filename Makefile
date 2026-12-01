# Alloy Controller build wrapper.
#
# One Svelte build (dist/) serves every shell: the browser and installed PWA,
# the iOS and Android apps (Capacitor) and the VST3/Standalone plugin (JUCE).
#
#   make            production build into dist/
#   make help       list every target

.DEFAULT_GOAL := web
NPM   ?= npm
CMAKE ?= cmake

UNAME := $(shell uname -s 2>/dev/null)
ifneq ($(filter MINGW% MSYS% CYGWIN%,$(UNAME)),)
  WINDOWS := 1
  EXE     := .exe
endif

.PHONY: help
help:
	@echo "Alloy Controller"
	@echo ""
	@echo "  Modules"
	@echo "    sync              copy each module's params.json and MANUAL.md from"
	@echo "                      its repo (sibling checkouts if present, else GitHub)"
	@echo "    gen               regenerate the parameter tables from modules/"
	@echo "    vst-params-check  fail if vst-plugin/src/Parameters.generated.h is stale"
	@echo ""
	@echo "  Web"
	@echo "    web               production build into dist/  (default)"
	@echo "    web-dev           dev server on localhost"
	@echo "    web-host          dev server on the LAN, over HTTPS, for phones"
	@echo "    web-check         type-check"
	@echo "    web-icons         re-render every icon from the logo (needs sharp)"
	@echo "    web-clean         remove dist/ and node_modules/"
	@echo ""
	@echo "  Native apps"
	@echo "    app-sync          build, then copy dist/ into ios/ and android/"
	@echo "    app-ios           ... and open Xcode (macOS)"
	@echo "    app-android       ... and open Android Studio"
	@echo "    app-apk           build a debug APK"
	@echo "    app-install       ... and install it on a plugged-in phone"
	@echo ""
	@echo "  VST3 plugin"
	@echo "    vst               build the VST3 + Standalone (embeds dist/)"
	@echo "    vst-install       build and install into $(VST3_INSTALL_DIR)"
	@echo "    vst-test          build and run the parameter-layer check"
	@echo "    vst-clean         remove the CMake build"
	@echo ""
	@echo "  Variables"
	@echo "    ALLOY_VERSION=v1.2.3  stamp a release number into the plugin"

node_modules:
	$(NPM) install

# ── Modules ──────────────────────────────────────────────────────────────────
.PHONY: sync gen vst-params-check

sync: node_modules
	$(NPM) run sync

gen: node_modules
	$(NPM) run gen

vst-params-check: node_modules
	$(NPM) run check:vst-params

# ── Web ──────────────────────────────────────────────────────────────────────
# Chrome or Edge only at runtime: Web Serial and Web MIDI are not implemented
# in Firefox or Safari.
.PHONY: web web-dev web-host web-check web-icons web-clean

web: node_modules
	$(NPM) run build

web-dev: node_modules
	$(NPM) run dev

# HTTPS is required, not decoration: Web Bluetooth, Web MIDI and Web Serial do
# not exist on a plain-HTTP LAN origin. vite.config.ts turns on a self-signed
# certificate when it sees --host; accept the warning once on the phone.
web-host: node_modules
	@echo "NOTE: self-signed certificate - accept the browser warning once."
	$(NPM) run dev -- --host

web-check: node_modules
	$(NPM) run check

# Not a prerequisite of `web`: it needs sharp, a native module. The outputs are
# committed; re-run only when the logo changes.
web-icons: node_modules
	$(NPM) run icons

web-clean:
	rm -rf dist node_modules

# ── Native apps ──────────────────────────────────────────────────────────────
# Capacitor wraps the same dist/. ⚠ It copies, it does not build, so every
# entry point depends on `web`. See BUILDING.md for the toolchains.
.PHONY: app-sync app-ios app-android app-apk app-install

app-sync: web
	$(NPM) run cap:sync

app-ios: app-sync
	$(NPM) run open:ios

app-android: app-sync
	$(NPM) run open:android

app-apk:
	@test -n "$$ANDROID_HOME" || test -n "$$ANDROID_SDK_ROOT" || { \
	  echo "No Android SDK: set ANDROID_HOME. See BUILDING.md."; exit 1; }
	@$(MAKE) --no-print-directory app-sync
	cd android && ./gradlew assembleDebug
	@echo "APK: android/app/build/outputs/apk/debug/app-debug.apk"

app-install: app-apk
	adb install -r -t android/app/build/outputs/apk/debug/app-debug.apk

# ── VST3 plugin ──────────────────────────────────────────────────────────────
# Renders no audio: it drives the hardware over MIDI and exposes every
# parameter for automation. Design in docs/vst-controller.md.
#
# ⚠️ On Windows this needs MSVC. JUCE 8 does not compile against mingw-w64, and
# WebView2's SDK is MSVC-oriented COM/WRL headers.
VST_DIR   := vst-plugin
VST_BUILD := $(VST_DIR)/build

ifneq ($(filter vst vst-configure vst-install vst-test,$(MAKECMDGOALS)),)
  ifeq ($(shell command -v $(CMAKE) 2>/dev/null),)
    $(error CMake 3.22+ not found: winget install Kitware.CMake / brew install cmake / apt install cmake)
  endif
  ifdef WINDOWS
    VSWHERE := /c/Program Files (x86)/Microsoft Visual Studio/Installer/vswhere.exe
    HAS_MSVC := $(shell test -x "$(VSWHERE)" && "$(VSWHERE)" -latest -products '*' \
        -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property productPath 2>/dev/null)
    ifeq ($(HAS_MSVC),)
      $(info Building the plugin on Windows needs the Visual Studio C++ build tools:)
      $(info   winget install Microsoft.VisualStudio.2022.BuildTools --override \)
      $(info     "--wait --quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended")
      $(info Or run the Release workflow from the Actions tab, which builds it.)
      $(error MSVC not found)
    endif
    # Explicit, so a mingw-w64 compiler earlier on PATH cannot be picked.
    CMAKE_GEN_ARGS := -G "Visual Studio 17 2022" -A x64
  endif
endif

ifdef WINDOWS
  VST3_INSTALL_DIR ?= C:/Program Files/Common Files/VST3
else
  VST3_INSTALL_DIR ?= $(if $(filter Darwin,$(UNAME)),$(HOME)/Library/Audio/Plug-Ins/VST3,$(HOME)/.vst3)
endif

.PHONY: vst vst-configure vst-install vst-clean

# Deliberately NOT a dependency on `web`: the plugin embeds whatever dist/
# holds, and rebuilding it here would hide which bundle went in.
dist:
	@echo "dist/ is missing. The plugin embeds the web build: run 'make web' first."
	@exit 1

# ALLOY_VERSION is passed even when empty: it is a CMake cache variable, so
# leaving it out would keep whatever a previous release build set.
vst-configure: dist
	$(CMAKE) -S $(VST_DIR) -B $(VST_BUILD) $(CMAKE_GEN_ARGS) -DCMAKE_BUILD_TYPE=Release \
	    "-DALLOY_VERSION=$(ALLOY_VERSION)"

vst: vst-configure
	$(CMAKE) --build $(VST_BUILD) --config Release --parallel

# Named, not searched for: the Visual Studio generator leaves empty Debug/...
# bundle skeletons at configure time, and a search could find one of those.
VST3_BUNDLE = $(VST_BUILD)/AlloyController_artefacts/Release/VST3/Alloy Controller.vst3

vst-install: vst
	@test -e "$(VST3_BUNDLE)/Contents" || { echo "no built bundle at $(VST3_BUNDLE)"; exit 1; }
	@mkdir -p "$(VST3_INSTALL_DIR)"
	rm -rf "$(VST3_INSTALL_DIR)/Alloy Controller.vst3"
	cp -R "$(VST3_BUNDLE)" "$(VST3_INSTALL_DIR)/"
	@echo "installed into $(VST3_INSTALL_DIR)"

# Builds and runs vst-plugin/test/params_check.cpp: the parameter layer alone.
VST_PARAMS_BIN := $(VST_BUILD)/AlloyParamsCheck_artefacts/Release/AlloyParamsCheck$(EXE)

.PHONY: vst-test
vst-test: vst-configure
	$(CMAKE) --build $(VST_BUILD) --config Release --target AlloyParamsCheck --parallel
	@"$(VST_PARAMS_BIN)"

vst-clean:
	rm -rf $(VST_BUILD)
