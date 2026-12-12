// Microphone recorder from the team advisory chat demo (API.zip), unchanged apart from this note.
import { useEffect, useRef, useState } from "react";

export function useRecorder(onFile, onError) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [requesting, setRequesting] = useState(false);
  const recorder = useRef(null);
  const stream = useRef(null);
  const timer = useRef(null);
  const mounted = useRef(true);
  const cancelled = useRef(false);
  const onFileRef = useRef(onFile);
  const onErrorRef = useRef(onError);
  onFileRef.current = onFile;
  onErrorRef.current = onError;

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
    stream.current?.getTracks().forEach(track => track.stop());
    clearInterval(timer.current);
    if (mounted.current) setRecording(false);
  }

  async function start() {
    if (requesting || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      onErrorRef.current("Recording needs a supported browser on localhost or HTTPS. You can upload an audio file instead.");
      return;
    }
    setRequesting(true);
    cancelled.current = false;
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current || cancelled.current) { input.getTracks().forEach(track => track.stop()); return; }
      stream.current = input;
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("This browser has no supported recording format. Upload an audio file instead.");
      const chunks = [];
      let size = 0;
      const recordingInstance = new MediaRecorder(input, { mimeType });
      recorder.current = recordingInstance;
      recordingInstance.ondataavailable = event => {
        chunks.push(event.data);
        size += event.data.size;
        if (size > 4 * 1024 * 1024) { cancelled.current = true; stop(); onErrorRef.current("The recording exceeded 4 MB. Try a shorter clip."); }
      };
      recordingInstance.onerror = () => { cancelled.current = true; stop(); onErrorRef.current("Recording failed. Try again."); };
      recordingInstance.onstop = () => {
        input.getTracks().forEach(track => track.stop());
        clearInterval(timer.current);
        if (!mounted.current || cancelled.current) return;
        setRecording(false);
        const extension = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
        onFileRef.current(new File(chunks, `recording.${extension}`, { type: mimeType }));
      };
      setSeconds(0);
      setRecording(true);
      recordingInstance.start(250);
      const started = Date.now();
      timer.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - started) / 1000);
        setSeconds(elapsed);
        if (elapsed >= 59) stop();
      }, 250);
    } catch (error) {
      stream.current?.getTracks().forEach(track => track.stop());
      if (mounted.current) onErrorRef.current(error.name === "NotAllowedError" ? "Microphone permission was denied. Allow it in your browser or upload an audio file." : (error.message || "Microphone is unavailable."));
    } finally { if (mounted.current) setRequesting(false); }
  }

  function cancel() { cancelled.current = true; stop(); }
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; cancelled.current = true; stop(); };
  }, []);
  return { recording, seconds, requesting, start, stop, cancel };
}
