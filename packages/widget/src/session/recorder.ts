// Records the user's voice (mic only) with MediaRecorder, for the customer's
// replay next to the transcript. The agent's words are in the transcript.

export interface VoiceRecorder {
  /** Stops and resolves with the recording (null if unsupported or empty). */
  stop(): Promise<Blob | null>;
}

export function startVoiceRecorder(stream: MediaStream): VoiceRecorder {
  if (typeof MediaRecorder === "undefined") return { stop: async () => null };
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t));
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined);
  } catch {
    return { stop: async () => null };
  }
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start(5000);
  let done: Promise<Blob | null> | null = null;
  return {
    stop() {
      done ??= new Promise((resolve) => {
        const finish = () => resolve(chunks.length ? new Blob(chunks, { type: rec.mimeType }) : null);
        if (rec.state === "inactive") return finish();
        rec.onstop = finish;
        rec.stop();
      });
      return done;
    },
  };
}
