// On-screen text from a recording, read on this computer with Tesseract (WebAssembly).
// The engine and the English model ship inside the extension, so nothing is downloaded
// and no frame leaves the machine.
import { frameChanged } from './recording-leads.js';

const base = new URL('../../vendor/tesseract/', import.meta.url).href;

let workerPromise = null;
async function getWorker(log) {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = (await import('../../vendor/tesseract/tesseract.esm.min.js')).default;
      return createWorker('eng', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base + 'tesseract-core-simd-lstm.wasm.js',
        langPath: base.replace(/\/$/, ''),
        gzip: true,
        cacheMethod: 'none',
        workerBlobURL: false,
        logger: (m) => { if (m.status && m.status !== 'recognizing text') log?.(`OCR: ${m.status}`); }
      });
    })().catch((e) => { workerPromise = null; throw e; });
  }
  return workerPromise;
}

export async function terminateOcr() {
  if (!workerPromise) return;
  try { (await workerPromise).terminate(); } catch {}
  workerPromise = null;
}

const seek = (video, t) => new Promise((resolve) => {
  if (Math.abs(video.currentTime - t) < 0.02) return resolve();
  const done = () => { video.removeEventListener('seeked', done); resolve(); };
  video.addEventListener('seeked', done);
  video.currentTime = t;
  setTimeout(done, 4000);
});

function thumb(video, ctx) {
  ctx.drawImage(video, 0, 0, 96, 54);
  const d = ctx.getImageData(0, 0, 96, 54).data;
  const g = new Uint8Array(96 * 54);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
  return g;
}

/**
 * Sample frames every `every` seconds, skip near-duplicates, OCR the rest.
 * Returns [{t, text, conf}] for frames that had readable text.
 */
export async function scanRecording(video, { every = 1.5, maxFrames = 120, width = 1280, onProgress = () => {}, shouldStop = () => false } = {}) {
  const duration = video.duration && isFinite(video.duration) ? video.duration : 0;
  if (!duration) throw new Error('Video has no duration yet');
  const step = Math.max(every, duration / maxFrames);
  const worker = await getWorker(onProgress);
  const small = Object.assign(document.createElement('canvas'), { width: 96, height: 54 }).getContext('2d', { willReadFrequently: true });
  const big = document.createElement('canvas');
  const scale = Math.min(1, width / (video.videoWidth || width));
  big.width = Math.round((video.videoWidth || width) * scale);
  big.height = Math.round((video.videoHeight || 720) * scale);
  const bctx = big.getContext('2d');
  const out = [];
  let prev = null, lastRead = -Infinity, seenText = new Set();
  const wasPaused = video.paused; video.pause();
  const start = video.currentTime;
  for (let t = 0.2, i = 0; t < duration && !shouldStop(); t += step, i++) {
    await seek(video, t);
    const g = thumb(video, small);
    // Skip only frames that are practically identical to the last one read.
    if (!frameChanged(prev, g, 0.4) && t - lastRead < 6) continue;
    prev = g; lastRead = t;
    bctx.drawImage(video, 0, 0, big.width, big.height);
    onProgress(`Reading on-screen text… ${Math.round((t / duration) * 100)}%`);
    const { data } = await worker.recognize(big, {}, { text: true, blocks: true });
    const allLines = (data.blocks || []).flatMap((b) => (b.paragraphs || []).flatMap((p) => p.lines || []));
    const lines = allLines.filter((l) => l.confidence >= 45).map((l) => l.text.trim()).filter((l) => l.length > 1);
    const text = (lines.length ? lines.join('\n') : (data.confidence >= 55 ? data.text : '')).trim();
    if (!text) continue;
    // Keep only lines not already seen, so a caption on screen for 20 s is read once.
    const fresh = text.split('\n').filter((l) => !seenText.has(l.toLowerCase()));
    fresh.forEach((l) => seenText.add(l.toLowerCase()));
    if (fresh.length) out.push({ t: Math.round(t * 10) / 10, text: fresh.join('\n'), conf: Math.round(data.confidence) });
  }
  await seek(video, start);
  if (!wasPaused) video.play();
  return out;
}
