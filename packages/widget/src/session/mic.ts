// Microphone acquisition and input level metering (WebAudio).

export class MicDeniedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MicDeniedError";
  }
}

/** Ask for the mic. Throws MicDeniedError on refusal or no device. */
export async function acquireMic(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MicDeniedError(
      window.isSecureContext === false
        ? "Microphone needs a secure (https) page."
        : "This browser can't use a microphone.",
    );
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "NotAllowedError" || name === "SecurityError") {
      throw new MicDeniedError("Microphone access was blocked. Allow it in the browser's address bar to continue.");
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      throw new MicDeniedError("No microphone found. Connect one and try again.");
    }
    if (name === "NotReadableError") {
      throw new MicDeniedError("The microphone is in use by another app.");
    }
    throw new MicDeniedError("Couldn't start the microphone.");
  }
}

export function releaseStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export interface LevelMeter {
  /** 0..1 */
  level(): number;
  close(): void;
}

/** RMS level of a stream, smoothed, scaled so normal speech reaches ~0.5–0.9. */
export function createLevelMeter(stream: MediaStream): LevelMeter {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return { level: () => 0, close() {} };
  const ctx = new Ctx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.6;
  source.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  let smoothed = 0;
  let closed = false;
  return {
    level() {
      if (closed) return 0;
      if (ctx.state === "suspended") void ctx.resume();
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      const scaled = Math.min(1, rms * 6);
      smoothed = scaled > smoothed ? scaled : smoothed * 0.85 + scaled * 0.15;
      return smoothed;
    },
    close() {
      if (closed) return;
      closed = true;
      source.disconnect();
      void ctx.close().catch(() => {});
    },
  };
}
