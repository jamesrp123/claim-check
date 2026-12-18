// Screen/tab recording with the browser's own picker (getDisplayMedia). The person
// chooses what to share every time; Chrome shows a "sharing" bar while it runs.
export async function startRecording({ onStop } = {}) {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 15 },
    audio: true,                    // tab audio (Chrome: "Also share tab audio")
    selfBrowserSurface: 'exclude',  // don't offer the Claim Check page itself
    surfaceSwitching: 'include',
    systemAudio: 'include'
  });
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1_500_000 } : undefined);
  const parts = [];
  const startedAt = Date.now();
  const label = stream.getVideoTracks()[0]?.label || 'screen';
  const hasAudio = stream.getAudioTracks().length > 0;
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    onStop?.({ blob: new Blob(parts, { type: rec.mimeType || 'video/webm' }), durationMs: Date.now() - startedAt, label, hasAudio });
  };
  // Ending the share from Chrome's own bar also stops the recording.
  stream.getVideoTracks()[0].addEventListener('ended', () => rec.state !== 'inactive' && rec.stop());
  rec.start(1000);
  return { stop: () => rec.state !== 'inactive' && rec.stop(), stream, hasAudio, label };
}

// Whisper expects 16 kHz mono float samples.
export async function decodeToMono16k(blob) {
  const buf = await blob.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const audio = await ctx.decodeAudioData(buf);
  if (audio.numberOfChannels === 1) return new Float32Array(audio.getChannelData(0));
  const a = audio.getChannelData(0), b = audio.getChannelData(1);
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = (a[i] + b[i]) / 2;
  return out;
}

export function grabFrame(video, maxWidth = 720) {
  const scale = Math.min(1, maxWidth / (video.videoWidth || maxWidth));
  const c = document.createElement('canvas');
  c.width = Math.round((video.videoWidth || 640) * scale);
  c.height = Math.round((video.videoHeight || 360) * scale);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

export const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
