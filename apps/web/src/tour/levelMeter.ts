/** A level at or above this means the student's voice reached the microphone. */
export const HEARD_LEVEL = 0.05

/** Root mean square of the samples (0 for none). */
export function rmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sum = 0
  for (const s of samples) sum += s * s
  return Math.sqrt(sum / samples.length)
}

/**
 * Local microphone level meter (no network, no worklet): reports the RMS level of the
 * input about every animation frame until stopped. Rejects if the microphone is denied.
 */
export async function startLevelMeter(onLevel: (level: number) => void): Promise<{ stop(): void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const release = () => stream.getTracks().forEach((track) => track.stop()) // do not leave the mic indicator on
  let context: AudioContext
  try {
    context = new AudioContext()
  } catch (e) {
    release()
    throw e
  }
  let source: MediaStreamAudioSourceNode
  let analyser: AnalyserNode
  try {
    void Promise.resolve(context.resume()).catch(() => {}) // a context created off a user gesture can start suspended
    source = context.createMediaStreamSource(stream)
    analyser = context.createAnalyser()
    analyser.fftSize = 1024
    source.connect(analyser)
  } catch (e) {
    release()
    void context.close()
    throw e
  }
  const samples = new Float32Array(analyser.fftSize)
  let frame = 0
  let stopped = false
  const tick = () => {
    if (stopped) return
    analyser.getFloatTimeDomainData(samples)
    onLevel(rmsLevel(samples))
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return {
    stop() {
      if (stopped) return
      stopped = true
      cancelAnimationFrame(frame)
      source.disconnect()
      stream.getTracks().forEach((track) => track.stop())
      void context.close()
    },
  }
}
