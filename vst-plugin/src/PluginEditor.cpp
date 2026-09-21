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
          .withNativeIntegrationEnabled())
{
    addAndMakeVisible(webView);

    // Sized to the web app's own stage. The panel is responsive down to phone
    // width, so the host is free to resize this to anything sensible.
    setResizable(true, true);
    setResizeLimits(1280, 800, 3840, 2160);
    setSize(1440, 900);

    webView.goToURL(juce::WebBrowserComponent::getResourceProviderRoot());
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
