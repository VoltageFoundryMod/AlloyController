#include "MidiLink.h"

#include <cstring>

/**
 * Inbound side. `handleIncomingMidiMessage` is called on JUCE's MIDI input
 * thread, and everything downstream of it — the parameter tree, the WebView —
 * belongs to the message thread, so the hop happens here rather than in each
 * consumer.
 */
struct MidiLink::Listener final : public juce::MidiInputCallback
{
    explicit Listener(MidiLink& o) : owner(o) {}

    void handleIncomingMidiMessage(juce::MidiInput*,
                                   const juce::MidiMessage& m) override
    {
        if(owner.onReceive == nullptr)
            return;

        // Copied, not referenced: the message's storage belongs to the driver
        // callback and is gone by the time the lambda runs.
        std::vector<juce::uint8> bytes(m.getRawData(),
                                       m.getRawData() + m.getRawDataSize());

        juce::MessageManager::callAsync(
            [self  = juce::WeakReference<Listener>(this),
             bytes = std::move(bytes)]
            {
                if(self != nullptr && self->owner.onReceive != nullptr)
                    self->owner.onReceive(bytes.data(), (int)bytes.size());
            });
    }

    MidiLink& owner;

    JUCE_DECLARE_WEAK_REFERENCEABLE(Listener)
};

MidiLink::MidiLink() : juce::Thread("Alloy MIDI out")
{
    listener = std::make_unique<Listener>(*this);

    // Above normal, below realtime: this thread does blocking driver I/O whose
    // latency the user feels on every knob move, but it must never compete
    // with the host's audio thread.
    startThread(juce::Thread::Priority::high);
}

MidiLink::~MidiLink()
{
    // Stop the drain before the ports go, or the sender thread can wake into a
    // half-destroyed MidiOutput.
    stopThread(2000);

    // Before the listener: each of these calls back into it.
    openInputPorts.clear();

    listener.reset();
}

juce::Array<juce::MidiDeviceInfo> MidiLink::outputs()
{ return juce::MidiOutput::getAvailableDevices(); }

juce::Array<juce::MidiDeviceInfo> MidiLink::inputs()
{ return juce::MidiInput::getAvailableDevices(); }

void MidiLink::setError(const juce::String& e)
{
    const juce::ScopedLock sl(errorLock);
    error = e;
}

juce::String MidiLink::lastError() const
{
    const juce::ScopedLock sl(errorLock);
    return error;
}

bool MidiLink::openOutput(const juce::String& identifier)
{
    if(identifier == outId && output != nullptr)
        return true;

    std::shared_ptr<juce::MidiOutput> opened;
    if(identifier.isNotEmpty())
        opened = juce::MidiOutput::openDevice(identifier);

    if(identifier.isNotEmpty() && opened == nullptr)
    {
        // ⚠️ On Windows this is overwhelmingly the port-exclusivity case: the
        // DAW, another instance of this plugin, or any other application
        // already holds it. Naming that is the difference between a bug report
        // and a five-second fix, so the message says it rather than "failed".
        setError(
            "Could not open MIDI output. On Windows a port can only be "
            "held by one application at a time — check that the DAW is "
            "not using it as a track output, and that no other instance "
            "of this plugin has it open.");
        return false;
    }

    {
        const juce::ScopedLock sl(portLock);
        output = std::move(opened);
        outId  = identifier;
    }

    setError({});
    return true;
}

int MidiLink::openAllInputs()
{
    // Closed first, and completely. Re-enumerating is the only way to pick up
    // a port that has appeared -- or one another application has just let go of,
    // which is the case that makes a retry worth anything.
    //
    // Destroying rather than stopping matters: a stopped MidiInput still holds
    // the device, so anything that merely paused them would keep every port
    // locked against the rest of the machine while appearing to have released
    // them.
    openInputPorts.clear();

    juce::StringArray refused;

    for(const auto& device : juce::MidiInput::getAvailableDevices())
    {
        if(auto opened
           = juce::MidiInput::openDevice(device.identifier, listener.get()))
        {
            opened->start();
            openInputPorts.push_back(std::move(opened));
        }
        else
        {
            // Almost always Windows port exclusivity: VCV Rack, the DAW, or
            // another instance of this plugin already holds it. Not an error
            // on its own -- we only need one port the module can answer on.
            refused.add(device.name);
        }
    }

    if(openInputPorts.empty() && !refused.isEmpty())
        setError("No MIDI input could be opened, so nothing the module sends "
                 "can be heard. On Windows a port belongs to one application "
                 "at a time, and these are already taken: "
                 + refused.joinIntoString(", ")
                 + ". Close whatever is holding them, or give this a MIDI "
                   "cable of its own.");
    else
        setError({});

    return (int)openInputPorts.size();
}

void MidiLink::send(const juce::uint8* data, int numBytes)
{
    if(data == nullptr || numBytes <= 0 || numBytes > kMaxMessageBytes)
    {
        dropped.fetch_add(1);
        return;
    }

    const auto scope = fifo.write(1);

    if(scope.blockSize1 + scope.blockSize2 == 0)
    {
        dropped.fetch_add(1);
        return;
    }

    const int index
        = scope.blockSize1 > 0 ? scope.startIndex1 : scope.startIndex2;
    auto& slot = slots[(size_t)index];
    std::memcpy(slot.bytes, data, (size_t)numBytes);
    slot.length = numBytes;

    // The drain is polling rather than waiting on this, so a missed wake costs
    // one interval and not a stuck message — but waking it keeps a single knob
    // move off the full interval.
    notify();
}

void MidiLink::send(const juce::MidiMessage& m)
{ send(m.getRawData(), m.getRawDataSize()); }

void MidiLink::run()
{
    while(!threadShouldExit())
    {
        for(;;)
        {
            const auto scope = fifo.read(1);
            if(scope.blockSize1 + scope.blockSize2 == 0)
                break;

            const int index
                = scope.blockSize1 > 0 ? scope.startIndex1 : scope.startIndex2;
            const auto& slot = slots[(size_t)index];

            // Copied out before the port lock, so the lock covers only the
            // pointer read and the driver call has no FIFO state behind it.
            juce::uint8 bytes[kMaxMessageBytes];
            const int   length = slot.length;
            std::memcpy(bytes, slot.bytes, (size_t)length);

            // The copy keeps the port alive for the duration of the send
            // even if the message thread swaps it a microsecond from now.
            std::shared_ptr<juce::MidiOutput> out;
            {
                const juce::ScopedLock sl(portLock);
                out = output;
            }

            if(out != nullptr && length > 0)
                out->sendMessageNow(juce::MidiMessage(bytes, length));
        }

        // 2 ms: well under the 8 ms automation thinning interval, so a thinned
        // stream never queues behind the drain, and long enough that an idle
        // plugin is not a spinning thread.
        wait(2);
    }
}
