#include "PluginEditor.h"

#include <BinaryData.h>

namespace
{
/** Content type for a path, by extension. Wrong types are not cosmetic here —
 *  a module script served as text/plain will not execute. */
juce::String mimeTypeFor(const juce::String& path)
{
    if(path.endsWithIgnoreCase(".html"))
        return "text/html";
    if(path.endsWithIgnoreCase(".js"))
        return "text/javascript";
    if(path.endsWithIgnoreCase(".css"))
        return "text/css";
    if(path.endsWithIgnoreCase(".json"))
        return "application/json";
    if(path.endsWithIgnoreCase(".svg"))
        return "image/svg+xml";
    if(path.endsWithIgnoreCase(".png"))
        return "image/png";
    if(path.endsWithIgnoreCase(".jpg") || path.endsWithIgnoreCase(".jpeg"))
        return "image/jpeg";
    if(path.endsWithIgnoreCase(".webp"))
        return "image/webp";
    if(path.endsWithIgnoreCase(".ico"))
        return "image/vnd.microsoft.icon";
    if(path.endsWithIgnoreCase(".woff2"))
        return "font/woff2";
    if(path.endsWithIgnoreCase(".woff"))
        return "font/woff";
    if(path.endsWithIgnoreCase(".webmanifest"))
        return "application/manifest+json";
    return "application/octet-stream";
}

/** Look one file up in the embedded bundle by its original filename. */
const char* findResource(const juce::String& filename, int& sizeOut)
{
    for(int i = 0; i < BinaryData::namedResourceListSize; ++i)
    {
        if(filename == juce::String(BinaryData::originalFilenames[i]))
            return BinaryData::getNamedResource(
                BinaryData::namedResourceList[i], sizeOut);
    }
    return nullptr;
}
} // namespace

AlloyControllerEditor::AlloyControllerEditor(AlloyControllerProcessor& p)
: AudioProcessorEditor(&p),
  processor(p),
  webView(
      juce::WebBrowserComponent::Options{}
          .withBackend(juce::WebBrowserComponent::Options::Backend::webview2)
          // ⚠️ WebView2 misbehaves when denied its default user-data
          // location, which is exactly what happens inside a plugin
          // running from a host's process. Naming a writable folder
          // ourselves is not optional on Windows.
          .withWinWebView2Options(
              juce::WebBrowserComponent::Options::WinWebView2{}
                  .withUserDataFolder(juce::File::getSpecialLocation(
                      juce::File::tempDirectory)))
          .withResourceProvider([this](const auto& url)
                                { return getResource(url); })
          // The page asks the window to stand taller when a bottom drawer
          // opens. Registered here rather than reached for through some
          // global, because it is the editor's own size being changed.
          .withNativeFunction(
              "setExtraHeight",
              [this](const juce::Array<juce::var>&                       args,
                     juce::WebBrowserComponent::NativeFunctionCompletion done)
              {
                  setExtraHeight(args.isEmpty() ? 0 : (int)args[0]);
                  // The promise on the JS side resolves either way; the page
                  // does not branch on the answer, it only needs to know the
                  // call arrived.
                  done(true);
              })
          // ── The MIDI + parameter bridge ────────────────────────────────
          // See the header for why each of these exists. They are the whole
          // difference between a window that shows the panel and a plugin the
          // DAW can drive.
          .withNativeFunction(
              "alloyPorts",
              [this](const juce::Array<juce::var>&,
                     juce::WebBrowserComponent::NativeFunctionCompletion done)
              { done(portList()); })
          .withNativeFunction(
              "alloyOpen",
              [this](const juce::Array<juce::var>&                       args,
                     juce::WebBrowserComponent::NativeFunctionCompletion done)
              {
                  const auto outId
                      = args.size() > 0 ? args[0].toString() : juce::String();

                  // The input side is re-opened on every call, not only when
                  // something changed: a port another application had locked
                  // may have been released since, and this is the retry.
                  const bool outOk = processor.midi().openOutput(outId);
                  const int  numIn = processor.midi().openAllInputs();

                  // ⚠️ `ok` is the *output* alone, not both. Sending is what
                  // drives the module, and it works whether or not anything
                  // can be heard coming back, so an unopenable input must not
                  // report the whole link as dead. The page shows the
                  // difference: connected, with the probe reporting that
                  // nothing answered.
                  auto* r = new juce::DynamicObject();
                  r->setProperty("ok", outOk);
                  r->setProperty("inputs", numIn);
                  r->setProperty("error", processor.midi().lastError());
                  done(juce::var(r));
              })
          .withNativeFunction(
              "alloySend",
              [this](const juce::Array<juce::var>&                       args,
                     juce::WebBrowserComponent::NativeFunctionCompletion done)
              {
                  // One array of byte values — the same shape the page hands
                  // to `MIDIOutput.send()`, so `sendRaw()` needs no second
                  // encoding for this transport.
                  if(!args.isEmpty())
                      if(auto* bytes = args[0].getArray())
                      {
                          std::vector<juce::uint8> raw;
                          raw.reserve((size_t)bytes->size());
                          for(const auto& b : *bytes)
                              raw.push_back((juce::uint8)(int)b);

                          processor.sendFromEditor(raw.data(), (int)raw.size());
                      }

                  done(true);
              })
          .withNativeFunction(
              "alloyGesture",
              [this](const juce::Array<juce::var>&                       args,
                     juce::WebBrowserComponent::NativeFunctionCompletion done)
              {
                  if(args.size() >= 2)
                      processor.paramGesture(args[0].toString(), (bool)args[1]);
                  done(true);
              })
          .withNativeFunction(
              "alloyBind",
              [this](const juce::Array<juce::var>&                       args,
                     juce::WebBrowserComponent::NativeFunctionCompletion done)
              {
                  if(args.size() >= 2)
                      processor.setBinding(args[0].toString(), (int)args[1]);
                  done(true);
              })
          .withNativeIntegrationEnabled())
{
    addAndMakeVisible(webView);

    // Everything the native side wants the page to see arrives as ordinary
    // inbound MIDI — module feedback and synthesised automation CC alike. The
    // page cannot tell them apart and must not: that is what lets its existing
    // `onCC` listeners move the panel under automation with no new UI code.
    processor.onMidiToEditor
        = [this](const std::vector<AlloyControllerProcessor::RawMessage>& msgs)
    { toPage(msgs); };

    // Sized to the web app's own stage. The panel is responsive down to phone
    // width, so the host is free to resize this to anything sensible.
    setResizable(true, true);
    setResizeLimits(1280, 800, 3840, 2160);
    setSize(1440, 900);

    webView.goToURL(juce::WebBrowserComponent::getResourceProviderRoot());
}

