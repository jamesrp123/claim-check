// Runs Whisper on this computer with Transformers.js (ONNX Runtime, WebAssembly).
// The model is downloaded once from Hugging Face and cached by the browser; audio never leaves the machine.
import { pipeline, env } from '../../vendor/transformers/transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('../../vendor/transformers/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;

let asr = null;
let loadedModel = '';

self.onmessage = async ({ data }) => {
  const { audio, model = 'Xenova/whisper-base.en' } = data;
  try {
    if (!asr || loadedModel !== model) {
      asr = await pipeline('automatic-speech-recognition', model, {
        dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
        device: 'wasm',
        progress_callback: (p) => self.postMessage({ type: 'progress', p })
      });
      loadedModel = model;
    }
    self.postMessage({ type: 'status', text: 'Transcribing…' });
    const out = await asr(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
    self.postMessage({ type: 'done', text: out.text, chunks: (out.chunks || []).map((c) => ({ start: c.timestamp[0], end: c.timestamp[1], text: c.text.trim() })) });
  } catch (e) {
    self.postMessage({ type: 'error', error: String(e?.message || e) });
  }
};
