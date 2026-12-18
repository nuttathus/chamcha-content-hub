(function () {
  // Web app URL from Apps Script (Deploy > Web app). Empty = not connected yet.
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbwC8DnQCNRE44KnLLpwqxv8M4i5BrTZwXELH93ORNNdfPvR5CtaipcvvMxLo4tFL7_m/exec';

  const CHUNK = 6 * 1024 * 1024;          // 6 MB per request (also small enough for the nightly run to download)
  const MAX_VIDEO = 150 * 1024 * 1024;
  const MAX_FILES = 40;
  const IMG_MAX_EDGE = 2560;
  const HIST_KEY = 'chamcha:orders';
  const $ = id => document.getElementById(id);

  const form = $('order');
  let photos = [];   // {file, url, id}
  let videos = [];
  let pinNeeded = false;
  let busy = false;
  let resume = null; // {orderId, done: Map(id -> fileIds)} kept if a send fails part way

  // ---------- small helpers ----------
  const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  let toastTimer;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }
  function setErr(name, msg) {
    const el = form.querySelector(`.err[data-for="${name}"]`); if (el) el.textContent = msg || '';
    const input = $(name); if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  async function post(body, tries = 3) {
    let last;
    for (let i = 0; i < tries; i++) {
      try {
        // text/plain keeps this a "simple" request, so the browser sends it to Apps Script without a preflight
        const r = await fetch(ENDPOINT, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
        const j = await r.json();
        if (!j.ok && j.error === 'pin') { const e = new Error('pin'); e.pin = true; throw e; }
        if (!j.ok) throw new Error(j.error || 'ส่งไม่สำเร็จ');
        return j;
      } catch (e) {
        if (e.pin) throw e;
        last = e;
        await new Promise(res => setTimeout(res, 1500 * (i + 1)));
      }
    }
    throw last;
  }

  function readBase64(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(',')[1] || '');
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  // Shrink big photos before sending. Formats the browser cannot open (some HEIC) are sent as they are.
  async function prepPhoto(file) {
    const small = file.size <= 2.5 * 1048576 && /jpe?g|png|webp/i.test(file.type);
    if (small || typeof createImageBitmap !== 'function') return { blob: file, name: file.name, mime: file.type || 'image/jpeg' };
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const s = Math.min(1, IMG_MAX_EDGE / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      if (!blob) throw new Error('encode');
      return { blob, name: file.name.replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg' };
    } catch (e) {
      return { blob: file, name: file.name, mime: file.type || 'application/octet-stream' };
    }
  }

  // ---------- file lists ----------
  let seq = 0;
  function addFiles(list, kind) {
    const arr = kind === 'video' ? videos : photos;
    for (const file of list) {
      if (photos.length + videos.length >= MAX_FILES) { toast(`ส่งได้รอบละไม่เกิน ${MAX_FILES} ไฟล์`); break; }
      const isVid = (file.type || '').startsWith('video/');
      if (kind === 'video' && !isVid) continue;
      if (kind === 'photo' && isVid) { videos.push({ file, url: URL.createObjectURL(file), id: ++seq }); continue; }
      arr.push({ file, url: URL.createObjectURL(file), id: ++seq });
    }
    resume = null;
    setErr('files', '');
    renderFiles();
  }

  function tileHTML(f, kind) {
    const big = kind === 'video' && f.file.size > MAX_VIDEO;
    const media = kind === 'video'
      ? `<video src="${f.url}#t=0.5" muted playsinline preload="metadata"></video>`
      : `<img src="${f.url}" alt="">`;
    return `<li class="tile${kind === 'video' ? ' vid-tile' : ''}${big ? ' too-big' : ''}" data-id="${f.id}">${media}` +
      `<span class="meta"></span><button type="button" class="rm" data-rm="${f.id}" aria-label="เอาไฟล์นี้ออก">×</button>` +
      `<span class="st"><i></i></span></li>`;
  }

  function renderFiles() {
    $('photo-list').innerHTML = photos.map(f => tileHTML(f, 'photo')).join('');
    $('video-list').innerHTML = videos.map(f => tileHTML(f, 'video')).join('');
    // file names go in with textContent, never as markup
    [...photos, ...videos].forEach(f => {
      const li = form.querySelector(`.tile[data-id="${f.id}"]`);
      li.querySelector('.meta').textContent = `${mb(f.file.size)} ${f.file.name}`;
      li.querySelector('img,video').setAttribute('aria-label', f.file.name);
    });
    const total = [...photos, ...videos].reduce((s, f) => s + f.file.size, 0);
    const parts = [];
    if (photos.length) parts.push(`รูป ${photos.length}`);
    if (videos.length) parts.push(`วิดีโอ ${videos.length}`);
    $('tally').textContent = parts.length ? `${parts.join(', ')} รวม ${mb(total)}` : 'ยังไม่ได้เลือกไฟล์';
    const big = videos.filter(f => f.file.size > MAX_VIDEO);
    setErr('files', big.length ? `วิดีโอใหญ่เกิน 150 MB: ${big.map(f => f.file.name).join(', ')} ตัดให้สั้นลงหรือเอาออกก่อนส่ง` : '');
  }

  $('photos').addEventListener('change', e => { addFiles(e.target.files, 'photo'); e.target.value = ''; });
  $('videos').addEventListener('change', e => { addFiles(e.target.files, 'video'); e.target.value = ''; });
  form.addEventListener('click', e => {
    const b = e.target.closest('[data-rm]'); if (!b || busy) return;
    const id = Number(b.dataset.rm);
    [photos, videos].forEach(arr => {
      const i = arr.findIndex(f => f.id === id);
      if (i >= 0) { URL.revokeObjectURL(arr[i].url); arr.splice(i, 1); }
    });
    resume = null;
    renderFiles();
  });

  // ---------- sending ----------
  function values() {
    return {
      sender: $('sender').value.trim(),
      make: (form.querySelector('input[name=make]:checked') || {}).value || 'auto',
      languages: [...form.querySelectorAll('input[name=lang]:checked')].map(i => i.value),
      channels: [...form.querySelectorAll('input[name=ch]:checked')].map(i => i.value),
      details: $('details').value.trim(),
      notes: $('notes').value.trim(),
      caption: $('caption').value.trim()
    };
  }

  function validate(v) {
    let ok = true;
    setErr('sender', ''); setErr('pin', ''); $('form-err').textContent = '';
    if (!v.sender) { setErr('sender', 'ใส่ชื่อคนส่ง จะได้รู้ว่าใครสั่งงานนี้'); ok = false; }
    if (!photos.length && !videos.length) { setErr('files', 'เลือกรูปหรือวิดีโออย่างน้อย 1 ไฟล์'); ok = false; }
    if (videos.some(f => f.file.size > MAX_VIDEO)) ok = false;
    if (pinNeeded && !$('pin').value.trim()) { setErr('pin', 'ใส่รหัสทีม'); ok = false; }
    if (!ok) { const first = form.querySelector('[aria-invalid=true], .err:not(:empty)'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    return ok;
  }

  function progress(done, total, text) {
    const p = $('progress'); p.hidden = false;
    p.querySelector('i').style.width = total ? `${Math.round(done / total * 100)}%` : '0';
    p.querySelector('.txt').textContent = text;
  }
  function tileState(id, frac, ok) {
    const li = form.querySelector(`.tile[data-id="${id}"]`); if (!li) return;
    li.querySelector('.st i').style.width = `${Math.round(frac * 100)}%`;
    if (ok) li.classList.add('ok');
  }

  function lock(on) {
    busy = on;
    $('send').disabled = on;
    $('send').textContent = on ? 'กำลังส่ง…' : (resume ? 'ส่งต่อจากที่ค้าง' : 'ส่งรอบนี้');
    form.querySelectorAll('input,textarea').forEach(el => { el.disabled = on; });
  }

  window.addEventListener('beforeunload', e => { if (busy) { e.preventDefault(); e.returnValue = ''; } });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy || !ENDPOINT) return;
    const v = values();
    if (!validate(v)) return;
    store.set('chamcha:sender', v.sender);
    const pin = $('pin').value.trim();
    if (pin) store.set('chamcha:pin', pin);

    const items = [...photos.map(f => ({ ...f, type: 'image' })), ...videos.map(f => ({ ...f, type: 'video' }))];
    const totalBytes = items.reduce((s, f) => s + f.file.size, 0);
    lock(true);
    try {
      if (!resume) {
        progress(0, 1, 'กำลังเปิดรอบใหม่…');
        const s = await post({ action: 'start', pin, order: v });
        resume = { orderId: s.orderId, done: new Map() };
      }
      let sentBytes = items.filter(f => resume.done.has(f.id)).reduce((s, f) => s + f.file.size, 0);
      for (let n = 0; n < items.length; n++) {
        const it = items[n];
        if (resume.done.has(it.id)) { tileState(it.id, 1, true); continue; }
        progress(sentBytes, totalBytes, `กำลังส่งไฟล์ ${n + 1} จาก ${items.length}`);
        const prepared = it.type === 'image' ? await prepPhoto(it.file) : { blob: it.file, name: it.file.name, mime: it.file.type || 'video/mp4' };
        const total = Math.max(1, Math.ceil(prepared.blob.size / CHUNK));
        const ids = [];
        for (let c = 0; c < total; c++) {
          const data = await readBase64(prepared.blob.slice(c * CHUNK, (c + 1) * CHUNK));
          const r = await post({ action: 'chunk', pin, orderId: resume.orderId, name: `${String(n + 1).padStart(2, '0')}-${prepared.name}`, mime: prepared.mime, index: c, total, data });
          ids.push(r.fileId);
          tileState(it.id, (c + 1) / total);
          progress(sentBytes + it.file.size * (c + 1) / total, totalBytes, `กำลังส่งไฟล์ ${n + 1} จาก ${items.length}`);
        }
        sentBytes += it.file.size;
        resume.done.set(it.id, { name: `${String(n + 1).padStart(2, '0')}-${prepared.name}`, mime: prepared.mime, size: prepared.blob.size, type: it.type, ids });
        tileState(it.id, 1, true);
      }
      progress(totalBytes, totalBytes, 'กำลังบันทึกคำสั่งงาน…');
      const files = items.map(f => resume.done.get(f.id));
      const fin = await post({ action: 'finish', pin, orderId: resume.orderId, order: v, files });
      finished(v, items, fin.folderUrl);
    } catch (err) {
      if (err.pin) {
        pinNeeded = true; $('pin-field').hidden = false;
        setErr('pin', 'รหัสทีมไม่ถูก ลองใส่ใหม่'); $('pin').focus();
        resume = null;
      } else {
        $('form-err').textContent = 'ส่งไม่สำเร็จ อาจเพราะสัญญาณเน็ตหลุด ไฟล์ที่ส่งไปแล้วไม่หาย กด "ส่งต่อจากที่ค้าง" เพื่อส่งที่เหลือ';
      }
      $('progress').hidden = true;
    } finally {
      lock(false);
    }
  });

  function finished(v, items, folderUrl) {
    const nP = items.filter(f => f.type === 'image').length, nV = items.length - nP;
    const hist = store.get(HIST_KEY, []);
    hist.unshift({ at: new Date().toISOString(), sender: v.sender, photos: nP, videos: nV, details: v.details || v.notes, url: folderUrl });
    store.set(HIST_KEY, hist.slice(0, 20));
    renderHistory();

    const what = [nP ? `รูป ${nP}` : '', nV ? `วิดีโอ ${nV}` : ''].filter(Boolean).join(' และ ');
    $('done-text').textContent = `ส่ง${what} พร้อมรายละเอียดเข้า Google Drive แล้ว งานจะขึ้นในคลังสื่อก่อน 08:00 ${new Date().getHours() < 1 ? 'ของเช้าวันนี้' : 'ของวันพรุ่งนี้'}`;
    $('done-folder').href = folderUrl && /^https:\/\//.test(folderUrl) ? folderUrl : '#';
    form.hidden = true; $('done').hidden = false; $('done').focus();
    resume = null;
  }

  $('again').addEventListener('click', () => {
    [...photos, ...videos].forEach(f => URL.revokeObjectURL(f.url));
    photos = []; videos = [];
    ['details', 'notes', 'caption'].forEach(id => { $(id).value = ''; });
    form.querySelector('input[name=make][value=auto]').checked = true;
    renderFiles(); $('progress').hidden = true; $('form-err').textContent = '';
    $('done').hidden = true; form.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  function renderHistory() {
    const hist = store.get(HIST_KEY, []);
    const ol = $('history'); ol.innerHTML = '';
    $('history-empty').hidden = hist.length > 0;
    hist.forEach(h => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      const d = new Date(h.at);
      b.textContent = `${d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. ${h.sender}, ` +
        [h.photos ? `รูป ${h.photos}` : '', h.videos ? `วิดีโอ ${h.videos}` : ''].filter(Boolean).join(' ');
      li.appendChild(b);
      if (h.url && /^https:\/\//.test(h.url)) {
        li.appendChild(document.createTextNode(' '));
        const a = document.createElement('a'); a.href = h.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'ดูไฟล์';
        li.appendChild(a);
      }
      if (h.details) { const s = document.createElement('span'); s.textContent = h.details; li.appendChild(s); }
      ol.appendChild(li);
    });
  }

  ['sender', 'pin'].forEach(id => $(id).addEventListener('input', () => setErr(id, '')));

  // ---------- start ----------
  $('sender').value = store.get('chamcha:sender', '');
  $('pin').value = store.get('chamcha:pin', '');
  renderFiles(); renderHistory();
  if (!ENDPOINT) {
    $('offline').hidden = false; $('send').disabled = true;
  } else {
    fetch(ENDPOINT).then(r => r.json()).then(j => {
      if (j.pin) { pinNeeded = true; $('pin-field').hidden = false; }
    }).catch(() => {});
  }
})();