AlloyControllerEditor::~AlloyControllerEditor()
{
    // ⚠️ The processor outlives the editor. Its callback closes over `this`,
    // so leaving it set is a use-after-free the moment the user closes the
    // plugin window while the module is still sending.
    processor.onMidiToEditor = nullptr;
}

juce::var AlloyControllerEditor::portList() const
{
    auto* result = new juce::DynamicObject();

    auto pack = [](const juce::Array<juce::MidiDeviceInfo>& devices)
    {
        juce::Array<juce::var> out;
        for(const auto& d : devices)
        {
            auto* entry = new juce::DynamicObject();
            // `id` is the OS identifier, which is what survives a session
            // reload; `name` is what the picker shows. They are not the same
            // string and a session that saved the name would reopen pointing
            // at nothing on a machine that enumerated its ports differently.
            entry->setProperty("id", d.identifier);
            entry->setProperty("name", d.name);
            out.add(juce::var(entry));
        }
        return out;
    };

    result->setProperty("outputs", pack(MidiLink::outputs()));
    result->setProperty("inputs", pack(MidiLink::inputs()));
    result->setProperty("openOutput", processor.midi().outputIdentifier());
    result->setProperty("openInputs", processor.midi().numOpenInputs());
    result->setProperty("error", processor.midi().lastError());

    return juce::var(result);
}

void AlloyControllerEditor::toPage(
    const std::vector<AlloyControllerProcessor::RawMessage>& msgs)
{
    juce::Array<juce::var> messages;
    messages.ensureStorageAllocated((int)msgs.size());

    for(const auto& m : msgs)
    {
        if(m.empty())
            continue;

        juce::Array<juce::var> bytes;
        bytes.ensureStorageAllocated((int)m.size());
        for(const auto b : m)
            bytes.add((int)b);

        messages.add(juce::var(bytes));
    }

    if(messages.isEmpty())
        return;

    auto* payload = new juce::DynamicObject();
    payload->setProperty("messages", messages);

    webView.emitEventIfBrowserIsVisible("alloyMidiIn", juce::var(payload));
}

void AlloyControllerEditor::resized()
{
    webView.setBounds(getLocalBounds());

    // A drag of the window's own corner redefines what "natural height" means,
    // so the base follows it. Without this, opening a drawer, resizing the
    // window, then closing the drawer would snap back to the height the window
    // had before the user touched it.
    //
    // Only while no drawer is open, because otherwise the extra height would
    // be folded into the base and never given back.
    if(extraHeight == 0)
        baseHeight = getHeight();
}

void AlloyControllerEditor::setExtraHeight(int px)
{
    const int want = juce::jmax(0, px);
    if(want == extraHeight)
        return;

    extraHeight = want;
    setSize(getWidth(), baseHeight + extraHeight);
}

std::optional<juce::WebBrowserComponent::Resource>
AlloyControllerEditor::getResource(const juce::String& url)
{
    // The provider is asked for paths rooted at "/", and an SPA's entry point
    // is the bare root.
    auto path = url;
    if(path.startsWithChar('/'))
        path = path.substring(1);
    if(path.isEmpty())
        path = "index.html";

    // Strip any query or fragment Vite may have appended.
    path = path.upToFirstOccurrenceOf("?", false, false)
               .upToFirstOccurrenceOf("#", false, false);

    const auto filename = path.fromLastOccurrenceOf("/", false, false);

    int   size = 0;
    auto* data = findResource(filename, size);

    if(data == nullptr)
        return std::nullopt;

    const auto* bytes = reinterpret_cast<const std::byte*>(data);

    return juce::WebBrowserComponent::Resource{
        std::vector<std::byte>(bytes, bytes + size), mimeTypeFor(filename)};
}
