/* JASA · «Рамка вокруг живого фото» (выпуск 24, уточнение Александра 08.12 21:00: «берём живую фото, она остаётся как оригинал,
   а ИИ помогает сделать рамку»). Фото человека кладётся поверх как есть — его пиксели никуда не отправляются и не перерисовываются,
   только уменьшаются под макет. Вокруг: фон (однотонный бесплатно или от художника — без людей и без букв, 12 кр), заголовок,
   плашка с названием и подпись внизу — набраны шрифтом здесь, поэтому в буквах нет ошибок. Знак бренда — только файлом из бренда.
   Подключается после app.js; открывается кнопкой «Оформить в рамку» в посте по своему фото. Классы — с приставкой ra-. */
(function () {
  'use strict';
  const J = window.JASA; if (!J) return;
  const { esc, $, $$, arr, toast, bsheet, bsHead, store, api, spend, absUrl } = J;
  const S = J.S;
  const W = 1080, H = 1350;
  // цвет: [фон, текст, акцент, плашка]
  const CVETA = {
    sinij: ['#4FA3F7', '#FFFFFF', '#FFE04A', '#E8459A'], korall: ['#FF6B4A', '#FFF8F0', '#15192A', '#FFE04A'],
    myata: ['#5FD6B4', '#15192A', '#FFFFFF', '#FF6B4A'], zheltyj: ['#FFD23F', '#15192A', '#E8459A', '#15192A'],
    fioletovyj: ['#7B5CFA', '#FFFFFF', '#FFE04A', '#5FD6B4'], rozovyj: ['#FF8FC7', '#15192A', '#FFFFFF', '#4FA3F7'],
    noch: ['#15192A', '#FFFFFF', '#FF6B4A', '#5FD6B4'],
  };
  const MAKETY = [['plashka', 'Плашка'], ['polaroid', 'Полароид'], ['zhurnal', 'Журнал']];
  const STIL_FONA = { plashka: 'uzor', polaroid: 'bumaga', zhurnal: 'svet' };   // какой фон просить у художника под макет
  const SHRIFT = '"Fira Sans Extra Condensed", "Geologica", sans-serif';   // узкий жирный с казахскими буквами — как заголовки JASA
  const SHRIFT2 = '"Geologica", "Onest", sans-serif';
  const cenaFona = () => (S.ceny && S.ceny.foto && S.ceny.foto.fon) || 0;
  const chist = (v, n) => String(v == null ? '' : v).replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

  function stil() {
    if ($('#ra-style')) return;
    const s = document.createElement('style'); s.id = 'ra-style';
    s.textContent = `.ra-prev{display:block;width:100%;max-width:360px;height:auto;margin:0 auto;border-radius:14px;background:var(--surface-2);aspect-ratio:4/5}
.ra-tiles{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}
.ra-tile{flex:1 1 0;min-width:0;max-width:96px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:4px;border-radius:12px;border:2px solid transparent;background:none;color:var(--text);font-size:12px}
.ra-tile.on{border-color:var(--accent)}.ra-tile canvas{width:100%;max-width:72px;height:auto;aspect-ratio:4/5;border-radius:8px;display:block}
.ra-cveta{display:flex;gap:8px;flex-wrap:wrap}
.ra-cv{width:34px;height:34px;border-radius:50%;border:2px solid var(--line);padding:0}.ra-cv.on{outline:3px solid var(--accent);outline-offset:2px}
.ra-polya{display:grid;gap:10px}.ra-polya label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted)}
.ra-polya input{font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--ink);min-width:0}
.ra-fon{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ra-sm{font-size:13px;color:var(--dim);line-height:1.4;margin:6px 0 0;max-width:none}
.ra-fotos{display:flex;gap:6px}.ra-fotos button{padding:0;border:2px solid transparent;border-radius:10px;overflow:hidden;background:none}.ra-fotos button.on{border-color:var(--accent)}
.ra-fotos img{display:block;width:48px;height:60px;object-fit:cover}
.ra-two>div{min-width:0}.ra-two input{width:100%;box-sizing:border-box}
@media (min-width:901px){.ra-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:start}}`;
    document.head.appendChild(s);
  }

  function kartinka(url) {
    return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('Фото не открылось')); im.src = absUrl(url); });
  }

  // строки заголовка: самый крупный кегль, при котором текст встаёт в maxStrok строк шириной maxW
  function razlozhit(x, tekst, maxW, maxStrok, ot, doo, ves, shrift) {
    const slova = tekst.split(' ').filter(Boolean); if (!slova.length) return { stroki: [], kegl: doo };
    for (let k = ot; k >= doo; k -= 4) {
      x.font = `${ves} ${k}px ${shrift}`;
      const st = []; let cur = '';
      for (const w of slova) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width <= maxW) cur = t; else { if (cur) st.push(cur); cur = w; } }
      if (cur) st.push(cur);
      if (st.length <= maxStrok && st.every((s) => x.measureText(s).width <= maxW)) return { stroki: st, kegl: k };
    }
    x.font = `${ves} ${doo}px ${shrift}`; return { stroki: [tekst], kegl: doo };
  }
  const FONY = {}, FONY_URL = {};   // оплаченные фоны «стиль|цвет»: картинка и адрес (адрес — чтобы при сбое загрузки не платить второй раз)
  function vpisat(im, bx, by, bw, bh) {   // фото целиком, без обрезки: только масштаб
    const m = Math.min(bw / im.width, bh / im.height); const w = im.width * m, h = im.height * m;
    return { x: bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h };
  }
  function kruglyj(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function podpisVnizu(x, tekst, c, X, Y, poCentru) {
    if (!tekst) return;
    x.font = `500 34px ${SHRIFT2}`; const w = Math.min(x.measureText(tekst).width, W - 160) + 44;
    const x0 = poCentru ? (W - w) / 2 : X;
    kruglyj(x, x0, Y - 30, w, 60, 30); x.lineWidth = 3; x.strokeStyle = c; x.stroke();
    x.fillStyle = c; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(tekst, x0 + 22, Y + 1, W - 180);
  }
  function znak(x, logo, X, Y, r) { if (!logo) return; const v = vpisat(logo, X, Y, r, r); x.drawImage(logo, v.x, v.y, v.w, v.h); }

  function fon(x, d) {
    if (d.fonIm) { const m = Math.max(W / d.fonIm.width, H / d.fonIm.height); const w = d.fonIm.width * m, h = d.fonIm.height * m; x.drawImage(d.fonIm, (W - w) / 2, (H - h) / 2, w, h); }
    else { x.fillStyle = CVETA[d.cvet][0]; x.fillRect(0, 0, W, H); }
  }

  const MAKET = {
    // как в образце: заголовок в три строки, средняя — акцентом; фото по центру; плашка с названием поверх низа фото; подпись внизу
    plashka(x, d) {
      const [, tx, ak, pl] = CVETA[d.cvet];
      const z = razlozhit(x, d.zagolovok.toUpperCase(), W - 160, 3, 112, 60, 800, SHRIFT);
      x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      const lh = z.kegl * 1.0; let y = 90 + z.kegl;
      z.stroki.forEach((s, i) => { x.font = `800 ${z.kegl}px ${SHRIFT}`; x.fillStyle = z.stroki.length > 1 && i === 1 ? ak : tx; /* вторая строка — акцентом, как в образце */ x.fillText(s, W / 2, y, W - 160); y += lh; });
      let k = 96; if (d.nazvanie) { x.font = `800 96px ${SHRIFT}`; while (x.measureText(d.nazvanie).width > W - 260 && k > 48) { k -= 4; x.font = `800 ${k}px ${SHRIFT}`; } }
      const ph = k + 70, ZUB = 30;   /* плашка целиком ПОД фото (зубец не заходит на кадр) и выше знака бренда */
      const top = y - lh + z.kegl * 0.3 + 50, niz = d.nazvanie ? H - 185 - ph - ZUB : H - 150;
      const f = vpisat(d.foto, 70, top, W - 140, niz - top);
      x.save(); x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 30; x.shadowOffsetY = 12; x.drawImage(d.foto, f.x, f.y, f.w, f.h); x.restore();
      if (d.nazvanie) {
        x.font = `800 ${k}px ${SHRIFT}`;
        const pw = Math.min(W - 120, x.measureText(d.nazvanie).width + 140), cy = f.y + f.h + ZUB + ph / 2;
        x.save(); x.translate(W / 2, cy); x.rotate(-0.025);
        x.beginPath(); x.moveTo(-pw / 2, -ph / 2 + 18); x.lineTo(-pw / 4, -ph / 2 + 4); x.lineTo(-pw / 8, -ph / 2 - 22); x.lineTo(pw / 10, -ph / 2 + 6); x.lineTo(pw / 2, -ph / 2 + 14); x.lineTo(pw / 2 - 10, ph / 2); x.lineTo(-pw / 2 + 8, ph / 2 - 6); x.closePath();
        x.fillStyle = pl; x.fill();
        x.fillStyle = pl === ak ? tx : ak; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d.nazvanie, 0, 6, pw - 60);
        x.restore();
      }
      podpisVnizu(x, d.podpis, tx, 70, H - 80, false);
      znak(x, d.logo, W - 170, H - 170, 110);
    },
    // фото в белой карточке с наклоном, заголовок — на нижнем поле карточки, название — плашкой сверху
    polaroid(x, d) {
      const [, tx, ak, pl] = CVETA[d.cvet];
      const kw = 860, pad = 34, niz = 190;
      const maxFh = H - 360 - niz - pad;
      const f0 = vpisat(d.foto, 0, 0, kw - pad * 2, maxFh); const kh = f0.h + pad + niz;
      const cx = W / 2, cy = 190 + kh / 2 + 20;
      x.save(); x.translate(cx, cy); x.rotate(-0.035);
      x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = '#FFFDF8'; x.fillRect(-kw / 2, -kh / 2, kw, kh);
      x.shadowColor = 'transparent'; x.drawImage(d.foto, -f0.w / 2, -kh / 2 + pad, f0.w, f0.h);
      const z = razlozhit(x, d.zagolovok, kw - 80, 2, 64, 38, 700, SHRIFT2);
      x.fillStyle = '#15192A'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const y0 = -kh / 2 + pad + f0.h + niz / 2 - (z.stroki.length - 1) * z.kegl * 0.6;
      z.stroki.forEach((s, i) => { x.font = `700 ${z.kegl}px ${SHRIFT2}`; x.fillText(s, 0, y0 + i * z.kegl * 1.2, kw - 80); });
      x.restore();
      if (d.nazvanie) {
        x.font = `800 64px ${SHRIFT}`; const w = Math.min(W - 140, x.measureText(d.nazvanie).width + 70);
        x.save(); x.translate(80, 70); x.rotate(-0.04); kruglyj(x, 0, 0, w, 96, 48); x.fillStyle = pl; x.fill();
        x.fillStyle = pl === ak ? tx : ak; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(d.nazvanie, 35, 52, w - 70); x.restore();
      }
      podpisVnizu(x, d.podpis, tx, 0, H - 80, true);
      znak(x, d.logo, W - 170, 50, 110);
    },
    // фото сверху крупно, углы не срезаем (фото целиком), ниже — название акцентом и заголовок слева
    zhurnal(x, d) {
      const [, tx, ak] = CVETA[d.cvet];
      const f = vpisat(d.foto, 60, 60, W - 120, 800);
      x.save(); x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 30; x.shadowOffsetY = 12; x.drawImage(d.foto, f.x, f.y, f.w, f.h); x.restore();
      let y = f.y + f.h + 70;
      x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      if (d.nazvanie) { x.font = `700 40px ${SHRIFT2}`; x.fillStyle = ak; x.fillText(d.nazvanie.toUpperCase(), 80, y, W - 160); y += 30; }
      const ost = H - 150 - y;
      const z = razlozhit(x, d.zagolovok, W - 160, 3, Math.min(110, ost / 3.2), 44, 800, SHRIFT);   /* три строки помещаются над подписью и знаком */
      y += z.kegl; z.stroki.forEach((s) => { x.font = `800 ${z.kegl}px ${SHRIFT}`; x.fillStyle = tx; x.fillText(s, 80, y, W - 160); y += z.kegl * 1.02; });
      podpisVnizu(x, d.podpis, tx, 80, H - 80, false);
      znak(x, d.logo, W - 190, H - 180, 110);
    },
  };

  function narisovat(canvas, d, mash) {
    canvas.width = Math.round(W * mash); canvas.height = Math.round(H * mash);
    const x = canvas.getContext('2d'); x.setTransform(mash, 0, 0, mash, 0, 0); x.imageSmoothingQuality = 'high';
    fon(x, d); MAKET[d.maket](x, d);
  }

  async function otkryt(item, gotovo) {
    stil();
    if (!S.me || S.me.guest) { toast('Своё фото — после входа: фото хранятся за вами'); return; }
    const fotos = arr(item.imgItems).filter((x) => x.url && x.svoe && !x.ramka);
    if (!fotos.length) { toast('Сначала добавьте своё фото'); return; }
    const r = item.result || {}; const hooks = arr(r.hooks);
    const bylo = store.get('ramka', {}) || {};
    const d = {
      maket: MAKETY.some((m) => m[0] === bylo.maket) ? bylo.maket : 'plashka', cvet: CVETA[bylo.cvet] ? bylo.cvet : 'sinij', fotoN: 0,
      zagolovok: chist((item.hook != null && hooks[item.hook]) || hooks[0] || r.headline || item.tema, 70),
      nazvanie: chist(S.brandName || (S.brend && S.brend.name) || bylo.nazvanie || '', 30),
      podpis: chist(bylo.podpis || '', 40), foto: null, fonIm: null, logo: null,
    };
    const fony = FONY;   // нарисованные фоны: «стиль|цвет» → картинка; живут до перезагрузки страницы — оплаченный фон не теряется при закрытии листа
    try { await document.fonts.load(`800 80px ${SHRIFT}`); await document.fonts.load(`700 40px ${SHRIFT2}`); } catch (e) { /* шрифт подставится запасной */ }
    try { d.foto = await kartinka(fotos[0].url); } catch (e) { toast(e.message); return; }
    if (item.brand && item.brand.logo && item.brand.logo.url) kartinka(item.brand.logo.url).then((im) => { d.logo = im; risovat(); }).catch(() => {});
    const cena = cenaFona();
    const b = bsheet(`${bsHead('Рамка для фото')}
      <div class="ra-two"><div><canvas class="ra-prev" id="raprev" aria-label="Пост с рамкой"></canvas>
        <p class="ra-sm">Фото не меняем: вокруг него — фон, заголовок и название. Буквы набраны шрифтом, без ошибок.</p></div>
      <div>
        ${fotos.length > 1 ? `<div class="bs-lab">Какое фото</div><div class="ra-fotos">${fotos.map((f, i) => `<button type="button" data-rf="${i}" class="${i ? '' : 'on'}"><img src="${esc(absUrl(f.url))}" alt="" crossorigin="anonymous"></button>`).join('')}</div>` : ''}
        <div class="bs-lab">Макет</div>
        <div class="ra-tiles">${MAKETY.map(([k, n]) => `<button type="button" class="ra-tile ${d.maket === k ? 'on' : ''}" data-rm="${k}" aria-pressed="${d.maket === k}"><canvas></canvas><span>${esc(n)}</span></button>`).join('')}</div>
        <div class="bs-lab">Цвет</div>
        <div class="ra-cveta">${Object.keys(CVETA).map((k) => `<button type="button" class="ra-cv ${d.cvet === k ? 'on' : ''}" data-rc="${k}" style="background:${CVETA[k][0]}" aria-label="${esc(k)}" aria-pressed="${d.cvet === k}" data-no-i18n></button>`).join('')}</div>
        <div class="bs-lab">Надписи</div>
        <div class="ra-polya">
          <label>Заголовок<input type="text" data-rp="zagolovok" maxlength="70" value="${esc(d.zagolovok)}"></label>
          <label>Название на плашке<input type="text" data-rp="nazvanie" maxlength="30" value="${esc(d.nazvanie)}" placeholder="«Арома»"></label>
          <label>Подпись внизу<input type="text" data-rp="podpis" maxlength="40" value="${esc(d.podpis)}" placeholder="@vash_akkaunt или сайт"></label>
        </div>
        <div class="bs-lab">Фон</div>
        <div class="ra-fon"><span class="small muted" id="rafont">Однотонный · бесплатно</span>${cena ? `<button type="button" class="btn sm" id="raai">Фон от ИИ · ${esc(cena)} кр</button>` : ''}</div>
        <p class="ra-sm">Художник рисует только фон — без людей и без надписей. Ваше фото ему не отправляем.</p>
        <button type="button" class="bs-done" id="rago" style="margin-top:14px">Поставить в пост</button>
      </div></div>`);
    const el = b.el; const prev = $('#raprev', el);
    const fonDlya = () => fony[STIL_FONA[d.maket] + '|' + d.cvet] || null;
    function risovat() { if (!prev.isConnected) return; d.fonIm = fonDlya(); narisovat(prev, d, 0.5); const t = $('#rafont', el); if (t) t.textContent = d.fonIm ? 'Фон от ИИ' : 'Однотонный · бесплатно'; }
    function plitki() { $$('.ra-tile', el).forEach((t) => { const k = t.dataset.rm; const c = $('canvas', t); narisovat(c, Object.assign({}, d, { maket: k, fonIm: fony[STIL_FONA[k] + '|' + d.cvet] || null }), 0.0667); }); }
    risovat(); plitki();
    el.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.rp; if (!k) return; d[k] = chist(e.target.value, +e.target.maxLength || 70); risovat(); clearTimeout(el._t); el._t = setTimeout(plitki, 300); });
    el.addEventListener('click', async (e) => {
      const m = e.target.closest('[data-rm]'); if (m) { d.maket = m.dataset.rm; $$('[data-rm]', el).forEach((x) => { x.classList.toggle('on', x === m); x.setAttribute('aria-pressed', String(x === m)); }); risovat(); return; }
      const c = e.target.closest('[data-rc]'); if (c) { d.cvet = c.dataset.rc; $$('[data-rc]', el).forEach((x) => { x.classList.toggle('on', x === c); x.setAttribute('aria-pressed', String(x === c)); }); risovat(); plitki(); return; }
      const rf = e.target.closest('[data-rf]'); if (rf) { const t = d._rf = {}; let im; try { im = await kartinka(fotos[+rf.dataset.rf].url); } catch (er) { toast(er.message); return; } if (d._rf !== t) return; /* пока грузилось, выбрали другое фото */ d.foto = im; d.fi = +rf.dataset.rf; $$('[data-rf]', el).forEach((x) => x.classList.toggle('on', x === rf)); risovat(); plitki(); return; }
      const ai = e.target.closest('#raai');
      if (ai && !ai.disabled) {
        const kl = STIL_FONA[d.maket] + '|' + d.cvet; if (fony[kl]) { risovat(); return; }
        const old = ai.textContent, goBtn = $('#rago', el); ai.disabled = true; goBtn.disabled = true; ai.textContent = 'Рисую фон, около минуты…';
        try {
          if (!FONY_URL[kl]) { const rr = await api('/api/foto/fon', { stil: STIL_FONA[d.maket], cvet: d.cvet, aspect: '4:5' }); spend(rr.kredity, rr.ostatok); FONY_URL[kl] = rr.image; }
          fony[kl] = await kartinka(FONY_URL[kl]); risovat(); plitki();   /* фон оплачен один раз; не загрузился — повтор без оплаты */
        } catch (er) { toast(FONY_URL[kl] ? 'Фон готов, но не загрузился — нажмите ещё раз, без оплаты' : (er.message || 'Фон не получился — попробуйте ещё раз')); }
        ai.disabled = false; goBtn.disabled = false; ai.textContent = old; return;
      }
      const go = e.target.closest('#rago');
      if (go && !go.disabled) {
        go.disabled = true; const old = go.textContent; go.textContent = 'Собираю…';
        try {
          const c = document.createElement('canvas'); d.fonIm = fonDlya(); narisovat(c, d, 1);
          const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9)); if (!blob) throw new Error('Фото не сохранилось — попробуйте другое');
          const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('Фото не прочиталось')); fr.readAsDataURL(blob); });
          const ul = !!(fotos[d.fi || 0] && fotos[d.fi || 0].ul);   /* улучшенное фото и в рамке остаётся с отметкой «обработано» */
          const z = await api('/api/foto', Object.assign({ image: { b64, mime: 'image/jpeg' }, pravo: true }, ul ? { uluchsheno: true, detej_net: true } : {}));
          store.set('ramka', { maket: d.maket, cvet: d.cvet, podpis: d.podpis, nazvanie: d.nazvanie });
          b.close(); if (gotovo) gotovo(z.url, z);
        } catch (er) { toast(er.message); go.disabled = false; go.textContent = old; }
      }
    });
  }

  J.ramka = { otkryt, MAKETY, CVETA, narisovat, vpisat };
})();
