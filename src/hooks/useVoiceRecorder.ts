import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

export interface VoiceRecording {
  blob: Blob;
  seconds: number;
  mime: string;
}

/** First format the browser will actually record. Safari only does mp4/aac. */
const CANDIDATE_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

function pickMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return CANDIDATE_MIMES.find((m) => MediaRecorder.isTypeSupported(m));
}

/**
 * Native MediaRecorder voice notes — no dependency. `stop()` resolves with the
 * finished blob so the composer can attach it directly; `cancel()` throws the
 * take away. The mic track is always released, on either path and on unmount.
 */
export function useVoiceRecorder() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const cancelledRef = useRef(false);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => releaseStream, [releaseStream]);

  const start = useCallback(async (): Promise<boolean> => {
    if (recording) return false;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('التسجيل الصوتي غير مدعوم في هذا المتصفح');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);

      chunksRef.current = [];
      cancelledRef.current = false;
      secondsRef.current = 0;
      setSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);

      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        if (secondsRef.current >= 600) recorderRef.current?.stop(); // server caps voice at 10 min
      }, 1000);

      return true;
    } catch (err) {
      console.error(err);
      const name = (err as DOMException)?.name;
      toast.error(name === 'NotAllowedError'
        ? 'تعذّر الوصول إلى الميكروفون'
        : 'تعذّر بدء التسجيل');
      releaseStream();
      return false;
    }
  }, [recording, releaseStream]);

  const stop = useCallback((): Promise<VoiceRecording | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return Promise.resolve(null);

    return new Promise((resolve) => {
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        const taken = secondsRef.current;

        chunksRef.current = [];
        recorderRef.current = null;
        releaseStream();
        setRecording(false);
        setSeconds(0);

        // A cancelled take, or a tap so short there is nothing to hear.
        if (cancelledRef.current || taken < 1 || blob.size === 0) {
          resolve(null);
          return;
        }
        resolve({ blob, seconds: taken, mime });
      };
      recorder.stop();
    });
  }, [releaseStream]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      releaseStream();
      setRecording(false);
      setSeconds(0);
    }
  }, [releaseStream]);

  return { start, stop, cancel, recording, seconds };
}
