(function () {
  const CH = { fb: 'Facebook', ig: 'Instagram', tiktok: 'TikTok', rednote: 'Rednote' };
  const NEXT = { pc: 'PC · HyperFrames', mac: 'MacBook · CapCut', ready: 'พร้อมโพสต์', team: 'ใช้ในทีม' };
  const dl = id => `https://drive.google.com/uc?export=download&id=${id}`;
  const view = id => `https://drive.google.com/file/d/${id}/view`;
  const preview = id => `https://drive.google.com/file/d/${id}/preview`;

  const store = {
    get(k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } },
    set(k, v) { try { v ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch (e) {} }
  };
  const key = (date, id, ch) => `chamcha:posted:${date}:${id}:${ch}`;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function todayISO() {
    const d = new Date();
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }
  function thaiDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d));
  }

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
      ta.remove(); return ok;
    }
  }

  function mediaHTML(it) {
    if (it.kind === 'slides') {
      const thumbs = it.thumbs.map((src, i) => {
        const f = it.files[i];
        return `<a class="thumb" href="${dl(f.drive)}" title="ดาวน์โหลดรูปที่ ${i + 1}"><img src="${src}" alt="สไลด์ที่ ${i + 1} ของ ${esc(it.title)}" loading="lazy" width="150"><span>รูปที่ ${i + 1} · ดาวน์โหลด</span></a>`;
      }).join('');
      return `<div class="strip">${thumbs}</div>`;
    }
    if (it.kind === 'video' && it.previewVideo) {
      return `<div class="media"><video class="vid" src="${it.previewVideo}" poster="${it.poster}" controls playsinline preload="none" aria-label="ตัวอย่าง ${esc(it.title)}"></video></div>`;
    }
    if (it.kind === 'video') {
      return `<div class="media"><button class="poster" data-drive="${it.files[0].drive}" aria-label="เล่นตัวอย่าง ${esc(it.title)}"><img src="${it.poster}" alt="" loading="lazy"><span class="play"></span></button></div>`;
    }
    return `<div class="media"><a class="poster square" href="${view(it.files[0].drive)}" target="_blank" rel="noopener"><img src="${it.poster}" alt="${esc(it.title)}" loading="lazy"></a></div>`;
  }

  function itemHTML(day, it, captions) {
    const facts = [it.format, it.lang].filter(Boolean).join(', ');
    const n = it.next ? `<div class="chip ${it.next.device}"><b>${NEXT[it.next.device] || ''}</b><span>${esc(it.next.text)}</span></div>` : '';
    let downloads;
    if (it.kind === 'slides') {
      downloads = `<div class="row"><span class="row-label">ดาวน์โหลดทีละรูป</span>${it.files.map(f => `<a class="dl sm" href="${dl(f.drive)}">รูป ${f.label}</a>`).join('')}<a class="link" href="${it.folder}" target="_blank" rel="noopener">เปิดโฟลเดอร์ ดาวน์โหลดทั้งชุด</a></div>`;
    } else {
      downloads = `<div class="row">${it.files.map(f => `<a class="dl" href="${dl(f.drive)}">${esc(f.label)}${f.size ? ` <small>${f.size}</small>` : ''}</a>`).join('')}</div>`;
    }
    const posted = it.channels.length ? `<div class="row"><span class="row-label">โพสต์แล้วที่ (กดเมื่อโพสต์เสร็จ)</span>${it.channels.map(ch => {
      const on = store.get(key(day.date, it.id, ch));
      return `<button class="posted" aria-pressed="${on}" data-key="${key(day.date, it.id, ch)}" data-day="${day.date}">${CH[ch]}</button>`;
    }).join('')}</div>` : '';
    const caps = it.captions.length ? `<div class="row"><span class="row-label">แคปชั่น</span>${it.captions.filter(c => captions[c]).map(c => `<button class="copy" data-cap="${c}">คัดลอกแคปชั่น ${LABEL[c] || CH[c]}</button>`).join('')}</div>` : '';
    const ord = it.order ? `<p class="order-note"><b>สั่งโดย ${esc(it.order.sender || 'ทีม')}</b>${it.order.text ? ` ${esc(it.order.text)}` : ''}</p>` : '';
    const head = `<h3>${esc(it.title)}</h3><p class="facts">${esc(facts)}</p>${ord}${n}`;
    if (it.kind === 'slides') return `<article class="item wide"><div class="body">${head}${mediaHTML(it)}${downloads}${posted}${caps}</div></article>`;
    return `<article class="item">${mediaHTML(it)}<div class="body">${head}${downloads}${posted}${caps}</div></article>`;
  }

  function dayStats(day) {
    let total = 0, done = 0;
    day.items.forEach(it => it.channels.forEach(ch => { total++; if (store.get(key(day.date, it.id, ch))) done++; }));
    return { total, done };
  }
  function updateStats(date, data) {
    const day = data.days.find(d => d.date === date); if (!day) return;
    const { total, done } = dayStats(day);
    const el = document.querySelector(`[data-stats="${date}"]`);
    if (el) { el.querySelector('.txt').textContent = `โพสต์แล้ว ${done} จาก ${total} ช่องทาง`; el.querySelector('i').style.width = total ? `${(done / total) * 100}%` : '0'; }
  }

  let LABEL = {};
  function render(data) {
    LABEL = data.captionLabels || {};
    const today = todayISO();
    const todayDay = data.days.find(d => d.date === today && d.uploadFolder);
    const daily = (data.uploadFolders || {})[today] || (todayDay ? todayDay.uploadFolder : data.uploadFolder);
    if (daily) document.getElementById('daily-main').href = daily;
    document.getElementById('folder-main').href = data.contentFolder;
    document.getElementById('plan-main').href = data.planDoc;

    const days = [...data.days].sort((a, b) => b.date.localeCompare(a.date));
    document.getElementById('days').innerHTML = days.map(day => {
      const { total, done } = dayStats(day);
      const isToday = day.date === today;
      const up = day.uploadFolder ? `<a class="day-upload" href="${day.uploadFolder}" target="_blank" rel="noopener">อัปโหลดข้อมูลรายวัน</a>` : '';
      return `<section class="day${isToday ? ' today' : ''}" aria-labelledby="h-${day.date}">
        <span class="knot" aria-hidden="true"></span>
        <div class="day-head"><h2 id="h-${day.date}">${thaiDate(day.date)}</h2>${isToday ? '<span class="today-tag">วันนี้</span>' : ''}</div>
        <div class="day-meta"><span>ทำสื่อ ${day.items.length} ชิ้น</span>${total ? `<span class="progress" data-stats="${day.date}"><span class="bar"><i style="width:${(done / total) * 100}%"></i></span><span class="txt">โพสต์แล้ว ${done} จาก ${total} ช่องทาง</span></span>` : ''}${up}</div>
        ${day.note ? `<p class="day-note">${esc(day.note)}</p>` : ''}<div class="items">${day.items.map(it => itemHTML(day, it, data.captions)).join('')}</div>
      </section>`;
    }).join('');

    document.getElementById('days').addEventListener('click', async e => {
      const p = e.target.closest('.posted');
      if (p) {
        const on = p.getAttribute('aria-pressed') !== 'true';
        p.setAttribute('aria-pressed', String(on)); store.set(p.dataset.key, on);
        updateStats(p.dataset.day, data);
        toast(on ? `ติ๊กว่าโพสต์ ${p.textContent.replace('✓', '').trim()} แล้ว` : 'เอาเครื่องหมายออกแล้ว');
        return;
      }
      const c = e.target.closest('.copy');
      if (c) { const ok = await copyText(data.captions[c.dataset.cap]); toast(ok ? `คัดลอกแคปชั่น ${LABEL[c.dataset.cap] || CH[c.dataset.cap]} แล้ว` : 'คัดลอกไม่ได้ ลองกดค้างที่ข้อความแทน'); return; }
      const v = e.target.closest('.poster[data-drive]');
      if (v) {
        const f = document.createElement('iframe');
        f.className = 'frame'; f.src = preview(v.dataset.drive); f.allow = 'autoplay'; f.title = 'ตัวอย่างคลิป';
        v.replaceWith(f);
      }
    });
  }

  fetch('data/days.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(render)
    .catch(() => { document.getElementById('days').innerHTML = '<p class="loading">โหลดรายการสื่อไม่ได้ ลองรีเฟรชหน้านี้อีกครั้ง</p>'; });
})();
