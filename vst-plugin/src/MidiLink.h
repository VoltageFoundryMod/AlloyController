#pragma once

#include <juce_audio_devices/juce_audio_devices.h>

#include <atomic>
#include <functional>
#include <memory>
#include <vector>

/**
 * The plugin's own MIDI port, in both directions.
 *
 * ⚠️ **The DAW is not in the MIDI path.** VST3 deliberately does not pass raw
 * MIDI out: CC output exists only as `kLegacyMIDICCOutEvent`, which several
 * hosts never implemented, and SysEx framing does not reliably survive the
 * wrapper's output event list in any of them. Our entire patch protocol is
 * SysEx, so handing events back to the host is not an option and the plugin
 * opens the module's port itself — the same thing every hardware editor plugin
 * does. See references/AlloyFlux-VST-Controller.md.
 *
 * ── Threading ────────────────────────────────────────────────────────────────
 *
 * `juce::MidiOutput::sendMessageNow()` is blocking I/O against a driver, so it
 * must never be called from the audio thread. Two producers feed one consumer:
 *
 *   • `processBlock()` pushes host note events into a lock-free FIFO,
 *   • the message thread pushes parameter CC and SysEx into the same FIFO,
 *
 * and this object's own thread drains it. That is the same discipline as the
 * firmware's control→audio publishing, for the same reason.
 *
 * The cost is that host-forwarded notes are quantised to the drain interval.
 * That is inherent to the arrangement and fine for a control surface; it is not
 * fine for a hard-timed sequencer, and the manual says so.
 *
 * ⚠️ On Windows below Windows MIDI Services the legacy stack is **one
 * application per port**. If the DAW holds the module's port open as a track
 * output, `openOutput()` here fails — and so does a second plugin instance
 * asking for the same port. The failure is reported through `lastError()`
 * rather than swallowed, because silent is how this becomes unreportable.
 */
class MidiLink final : private juce::Thread
{
  public:
    MidiLink();
    ~MidiLink() override;

    /** Ports as the host OS sees them right now. Enumerated on demand: a
     *  module plugged in after the window opened has to be findable. */
    static juce::Array<juce::MidiDeviceInfo> outputs();
    static juce::Array<juce::MidiDeviceInfo> inputs();

    /** Open by identifier. Passing an empty identifier closes the port, which
     *  is how a session saved against a machine that no longer has the module
     *  loads without failing. Returns false and sets `lastError()` on failure. */
    bool openOutput(const juce::String& identifier);

    /**
     * Listen on **every** input port that will open.
     *
     * ⚠️ Every port, not a chosen one, and that is not a convenience — it is
     * what the rest of the Controller already assumes. Web MIDI attaches to all
     * inputs and the protocol layer identifies the module by what answers, not
     * by which port it arrived on; the port picker's own tooltip promises
     * "incoming MIDI is received on every port regardless". A native side that
     * listened on one port would quietly break two ordinary setups:
     *
     *   • **VCV Rack over loopMIDI.** A loopMIDI cable is one-way, so Rack
     *     needs two of them, and the port the module answers on is then a
     *     different port from the one we send to. There is no UI to name it,
     *     because in every other shell there does not need to be.
     *   • **Anything already holding a port.** Rack, the DAW, or another
     *     instance may own one input; on Windows that makes it unopenable. If
     *     that is the single port we chose, we are deaf. If it is one of many,
     *     we skip it and carry on.
     *
     * Best effort by design: a refused port is skipped, never fatal. Returns
     * the number actually opened, and names the refused ones in `lastError()`
     * only when *nothing* opened — a partial failure is the normal case on a
     * machine with other MIDI software running and is not worth alarming
     * anyone about.
     */
    int openAllInputs();

    juce::String outputIdentifier() const { return outId; }
    int          numOpenInputs() const { return (int)openInputPorts.size(); }
    bool         isOutputOpen() const { return output != nullptr; }
    juce::String lastError() const;

    /**
     * Queue bytes for the wire.
     *
     * Safe from any thread, audio included: it only writes into the FIFO.
     * ⚠️ A message longer than `kMaxMessageBytes` is dropped rather than
     * truncated: a truncated SysEx is worse than a missing one, because the
     * module would act on half a patch.
     */
    void send(const juce::uint8* data, int numBytes);
    void send(const juce::MidiMessage& m);

    /** Everything the module sends us, delivered on the message thread.
     *  Set once, before any port is opened. */
    std::function<void(const juce::uint8*, int)> onReceive;

    /** Bytes that could not be queued because the FIFO was full. A nonzero
     *  value means the module is being written to faster than the wire runs —
     *  the symptom automation thinning exists to prevent. */
    int droppedMessages() const { return dropped.load(); }

  private:
    void run() override;

    // ⚠️ Sized for the largest message in the protocol, which is a whole
    // patch in one SysEx: PATCH_DUMP / APPLY_PATCH carry a CC pair per
    // parameter, so 125 × 2 plus framing — call it 260 bytes today. Anything
    // under that silently drops the one message that matters most, so the
    // headroom here is deliberate rather than round.
    static constexpr int kMaxMessageBytes = 512;
    static constexpr int kFifoCapacity    = 256;

    // One slot per message: a length byte and a fixed payload. Fixed-size
    // rather than a byte stream so a partially-written message can never be
    // read, without needing a second index to mark completeness.
    struct Slot
    {
        int         length = 0;
        juce::uint8 bytes[kMaxMessageBytes]{};
    };

    juce::AbstractFifo fifo{kFifoCapacity};
    std::vector<Slot>  slots{(size_t)kFifoCapacity};
    std::atomic<int>   dropped{0};

    // ⚠️ `shared_ptr` and not `unique_ptr`, and the reason is a real crash
    // rather than style: the sender thread is inside `sendMessageNow()` on the
    // port at the moment the message thread may swap it. Holding the lock
    // across the driver call would fix that by putting blocking I/O inside a
    // lock the UI takes; sharing ownership fixes it by keeping the old port
    // alive until the send that is using it returns.
    std::shared_ptr<juce::MidiOutput> output;
    juce::String                      outId;

    // Every input we managed to open. Held so they stay open; the listener is
    // shared and sorts nothing by port, because nothing downstream cares.
    //
    // Named for what it holds rather than `inputs`, which is already the static
    // that enumerates what the machine *has*.
    std::vector<std::unique_ptr<juce::MidiInput>> openInputPorts;

    // Guards only the assignment and the copy-out of the pointer above —
    // never the driver call itself.
    mutable juce::CriticalSection portLock;

    mutable juce::CriticalSection errorLock;
    juce::String                  error;

    void setError(const juce::String& e);

    /** Delivers inbound bytes to `onReceive` on the message thread. */
    struct Listener;
    std::unique_ptr<Listener> listener;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(MidiLink)
};
