import { putRecording, getRecording, listRecordings, deleteRecording, updateRecording } from '../lib/recordings.js';
import { startRecording, decodeToMono16k, grabFrame, fmtTime } from '../lib/media.js';
import { analyzeClaims, kbEntry } from '../lib/claims.js';
import { buildCaseFromRecording } from '../lib/case.js';
import { saveCase } from '../lib/store.js';
import { sha256Hex } from '../lib/packet.js';
import { VERDICT_LABELS } from '../lib/claims-kb.js';
import { scanRecording, terminateOcr } from '../lib/ocr.js';
import { extractLeads } from '../lib/recording-leads.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const $ = (id) => document.getElementById(id);
let active = null;

async function bytesHash(blob) {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function saveNew(blob, meta) {
  const rec = {
    id: 'rec_' + Date.now().toString(36),
    createdAt: new Date().toISOString(),
    blob, mime: blob.type, sha256: await bytesHash(blob),
    marks: [], transcript: null, sourceUrl: '', creator: '', ...meta
  };
  await putRecording(rec);
  location.hash = 'rec=' + rec.id;
}

export async function renderRecordList($view) {
  const recs = await listRecordings();
  $view.innerHTML = `
    <section class="card"><h2>Screen recordings</h2>
      <p class="muted">Use this when you can't share or select a post: reels, stories, live video, or anything in an app. Recordings stay on this computer.</p>
      <div class="row">
        <button class="primary" id="r-start">Start recording</button>
        <button id="r-stop" style="display:none" class="danger">Stop recording</button>
        <label class="btn">Import a video (e.g. iPhone screen recording)<input type="file" id="r-file" accept="video/*,audio/*" hidden></label>
        <span id="r-status" class="muted"></span>
      </div>
      <p><small>For sound, choose the <b>Chrome tab</b> that is playing the post and leave <b>Also share tab audio</b> on. A whole window or screen records video only on most Macs.
      On iPhone: use Control Center → Screen Recording (long-press for microphone), then AirDrop the video to this Mac and import it here.</small></p>
    </section>
    <section class="card"><h2>Saved recordings</h2>
      ${recs.length ? `<table>${recs.map((r) => `<tr><td><a href="#rec=${r.id}">${esc(r.creator ? '@' + r.creator.replace(/^@/, '') : r.label)}</a><br><small>${esc(new Date(r.createdAt).toLocaleString())} · ${fmtTime(r.durationMs / 1000)} · ${(r.bytes / 1e6).toFixed(1)} MB · ${r.transcript ? 'transcribed' : 'not transcribed'} · ${r.marks?.length || 0} marked</small></td></tr>`).join('')}</table>` : '<p class="muted">None yet.</p>'}
    </section>`;
  $('r-start').onclick = async () => {
    try {
      active = await startRecording({
        onStop: async ({ blob, durationMs, label, hasAudio }) => {
          $('r-status').textContent = 'Saving…';
          await saveNew(blob, { durationMs, label, hasAudio, source: 'screen' });
          active = null;
        }
      });
      $('r-start').style.display = 'none'; $('r-stop').style.display = '';
      $('r-status').textContent = `Recording "${active.label}"${active.hasAudio ? ' with audio' : ' (no audio)'}. Switch to the post and play it; come back here or use Chrome's "Stop sharing" when done.`;
    } catch (e) {
      $('r-status').textContent = e.name === 'NotAllowedError' ? 'Recording cancelled.' : 'Could not start: ' + e.message;
    }
  };
  $('r-stop').onclick = () => active?.stop();
  $('r-file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $('r-status').textContent = 'Importing…';
    const v = document.createElement('video');
    v.src = URL.createObjectURL(f);
    const durationMs = await new Promise((r) => { v.onloadedmetadata = () => r((v.duration || 0) * 1000); v.onerror = () => r(0); });
    await saveNew(f, { durationMs, label: f.name, hasAudio: true, source: 'import' });
  };
}

// MediaRecorder WebM files have no duration header; force the browser to scan to the end once.
function fixDuration(video) {
  return new Promise((resolve) => {
    video.addEventListener('loadedmetadata', function once() {
      video.removeEventListener('loadedmetadata', once);
      if (video.duration !== Infinity) return resolve();
      video.currentTime = 1e101;
      video.addEventListener('durationchange', function d() { video.removeEventListener('durationchange', d); video.currentTime = 0; resolve(); });
    });
  });
}

const seekAndWait = (video, t) => new Promise((r) => {
  if (Math.abs(video.currentTime - t) < 0.05) return r();
  video.addEventListener('seeked', () => r(), { once: true });
  video.currentTime = t;
});

export async function renderRecording($view, id) {
  let rec = await getRecording(id);
  if (!rec) { $view.innerHTML = '<section class="card">Recording not found. <a href="#record">Back</a></section>'; return; }
  const url = URL.createObjectURL(rec.blob);
  $view.innerHTML = `
    <section class="card">
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(rec.label)}</h2><a href="#record">All recordings</a></div>
      <small>${esc(new Date(rec.createdAt).toLocaleString())} · SHA-256 of video <code>${esc(rec.sha256.slice(0, 16))}…</code> ${rec.hasAudio ? '' : '· <b>no audio track</b>'}</small>
      <video id="v" src="${url}" controls style="width:100%;max-height:520px;background:#000;border-radius:8px;margin-top:.5rem"></video>
      <div class="row" style="margin-top:.5rem">
        <label>Creator <input type="text" id="r-creator" value="${esc(rec.creator)}" placeholder="@handle"></label>
        <label>Post URL (if known) <input type="text" id="r-url" value="${esc(rec.sourceUrl)}" placeholder="https://www.instagram.com/reel/…"></label>
      </div>
    </section>
    <section class="card"><h2>Find sponsors in this recording <small>(automatic)</small></h2>
      <p class="muted">Reads the text on screen in every changed frame (captions, overlays, "Paid partnership" labels, @tags, links, codes) and combines it with the transcript. Runs on this computer; frames are not uploaded. Transcribe first if the person talks about codes or links.</p>
      <div class="row">
        <button class="primary" id="a-run">${rec.leads ? 'Analyze again' : 'Analyze recording'}</button>
        <button id="a-stop" style="display:none">Stop</button>
        <span id="a-status" class="muted"></span>
      </div>
      <div id="leads"></div>
    </section>
    <section class="card"><h2>Mark claims</h2>
      <p class="muted">Pause where a claim is said or shown on screen (including text overlays), then mark it. The frame is saved as evidence.</p>
      <div class="row"><button class="primary" id="m-add">Mark claim at current time</button></div>
      <div id="m-form" style="display:none"><p><textarea id="m-quote" style="min-height:70px" placeholder="Exact words said or shown"></textarea></p><button id="m-save" class="primary">Save mark</button> <button id="m-cancel">Cancel</button></div>
      <div id="marks"></div>
    </section>
    <section class="card"><h2>Transcript</h2>
      <p class="muted">Speech is transcribed on this computer with Whisper. The first run downloads the speech model from Hugging Face; after that it is cached and works offline. Audio is not uploaded.</p>
      <div class="row">
        <label>Model <select id="t-model"><option value="Xenova/whisper-base.en">Whisper base, English (more accurate, ~140 MB once)</option><option value="Xenova/whisper-tiny.en">Whisper tiny, English (faster, ~65 MB once)</option><option value="Xenova/whisper-base">Whisper base, multilingual (~140 MB once)</option></select></label>
        <button id="t-run" ${rec.hasAudio ? '' : 'disabled'}>${rec.transcript ? 'Transcribe again' : 'Transcribe on this computer'}</button>
        <span id="t-status" class="muted"></span>
      </div>
      <div id="transcript"></div>
    </section>
    <section class="card"><h2>Make a case</h2>
      <p class="muted">Creates a case with library matches from the transcript and on-screen text, your marks, and any sponsors found above. Sponsor research then starts automatically on the case (if you have turned research on). You confirm each claim as usual.</p>
      <button class="primary" id="mk-case">Create case and research sponsors</button>
      <button class="danger" id="r-del">Delete recording</button>
    </section>`;
  const video = $('v');
  await fixDuration(video);

  const save = async (patch) => { rec = await updateRecording(rec.id, patch); };
  $('r-creator').onchange = (e) => save({ creator: e.target.value.trim().replace(/^@/, '') });
  $('r-url').onchange = (e) => save({ sourceUrl: e.target.value.trim() });

  const drawMarks = () => {
    $('marks').innerHTML = (rec.marks || []).map((m, i) => `
      <div class="claim row" style="align-items:flex-start">
        <img src="${m.frame}" alt="frame at ${fmtTime(m.at)}" style="width:160px;border-radius:6px;border:1px solid var(--line)">
        <div style="flex:1"><button class="seek" data-t="${m.at}">${fmtTime(m.at)}</button> <blockquote>${esc(m.quote)}</blockquote><button class="m-del" data-i="${i}">Remove</button></div>
      </div>`).join('');
    $('marks').querySelectorAll('.seek').forEach((b) => b.onclick = () => { video.currentTime = +b.dataset.t; });
    $('marks').querySelectorAll('.m-del').forEach((b) => b.onclick = async () => { const marks = rec.marks.slice(); marks.splice(+b.dataset.i, 1); await save({ marks }); drawMarks(); });
  };
  const addMark = async (at, quote) => {
    await seekAndWait(video, at);
    const frame = grabFrame(video);
    await save({ marks: [...(rec.marks || []), { at, quote, frame }].sort((a, b) => a.at - b.at), poster: rec.poster || frame });
    drawMarks();
  };
  drawMarks();
  $('m-add').onclick = () => {
    video.pause();
    const t = video.currentTime;
    const near = (rec.transcript?.chunks || []).filter((c) => c.start <= t + 2 && (c.end ?? c.start + 5) >= t - 4).map((c) => c.text).join(' ');
    $('m-quote').value = near; $('m-form').style.display = ''; $('m-form').dataset.t = t; $('m-quote').focus();
  };
  $('m-cancel').onclick = () => { $('m-form').style.display = 'none'; };
  $('m-save').onclick = async () => {
    const q = $('m-quote').value.trim(); if (!q) return;
    $('m-form').style.display = 'none';
    await addMark(+$('m-form').dataset.t, q);
  };

  const drawTranscript = () => {
    const chunks = rec.transcript?.chunks || [];
    if (!chunks.length) { $('transcript').innerHTML = rec.transcript ? '<p class="muted">No speech found.</p>' : ''; return; }
    const hits = new Map();
    for (const c of chunks) { const m = analyzeClaims(c.text).matches[0]; if (m) hits.set(c, m); }
    $('transcript').innerHTML = `<p><small>${hits.size} line(s) match the evidence library. Click a time to jump there.</small></p><table>${chunks.map((c, i) => {
      const m = hits.get(c); const kb = m && kbEntry(m.kbId);
      return `<tr><td style="width:70px"><button class="seek" data-t="${c.start}">${fmtTime(c.start)}</button></td><td>${m ? `<mark>${esc(c.text)}</mark><br><small>${esc(kb.title)} · suggested <b>${esc(VERDICT_LABELS[m.suggestedVerdict])}</b></small>` : esc(c.text)}</td><td style="width:90px"><button class="as-mark" data-i="${i}">Mark</button></td></tr>`;
    }).join('')}</table>`;
    $('transcript').querySelectorAll('.seek').forEach((b) => b.onclick = () => { video.currentTime = +b.dataset.t; video.play(); });
    $('transcript').querySelectorAll('.as-mark').forEach((b) => b.onclick = () => { const c = chunks[+b.dataset.i]; addMark(c.start, c.text); });
  };
  drawTranscript();

  $('t-run').onclick = async () => {
    const status = $('t-status');
    $('t-run').disabled = true;
    try {
      status.textContent = 'Decoding audio…';
      const audio = await decodeToMono16k(rec.blob);
      const worker = new Worker(new URL('./transcribe-worker.js', import.meta.url), { type: 'module' });
      const files = {};
      const result = await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.type === 'progress' && data.p.status === 'progress') {
            files[data.p.file] = data.p.progress;
            const vals = Object.values(files);
            status.textContent = `Downloading speech model (first time only)… ${Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)}%`;
          } else if (data.type === 'status') status.textContent = data.text;
          else if (data.type === 'done') resolve(data);
          else if (data.type === 'error') reject(new Error(data.error));
        };
        worker.onerror = (e) => reject(new Error(e.message || 'worker failed'));
        worker.postMessage({ audio, model: $('t-model').value }, [audio.buffer]);
      });
      worker.terminate();
      await save({ transcript: { model: $('t-model').value, text: result.text, chunks: result.chunks, at: new Date().toISOString() } });
      status.textContent = 'Done.';
      drawTranscript();
      if (rec.ocr) { await save({ leads: extractLeads({ ocr: rec.ocr.frames, transcript: rec.transcript.chunks, creator: rec.creator }) }); drawLeads(); }
    } catch (e) {
      status.textContent = 'Transcription failed: ' + e.message;
    } finally { $('t-run').disabled = false; }
  };

  const drawLeads = () => {
    const L = rec.leads;
    if (!L) { $('leads').innerHTML = ''; return; }
    const at = (x) => `<button class="seek" data-t="${x.t}">${fmtTime(x.t)}</button> <small>${x.source === 'speech' ? 'said' : 'on screen'}</small>`;
    const rows = [
      ...L.partners.map((p) => [`<b>Paid partnership</b>${p.partner ? ' with @' + esc(p.partner) : ''}`, at(p)]),
      ...(L.sponsoredAd ? [['<b>"Sponsored"</b> ad label', at(L.sponsoredAd)]] : []),
      ...L.codes.map((c) => [`Code <b>${esc(c.code)}</b>: <i>"${esc(c.context)}"</i>`, at(c)]),
      ...L.urls.map((u) => [`<a href="${esc(u.href)}" target="_blank" rel="noopener">${esc(u.href.replace(/^https:\/\//, ''))}</a>${u.network ? ` <small>(${esc(u.network)})</small>` : u.kind === 'link-in-bio' ? ' <small>(link-in-bio page)</small>' : ''}`, at(u)]),
      ...L.handles.map((h) => [`@${esc(h.handle)} <small>seen ${h.count}×</small> <button class="set-creator" data-h="${esc(h.handle)}">This is the creator</button>`, at(h)]),
      ...L.dmKeywords.map((d) => [`Links/codes by DM: <i>"${esc(d.quote)}"</i>`, at(d)]),
      ...(L.linkInBio ? [['Points viewers to the link in bio', at(L.linkInBio)]] : []),
      ...L.credentials.map((c) => [`Credential shown or said: <b>${esc(c.credential)}</b> <i>"${esc(c.quote)}"</i>`, at(c)])
    ];
    $('leads').innerHTML = rows.length
      ? `<p><small>Read ${L.counts.frames} frame(s) with text${L.counts.speechChunks ? ` and ${L.counts.speechChunks} transcript line(s)` : ' (no transcript yet)'}. OCR can misread; check each item against the video.</small></p><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td style="width:150px">${b}</td></tr>`).join('')}</table>`
      : '<p class="muted">No handles, links, codes or sponsor labels were found. Try recording with the caption expanded, or transcribe the audio.</p>';
    $('leads').querySelectorAll('.seek').forEach((b) => b.onclick = () => { video.currentTime = +b.dataset.t; });
    $('leads').querySelectorAll('.set-creator').forEach((b) => b.onclick = async () => {
      $('r-creator').value = b.dataset.h; await save({ creator: b.dataset.h });
      await save({ leads: extractLeads({ ocr: rec.ocr?.frames || [], transcript: rec.transcript?.chunks || [], creator: b.dataset.h }) }); drawLeads();
    });
  };
  drawLeads();
  let stopScan = false;
  $('a-stop').onclick = () => { stopScan = true; };
  $('a-run').onclick = async () => {
    const status = $('a-status');
    $('a-run').disabled = true; $('a-stop').style.display = ''; stopScan = false;
    try {
      const frames = await scanRecording(video, { onProgress: (m) => { status.textContent = m; }, shouldStop: () => stopScan });
      const leads = extractLeads({ ocr: frames, transcript: rec.transcript?.chunks || [], creator: rec.creator });
      await save({ ocr: { frames, at: new Date().toISOString(), engine: 'tesseract.js 7 (eng)' }, leads });
      status.textContent = stopScan ? 'Stopped early; showing what was read.' : 'Done.';
      drawLeads();
    } catch (e) {
      status.textContent = 'Analysis failed: ' + e.message;
    } finally { $('a-run').disabled = false; $('a-stop').style.display = 'none'; terminateOcr(); }
  };

  $('mk-case').onclick = async () => {
    rec = await getRecording(rec.id);
    const c = await buildCaseFromRecording(rec, { sourceUrl: rec.sourceUrl, creator: rec.creator });
    await saveCase(c);
    location.hash = 'case=' + c.id;
  };
  $('r-del').onclick = async (e) => {
    if (!e.target.dataset.armed) { e.target.dataset.armed = 1; e.target.textContent = 'Click again to delete'; return; }
    await deleteRecording(rec.id); location.hash = 'record';
  };
}
