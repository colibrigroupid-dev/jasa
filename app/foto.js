/* JASA · «Своё фото» (выпуск 24, 08.12.2026). Свои фото к посту: выбрать до 10, обрезать под 4:5 / 1:1 / 9:16 и наложить
   фильтр — всё в браузере (canvas), бесплатно. На сервер уходит готовый JPEG без EXIF (/api/foto); пост с фото стоит только
   текст. «Фильтр бренда» хранится в карте бренда (/api/brend/filtr) и сам ставится на каждое новое фото — лента выглядит
   одной рукой. Коды фильтров совпадают с brend.FILTRY на сервере (test_foto сверяет).
   Подключается после app.js; наружу — J.foto.vybrat(...). Классы — с приставкой fo-. */
(function () {
  'use strict';
  const J = window.JASA; if (!J) return;
  const { esc, $, $$, arr, api, toast, bsheet, bsHead, S, store } = J;

  // r, g, b — сдвиг каналов (тепло/холод), br — яркость, ct — контраст, sat — насыщенность, fade — приподнятые тени (плёнка),
  // vign — затемнение краёв, gray — чёрно-белое. Сила 0–100 смешивает исходный пиксель с обработанным.
  const FILTRY = {
    net: { n: 'Без фильтра' },
    teplo: { n: 'Тёплый', r: 14, g: 4, b: -14, sat: 1.06, ct: 1.04 },
    svezho: { n: 'Свежий', r: -8, g: 2, b: 12, br: 6, sat: 1.04, ct: 1.02 },
    yarko: { n: 'Сочный', sat: 1.35, ct: 1.12, br: 2 },
    myagko: { n: 'Мягкий', ct: 0.88, br: 10, sat: 0.92, fade: 18 },
    plenka: { n: 'Плёнка', ct: 0.92, sat: 0.8, fade: 28, r: 8, b: -6, vign: 0.25 },
    vecher: { n: 'Вечер', r: 22, g: 6, b: -18, sat: 1.1, ct: 1.06, br: -6, vign: 0.35 },
    chb: { n: 'Ч/Б', gray: 1, ct: 1.12 },
  };
  // размеры Instagram: лента 1080×1350, квадрат 1080×1080, сторис 1080×1920
  const RAZMERY = { '4:5': [1080, 1350, 'лента'], '1:1': [1080, 1080, 'квадрат'], '9:16': [1080, 1920, 'сторис'] };
  const SILA = 70;
  const V_POSTE = () => +((S.ceny && S.ceny.foto && S.ceny.foto.v_poste) || 10);
  const CENA = () => +((S.ceny && S.ceny.foto && S.ceny.foto.post) || 6);

  function stil() {
    if ($('#fo-style')) return;
    const s = document.createElement('style'); s.id = 'fo-style';
    s.textContent = `#fotobtn[hidden]{display:none}.composer .cmp-act #fotobtn{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border-radius:var(--r-pill);background:var(--surface-2);color:var(--ink);font-weight:600;font-size:var(--fs-small);white-space:nowrap;box-shadow:inset 0 0 0 1.5px var(--accent)}.composer .cmp-act #fotobtn svg{width:20px;height:20px;flex:none}.composer .cmp-act #fotobtn.on{background:var(--accent);color:var(--accent-ink)}.fo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:10px}
.fo-it{position:relative;padding:0;border-radius:12px;overflow:hidden;background:var(--surface-2);aspect-ratio:4/5;border:2px solid transparent}
.fo-it img{display:block;width:100%;height:100%;object-fit:cover}
.fo-it.on{border-color:var(--ink)}
.fo-n{position:absolute;top:6px;left:6px;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:var(--ink);color:var(--ink-fg);font:700 12px/22px var(--body);text-align:center}
.fo-it:not(.on) .fo-n{background:rgba(255,255,255,.85);color:#15192A;border:1.5px solid #15192A}
.fo-del{position:absolute;bottom:6px;right:6px;width:28px;height:28px;border-radius:50%;background:rgba(21,25,42,.72);color:#fff;display:grid;place-items:center;font-size:16px;line-height:1}
.fo-add{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;aspect-ratio:4/5;border-radius:12px;border:2px dashed var(--line);color:var(--ink);font-weight:600;font-size:14px;cursor:pointer;text-align:center;padding:6px}
.fo-add small{font-weight:400;color:var(--dim);font-size:12px}
.fo-ram{position:relative;display:flex;justify-content:center;background:var(--surface-2);border-radius:16px;padding:10px;touch-action:none}
.fo-ram canvas{display:block;max-width:100%;max-height:46vh;border-radius:8px;cursor:grab;touch-action:none}
.fo-f{display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}
.fo-f::-webkit-scrollbar{display:none}
.fo-ft{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:4px;padding:0;background:none;color:var(--ink);font-size:12px;font-weight:500}
.fo-ft canvas{width:64px;height:80px;border-radius:10px;border:2px solid transparent;display:block}
.fo-ft.on canvas{border-color:var(--ink)}
.fo-sila{display:flex;align-items:center;gap:10px;margin-top:6px}.fo-sila input{flex:1;min-width:0}
.fo-chk{display:flex;gap:10px;align-items:flex-start;margin-top:12px;font-size:14px;line-height:1.35;color:var(--ink)}
.fo-chk input{margin-top:2px;width:20px;height:20px;flex:0 0 auto}
.fo-pravo{padding:10px 12px;border-radius:12px;background:var(--surface-2)}
.fo-note{font-size:13px;color:var(--dim);line-height:1.4;margin-top:8px}
.fo-pill{display:inline-flex;align-items:center;gap:6px}.fo-pill img{width:22px;height:22px;border-radius:6px;object-fit:cover;margin-left:-4px;border:1.5px solid var(--surface)}`;
    document.head.appendChild(s);
  }

  // ---------- обработка пикселей ----------
  function primenit(img, w, h, kod, sila) {
    const f = FILTRY[kod]; const k = Math.max(0, Math.min(1, (+sila || 0) / 100));
    if (!f || kod === 'net' || !k) return;
    const d = img.data, ct = f.ct || 1, sat = f.gray ? 0 : (f.sat == null ? 1 : f.sat), br = f.br || 0, fade = f.fade || 0;
    const dr = (f.r || 0) + br, dg = (f.g || 0) + br, db = (f.b || 0) + br, vign = f.vign || 0, fk = 1 - fade / 255;
    const cx = w / 2, cy = h / 2, r2 = cx * cx + cy * cy;
    for (let y = 0; y < h; y++) {
      const yy = (y - cy) * (y - cy);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4; const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
        let r = (r0 - 128) * ct + 128 + dr, g = (g0 - 128) * ct + 128 + dg, b = (b0 - 128) * ct + 128 + db;
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
        if (fade) { r = fade + r * fk; g = fade + g * fk; b = fade + b * fk; }
        if (vign) { const v = 1 - vign * (((x - cx) * (x - cx) + yy) / r2); r *= v; g *= v; b *= v; }
        d[i] = r0 + (r - r0) * k; d[i + 1] = g0 + (g - g0) * k; d[i + 2] = b0 + (b - b0) * k;   // Uint8ClampedArray сам держит 0–255
      }
    }
  }
  // «Улучшить фото» — мягкая ретушь без модели: свет (уровни), мягче кожа (размытие только по тонам кожи и только
  // на ровных местах — глаза, брови, губы и контуры не трогаем), чёткость остального. Лицо не перерисовываем — оно остаётся своим.
  // ul 0–100; даже на 100 ретушь мягкая: кожа смешивается с размытой не больше чем на 55 %, резкость +45 %.
  function razmyt(src, w, h, r) {   // размытие окном (2r+1)², два прохода — по строкам и по столбцам; src — Float32 яркости по каналам
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1;
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let x = -r; x <= r; x++) s += src[(y * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
      for (let x = 0; x < w; x++) { tmp[(y * w + x) * 3 + c] = s / n; s += src[(y * w + Math.min(w - 1, x + r + 1)) * 3 + c] - src[(y * w + Math.max(0, x - r)) * 3 + c]; }
    }
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let y = -r; y <= r; y++) s += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
      for (let y = 0; y < h; y++) { out[(y * w + x) * 3 + c] = s / n; s += tmp[(Math.min(h - 1, y + r + 1) * w + x) * 3 + c] - tmp[(Math.max(0, y - r) * w + x) * 3 + c]; }
    }
    return out;
  }
  function uluchshit(img, w, h, ul) {
    const k = Math.max(0, Math.min(1, (+ul || 0) / 100)); if (!k || w < 8 || h < 8) return;
    const d = img.data, N = w * h;
    // 1) свет: растягиваем яркость между 1-м и 99-м процентилем, наполовину силы
    const hist = new Uint32Array(256);
    for (let i = 0; i < N; i++) hist[Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2])]++;
    let lo = 0, hi = 255, acc = 0; for (; lo < 255; lo++) { acc += hist[lo]; if (acc > N * 0.01) break; }
    acc = 0; for (; hi > 0; hi--) { acc += hist[hi]; if (acc > N * 0.01) break; }
    const rng = Math.max(160, hi - lo), lk = 0.6 * k;   // тёмный или туманный кадр тянем не больше чем в 1,6 раза — без шума и пересвета
    const src = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { const v = d[i * 4 + c]; src[i * 3 + c] = v + (((v - lo) * 255 / rng) - v) * lk; }
    // 2) кожа и 3) чёткость — от одного размытия; радиус от ширины кадра, чтобы превью и файл выглядели одинаково
    const r = Math.max(1, Math.round(w / 300)), bl = razmyt(src, w, h, r);
    const kozha = 0.55 * k, rez = 0.45 * k;
    for (let i = 0; i < N; i++) {
      const R = src[i * 3], G = src[i * 3 + 1], B = src[i * 3 + 2];
      const Y = 0.299 * R + 0.587 * G + 0.114 * B, Cb = 128 - 0.1687 * R - 0.3313 * G + 0.5 * B, Cr = 128 + 0.5 * R - 0.4187 * G - 0.0813 * B;
      const tonKozhi = Y > 40 && Cb > 77 && Cb < 127 && Cr > 133 && Cr < 173;
      const raz = Math.abs(R - bl[i * 3]) + Math.abs(G - bl[i * 3 + 1]) + Math.abs(B - bl[i * 3 + 2]);   // насколько тут детали
      const m = tonKozhi ? kozha * Math.max(0, 1 - raz / 45) : 0;   // на контурах (глаза, губы) размытие гаснет
      for (let c = 0; c < 3; c++) {
        const v = src[i * 3 + c], b = bl[i * 3 + c];
        d[i * 4 + c] = m > 0 ? v + (b - v) * m : v + (v - b) * rez;
      }
    }
  }
  // кадр под размер: окно обрезки по центру, сдвиг sx/sy (−1…1) — куда человек утащил кадр пальцем
  function okno(iw, ih, razmer, sx, sy) {
    const [tw, th] = RAZMERY[razmer] || RAZMERY['4:5']; const t = tw / th;
    let cw = iw, ch = iw / t; if (ch > ih) { ch = ih; cw = ih * t; }
    const x = (iw - cw) / 2 * (1 + Math.max(-1, Math.min(1, sx || 0))), y = (ih - ch) / 2 * (1 + Math.max(-1, Math.min(1, sy || 0)));
    return { x, y, cw, ch, tw, th };
  }
  function narisovat(canvas, im, n, maxW) {
    const o = okno(im.width, im.height, n.razmer, n.sx, n.sy);
    const w = Math.max(1, Math.round(Math.min(maxW || o.tw, o.tw, o.cw))); const h = Math.max(1, Math.round(w * o.th / o.tw));
    canvas.width = w; canvas.height = h;
    const x = canvas.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    x.drawImage(im, o.x, o.y, o.cw, o.ch, 0, 0, w, h);
    if (n.ul > 0) { const px = x.getImageData(0, 0, w, h); uluchshit(px, w, h, n.ul); x.putImageData(px, 0, 0); }
    if (n.filtr && n.filtr !== 'net' && n.sila > 0) { const px = x.getImageData(0, 0, w, h); primenit(px, w, h, n.filtr, n.sila); x.putImageData(px, 0, 0); }
    return { w, h };
  }
  function otkryt(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file); const im = new Image();
      im.onload = () => { URL.revokeObjectURL(u); res(im); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Фото не открылось — выберите JPEG, PNG или WebP')); };
      im.src = u;
    });
  }
  const vBlob = (c) => new Promise((res) => c.toBlob(res, 'image/jpeg', 0.88));
  const vB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Фото не прочиталось')); r.readAsDataURL(blob); });
  async function zagruzit(im, n) {
    const c = document.createElement('canvas'); narisovat(c, im, n);
    const blob = await vBlob(c); if (!blob) throw new Error('Фото не сохранилось — попробуйте другое');
    if (blob.size > 3e6) throw new Error('Фото получилось больше 3 МБ — выберите другое');
    const telo = { image: { b64: await vB64(blob), mime: 'image/jpeg' }, pravo: true };
    if (n.ul > 0) { telo.uluchsheno = true; telo.detej_net = true; }   // отметка «обработано» живёт в описи фото
    return api('/api/foto', telo);
  }

  // ---------- фильтр бренда ----------
  let brendF = { id: null, filtr: null, name: '' };
  async function filtrBrenda() {
    if (!S.brandId || !S.useBrend || !S.me || S.me.guest) return null;
    if (brendF.id === S.brandId) return brendF;
    try { const d = await api('/api/brend'); const b = arr(d.brands).find((x) => x.id === S.brandId); brendF = { id: S.brandId, filtr: (b && b.filtr) || null, name: (b && b.name) || S.brandName || '' }; }
    catch (e) { return null; }
    return brendF;
  }
  async function sohranitFiltrBrenda(filtr) {
    const r = await api('/api/brend/filtr', { bid: brendF.id, filtr });
    brendF.filtr = (r.brand && r.brand.filtr) || null;
  }

  // ---------- редактор: обрезка, фильтр, право ----------
  async function redaktor(files, gotovo) {
    stil();
    let ims;   // открываем только первое фото: десять фото по 12 Мп разом не помещаются в память телефона, остальные — по одному при загрузке
    try { ims = [await otkryt(files[0])].concat(files.slice(1).map(() => null)); } catch (e) { toast(e.message); return; }
    const bf = await filtrBrenda();
    const n = { razmer: store.get('fotoRazmer', '4:5'), filtr: (bf && bf.filtr && bf.filtr.kod) || store.get('fotoFiltr', 'net'), sila: (bf && bf.filtr) ? bf.filtr.sila : +store.get('fotoSila', SILA), sx: 0, sy: 0, ul: 0 };   // улучшение не запоминаем: каждый раз — только если человек сам включил
    if (!FILTRY[n.filtr]) n.filtr = 'net';
    if (!RAZMERY[n.razmer]) n.razmer = '4:5';
    const esheN = ims.length - 1;
    let otmena = false;
    const b = bsheet(`${bsHead('Обрезка и фильтр')}
      <div class="fo-ram"><canvas id="foprev" aria-label="Фото после обрезки и фильтра"></canvas></div>
      <p class="fo-note">Потяните фото, чтобы выбрать, какая часть попадёт в кадр.${esheN ? ` Ещё ${esheN} фото получат ту же обрезку и фильтр.` : ''}</p>
      <div class="bs-lab">Размер</div>
      <div class="bs-tiles kart">${Object.entries(RAZMERY).map(([k, v]) => `<button type="button" class="bs-tile ${n.razmer === k ? 'on' : ''}" data-fr="${k}">${k}<small>${v[2]}</small></button>`).join('')}</div>
      <details class="bs-more fo-esche" id="foesche"${n.filtr !== 'net' ? ' open' : ''}><summary>Ещё: фильтр и улучшение</summary>
      <div class="bs-lab">Фильтр</div>
      <div class="fo-f" id="fofil">${Object.entries(FILTRY).map(([k, v]) => `<button type="button" class="fo-ft ${n.filtr === k ? 'on' : ''}" data-ff="${k}" aria-pressed="${n.filtr === k}"><canvas width="64" height="80"></canvas><span>${esc(v.n)}</span></button>`).join('')}</div>
      <label class="fo-sila"><span class="small">Сила</span><input type="range" id="fosila" min="0" max="100" step="5" value="${n.sila}" aria-label="Сила фильтра"><b class="small" id="fosilan">${n.sila}</b></label>
      ${bf ? `<label class="fo-chk"><input type="checkbox" id="fobrend" ${bf.filtr ? 'checked' : ''}><span>Фильтр бренда${bf.name ? ' «' + esc(bf.name) + '»' : ''}: ставить его на все новые фото — лента будет в одном стиле</span></label>` : ''}
      <label class="fo-chk"><input type="checkbox" id="foul"><span>Улучшить фото · бесплатно: свет, чёткость, мягче кожа</span></label>
      <div id="foulbox" hidden>
        <label class="fo-sila"><span class="small">Мягко</span><input type="range" id="foulsila" min="10" max="100" step="10" value="50" aria-label="Сила улучшения"><span class="small">Заметнее</span></label>
        <label class="fo-chk"><input type="checkbox" id="fodeti"><span>На фото нет детей — детские фото не улучшаем</span></label>
        <p class="fo-note">Лицо остаётся вашим: меняем только свет, чёткость и мягкость кожи. В посте у фото будет отметка «обработано».</p>
      </div>
      </details>
      <label class="fo-chk fo-pravo"><input type="checkbox" id="fopravo" ${store.get('fotoPravo', 0) ? 'checked' : ''}><span>Фото моё или у меня есть право его публиковать. Люди на фото согласны на публикацию.</span></label>
      <button type="button" class="bs-done" id="fogo">${ims.length > 1 ? 'Добавить ' + ims.length + ' фото' : 'Добавить фото'}</button>`, () => { otmena = true; });
    const cv = $('#foprev', b.el);
    const risovat = () => narisovat(cv, ims[0], n, 720);
    risovat();
    const mini = (() => { const c = document.createElement('canvas'); narisovat(c, ims[0], { razmer: '4:5', sx: 0, sy: 0, filtr: 'net' }, 64); return c; })();
    const plitki = () => $$('.fo-ft', b.el).forEach((t) => { const c = $('canvas', t); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(mini, 0, 0, 64, 80); const px = x.getImageData(0, 0, 64, 80); primenit(px, 64, 80, t.dataset.ff, Math.max(n.sila, 60)); x.putImageData(px, 0, 0); });
    plitki();
    // тянуть кадр пальцем или мышью: сдвиг окна обрезки
    let tyan = null;
    cv.addEventListener('pointerdown', (e) => { tyan = { x: e.clientX, y: e.clientY, sx: n.sx, sy: n.sy }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* старый браузер */ } });
    cv.addEventListener('pointermove', (e) => {
      if (!tyan) return; const r = cv.getBoundingClientRect(); const o = okno(ims[0].width, ims[0].height, n.razmer, 0, 0);
      const zapasX = (ims[0].width - o.cw) / 2, zapasY = (ims[0].height - o.ch) / 2, mash = o.cw / r.width;
      if (zapasX > 0) n.sx = Math.max(-1, Math.min(1, tyan.sx - (e.clientX - tyan.x) * mash / zapasX));
      if (zapasY > 0) n.sy = Math.max(-1, Math.min(1, tyan.sy - (e.clientY - tyan.y) * mash / zapasY));
      risovat();
    });
    const konec = () => { tyan = null; }; cv.addEventListener('pointerup', konec); cv.addEventListener('pointercancel', konec);
    const sila = $('#fosila', b.el);
    sila.addEventListener('input', () => { n.sila = +sila.value; $('#fosilan', b.el).textContent = n.sila; risovat(); });
    sila.addEventListener('change', plitki);
    const ul = $('#foul', b.el), ulSila = $('#foulsila', b.el);
    let kadr = 0; const ulNado = () => { n.ul = ul.checked ? +ulSila.value : 0; $('#foulbox', b.el).hidden = !ul.checked; if (!kadr) kadr = requestAnimationFrame(() => { kadr = 0; risovat(); }); };   // ползунок — не чаще кадра экрана
    ul.addEventListener('change', ulNado); ulSila.addEventListener('input', ulNado);
    b.el.addEventListener('click', async (e) => {
      const fr = e.target.closest('[data-fr]'); if (fr) { n.razmer = fr.dataset.fr; n.sx = 0; n.sy = 0; $$('[data-fr]', b.el).forEach((x) => x.classList.toggle('on', x === fr)); risovat(); return; }
      const ff = e.target.closest('[data-ff]'); if (ff) { n.filtr = ff.dataset.ff; $$('[data-ff]', b.el).forEach((x) => { x.classList.toggle('on', x === ff); x.setAttribute('aria-pressed', String(x === ff)); }); risovat(); return; }
      if (!e.target.closest('#fogo')) return;
      if (!$('#fopravo', b.el).checked) { toast('Отметьте, что у вас есть право на эти фото'); $('#fopravo', b.el).focus(); return; }
      if (n.ul > 0 && !$('#fodeti', b.el).checked) { toast('Отметьте, что на фото нет детей, — или выключите улучшение'); $('#fodeti', b.el).focus(); return; }
      store.set('fotoPravo', 1); store.set('fotoRazmer', n.razmer); store.set('fotoFiltr', n.filtr); store.set('fotoSila', n.sila);
      const btn = $('#fogo', b.el); btn.disabled = true; btn.textContent = 'Загружаю…';
      const nov = [];
      try {
        const fb = $('#fobrend', b.el);
        if (fb && bf) {
          const nado = fb.checked ? { kod: n.filtr, sila: n.sila } : null; const bylo = bf.filtr;
          if (JSON.stringify(nado && nado.kod !== 'net' ? nado : null) !== JSON.stringify(bylo || null)) await sohranitFiltrBrenda(nado || { kod: 'net', sila: 0 });
        }
        for (let i = 0; i < ims.length; i++) {
          if (otmena) return;   // лист закрыли посреди загрузки — не добавляем фото в выбор
          btn.textContent = ims.length > 1 ? `Загружаю ${i + 1} из ${ims.length}…` : 'Загружаю…';
          const im = ims[i] || await otkryt(files[i]);
          nov.push(await zagruzit(im, i === 0 ? n : Object.assign({}, n, { sx: 0, sy: 0 })));
          if (i > 0) ims[i] = null;
        }
        if (otmena) return;
      } catch (er) { toast(er.message); btn.disabled = false; btn.textContent = ims.length > 1 ? 'Добавить ' + ims.length + ' фото' : 'Добавить фото'; if (!nov.length) return; }
      b.close(); gotovo(nov);
    });
  }

  // ---------- выбор фото к посту ----------
  let MOI = null;   // мои фото с сервера: новые первыми
  function vybrat(opts) {
    opts = opts || {};
    stil();
    if (!S.me || S.me.guest) { toast('Своё фото — после входа: фото хранятся за вами'); location.hash = '#/kabinet'; return; }
    const maks = Math.min(+opts.maks || V_POSTE(), V_POSTE());
    let vybor = arr(opts.vybrano).map((x) => x.id).filter(Boolean);
    const b = bsheet(`${bsHead('Своё фото к посту')}
      <p class="small muted">Фото пойдёт в пост как есть, текст напишем по нему. Пост с фото — до ${esc(CENA())} кр, только за текст. Обрезка и фильтры бесплатно.</p>
      <div class="fo-grid" id="fogrid"><label class="fo-add"><input type="file" id="fofile" accept="image/jpeg,image/png,image/webp,image/*" multiple class="hide"><svg class="ic"><use href="#i-plus"/></svg>Добавить фото<small>с телефона или компьютера</small></label></div>
      <p class="fo-note">До ${maks} фото в посте, первое — обложка. Храним ваши последние ${esc((S.ceny && S.ceny.foto && S.ceny.foto.hranim) || 60)} фото.</p>
      <button type="button" class="bs-done" id="fodone">Готово</button>`);
    const draw = () => {
      const g = $('#fogrid', b.el); if (!g) return;
      $$('.fo-it, .fo-wait', g).forEach((x) => x.remove());
      arr(MOI).forEach((f) => {
        const k = vybor.indexOf(f.id);
        g.insertAdjacentHTML('beforeend', `<button type="button" class="fo-it ${k > -1 ? 'on' : ''}" data-fid="${esc(f.id)}" aria-pressed="${k > -1}"><img src="${esc(J.absUrl(f.url))}" alt="" loading="lazy" decoding="async"><span class="fo-n">${k > -1 ? k + 1 : ''}</span><span class="fo-del" data-fdel="${esc(f.id)}" role="button" aria-label="Удалить фото">×</span></button>`);
      });
      const d = $('#fodone', b.el); d.textContent = vybor.length ? `Готово · ${vybor.length} фото` : 'Готово';
    };
    if (MOI) draw();
    else $('#fogrid', b.el).insertAdjacentHTML('beforeend', '<div class="fo-wait working" role="status" style="grid-column:1/-1;display:flex;align-items:center;gap:10px;padding:8px 0"><span class="spin"></span><span>Открываю ваши фото…</span></div>');
    api('/api/foto').then((r) => { MOI = arr(r.items); const est = new Set(MOI.map((x) => x.id)); vybor = vybor.filter((id) => est.has(id)); draw(); }).catch((e) => { toast(e.message); if (!MOI) { MOI = []; draw(); } });
    $('#fofile', b.el).addEventListener('change', (e) => {
      const fs = Array.from(e.target.files || []).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name)); e.target.value = '';
      if (!fs.length) return;
      const mesto = maks - vybor.length; if (mesto <= 0) { toast('В посте уже ' + maks + ' фото'); return; }
      if (fs.length > mesto) toast('Возьму первые ' + mesto + ' — в посте до ' + maks + ' фото');
      redaktor(fs.slice(0, mesto), (nov) => { MOI = nov.concat(arr(MOI)).filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i); nov.forEach((x) => { if (vybor.length < maks && !vybor.includes(x.id)) vybor.push(x.id); }); draw(); });
    });
    b.el.addEventListener('click', async (e) => {
      const dl = e.target.closest('[data-fdel]');
      if (dl) {
        e.stopPropagation(); const id = dl.dataset.fdel;
        const pl = dl.closest('.fo-it'); if (pl && pl.dataset.udal) return;   // это фото уже удаляется: второй тап по крестику ничего не делает
        if (pl) pl.dataset.udal = '1';
        if (!(await J.confirm('Удалить это фото? Из готовых постов оно тоже пропадёт.'))) { if (pl) pl.removeAttribute('data-udal'); return; }
        if (pl) { pl.disabled = true; pl.style.opacity = '.35'; }   // пока удаляется — плитка бледная и не нажимается
        toast('Удаляю фото…');
        try { await api('/api/foto/udalit', { id }); toast('Фото удалено'); MOI = arr(MOI).filter((x) => x.id !== id); vybor = vybor.filter((x) => x !== id); if (arr(S.foto).some((x) => x.id === id)) { S.foto = S.foto.filter((x) => x.id !== id); store.set('foto', S.foto); } draw(); } catch (er) { toast(er.message); if (pl) { pl.disabled = false; pl.style.opacity = ''; pl.removeAttribute('data-udal'); } }
        return;
      }
      const it = e.target.closest('[data-fid]');
      if (it) { const id = it.dataset.fid; const k = vybor.indexOf(id); if (k > -1) vybor.splice(k, 1); else if (vybor.length >= maks) { toast('В посте до ' + maks + ' фото'); return; } else vybor.push(id); draw(); return; }
      if (e.target.closest('#fodone')) { const po = new Map(arr(MOI).map((x) => [x.id, x])); const out = vybor.map((id) => po.get(id)).filter(Boolean).map((x) => ({ id: x.id, url: x.url })); b.close(); if (opts.gotovo) opts.gotovo(out); }
    });
  }

  J.foto = { vybrat, FILTRY, RAZMERY, primenit, okno, uluchshit };
  stil();   // стили сразу: плашка фото в поле «Создать» видна и после перезагрузки
})();
