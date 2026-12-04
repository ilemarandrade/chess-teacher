import { floatToPcm16, pcm16ToFloat } from './pcm'

export const INPUT_RATE = 16000 // Gemini Live input: 16-bit PCM at 16 kHz
export const OUTPUT_RATE = 24000 // Gemini Live output: 16-bit PCM at 24 kHz

/** Microphone → 16 kHz PCM chunks. Echo cancellation keeps the tutor's own voice from interrupting itself. */
export async function startMicrophone(onChunk: (pcm: Int16Array) => void): Promise<{ stop(): void }> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  })
  let context: AudioContext | undefined
  try {
    context = new AudioContext({ sampleRate: INPUT_RATE })
    await context.audioWorklet.addModule('/pcm-capture.worklet.js')
    const source = context.createMediaStreamSource(stream)
    const node = new AudioWorkletNode(context, 'pcm-capture')
    node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(floatToPcm16(e.data))
    source.connect(node)
    const audio = context
    return {
      stop() {
        node.port.onmessage = null
        source.disconnect()
        stream.getTracks().forEach((t) => t.stop())
        void audio.close()
      },
    }
  } catch (e) {
    // Do not leave the microphone indicator on when the audio graph cannot be built.
    stream.getTracks().forEach((t) => t.stop())
    void context?.close()
    throw e
  }
}

/** Plays 24 kHz PCM chunks back to back; `stopNow` drops everything queued (barge-in). */
export function createPlayer(): { play(pcm: Int16Array): void; stopNow(): void; close(): void } {
  const context = new AudioContext({ sampleRate: OUTPUT_RATE })
  void context.resume() // browsers may start the context suspended
  let nextStart = 0
  const active = new Set<AudioBufferSourceNode>()
  return {
    play(pcm) {
      if (context.state === 'suspended') void context.resume()
      const samples = pcm16ToFloat(pcm)
      const buffer = context.createBuffer(1, samples.length, OUTPUT_RATE)
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      nextStart = Math.max(nextStart, context.currentTime)
      source.start(nextStart)
      nextStart += buffer.duration
      active.add(source)
      source.onended = () => active.delete(source)
    },
    stopNow() {
      active.forEach((s) => {
        s.onended = null
        s.stop()
      })
      active.clear()
      nextStart = 0
    },
    close() {
      void context.close()
    },
  }
}
