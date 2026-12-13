/* JASA · «Шаблоны» (выпуск 24, 08.12.2026): готовый пост по нише — образец картинки и текст с местами под замену
   (название, адрес, цена, дата). Человек меняет поля и ставит своё фото — пост готов бесплатно. «Нарисовать по образцу» — платно, как своя картинка.
   Данные — shablony.json рядом; картинки-образцы — те же idei-*.webp, что в «Идеях» (рисованные, одобренные). Новый шаблон = запись в JSON, код не трогаем.
   Подключается после app.js и foto.js, маршрут #/shablony, виден гостю. Классы — с приставкой sh-. */
(function () {
  'use strict';
  const J = window.JASA; if (!J) return;
  const { esc, $, $$, arr, topbar, toast, bsheet, bsHead, store, api, spend, absUrl } = J;
  const VER = '1';
  const NISHI = [['kofejnya', 'Кофейня'], ['pekarnya', 'Пекарня'], ['barber', 'Барбершоп'], ['salon', 'Салон красоты'], ['studiya', 'Фитнес и йога'], ['magazin', 'Магазин в Instagram'], ['cvety', 'Цветы'], ['ucheba', 'Учебный центр'], ['deti', 'Детский центр'], ['uslugi', 'Услуги и мастера']];
  const ID_RE = /^[a-z0-9\-]{3,60}$/;
  const IMG_RE = /^idei-[a-z0-9\-]{3,60}\.webp$/;
  const POLE_MAX = 120;
  let D = null, filtr = '', filtrPo = null;

  function stil() {
    if ($('#sh-style')) return;
    const s = document.createElement('style'); s.id = 'sh-style';
    s.textContent = `.sh-wrap{max-width:1080px}.sh-chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 16px}
.sh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px}
.mob .sh-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.sh-card{display:flex;flex-direction:column;padding:0;text-align:left;border-radius:18px;background:var(--surface);border:1px solid var(--line-soft);box-shadow:var(--shadow);overflow:hidden;color:var(--text);transition:transform .18s var(--ease)}
.sh-card:hover{transform:translateY(-2px)}
.sh-card img{display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;background:var(--surface-2)}
.sh-cap{display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px;min-width:0}
.sh-cap b{font-weight:600;color:var(--ink);font-size:var(--fs-small);line-height:1.25}
.sh-cap small{color:var(--dim);font-size:12px;line-height:1.35}
.sh-note{margin-top:18px;font-size:var(--fs-small);color:var(--dim);max-width:62ch}
.sh-two{display:flex;flex-direction:column;gap:14px}
.sh-obr{position:relative;width:100%;max-width:300px;margin:0 auto}
.sh-obr img{display:block;width:100%;height:auto;border-radius:16px;aspect-ratio:4/5;object-fit:cover;background:var(--surface-2)}
.sh-obr span{position:absolute;top:8px;left:8px;padding:4px 8px;border-radius:999px;background:rgba(21,25,42,.72);color:#fff;font:600 11px/1 var(--body)}
.sh-fotos{display:flex;gap:6px;flex-wrap:wrap}
.sh-fotos img{width:64px;height:80px;object-fit:cover;border-radius:10px;background:var(--surface-2)}
.sh-polya{display:grid;gap:10px}
.sh-polya label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted)}
.sh-polya input{font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--ink);min-width:0}
.sh-polya input:focus{outline:2px solid var(--accent);outline-offset:1px}
.sh-pv{margin:0;padding:12px 14px;border-radius:14px;background:var(--surface-2);color:var(--ink);font-size:15px;line-height:1.45;white-space:pre-wrap;max-width:none;word-break:break-word}
.sh-pv mark{background:#FFE08A;color:#15192A;border-radius:4px;padding:0 2px}
.sh-pv .sh-tg{display:block;margin-top:10px;color:var(--muted)}
.sh-knopki{display:flex;flex-direction:column;gap:8px}
.sh-knopki .btn{width:100%;justify-content:center}
.sh-sm{font-size:13px;color:var(--dim);line-height:1.4;max-width:none;margin:0}
@media (min-width:901px){.sh-two{display:grid;grid-template-columns:260px 1fr;gap:20px;align-items:start}.sh-obr{margin:0}}`;
    document.head.appendChild(s);
  }

  const kz = () => J.S && J.S.yazyk === 'kz';
  const pole = (o, k) => (kz() && o[k + '_kz']) || o[k] || '';
  const nishaN = (kod) => ((NISHI.find((x) => x[0] === kod) || [])[1] || '');
  const chist = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, POLE_MAX);
  const cenaObrazec = () => (J.S && J.S.ceny && J.S.ceny.kartinka_svoya) || 13;
  const goden = (t) => t && ID_RE.test(String(t.id || '')) && IMG_RE.test(String(t.img || '')) && typeof t.tekst === 'string' && t.tekst.length > 10;

  // Что уже известно о бизнесе: название бренда, адрес/запись/часы из «Фактов» и карты бренда, прошлые ответы в шаблонах.
  function izvestno() {
    const S = J.S || {};
    const fk = Object.assign({}, store.get('fakty', {}) || {}, (S.brandId && S.me && !S.me.guest && S.brandFakty) || {});
    const proshloe = store.get('shablonPolya', {}) || {};
    const o = {};
    Object.keys(proshloe).forEach((k) => { if (/^[a-z]{2,20}$/.test(k)) o[k] = chist(proshloe[k]); });
    ['adres', 'kontakt', 'chasy'].forEach((k) => { if (chist(fk[k])) o[k] = chist(fk[k]); });
    const imya = chist(S.brandName || (S.brend && S.brend.name));
    if (imya) o.nazvanie = imya;
    return o;
  }

  const zaglavnaya = (s) => s.replace(/(^|\n)([ \t]*)([a-zа-яёәғқңөұүһі])/g, (m, a, b, c) => a + b + c.toUpperCase());
  // Подставить значения в текст. Пустое поле — «[уточнить: …]»: экран поста подсветит его и не даст опубликовать, пока не заполнят.
  function sobrat(t, zn, html) {
    const P = (D && D.polya) || {};
    const s = zaglavnaya(String(pole(t, 'tekst')).replace(/\{([a-z]{2,20})\}/g, (m, k) => {
      const v = chist(zn[k]); if (v) return html ? '\u0001' + v + '\u0002' : v;
      const l = (P[k] && (P[k].l || k)) || k;
      return html ? '\u0003' + ((P[k] && pole(P[k], 'l')) || l) + '\u0004' : '[уточнить: ' + l.toLowerCase() + ']';
    }));
    if (!html) return s;
    return esc(s).replace(/\u0001/g, '<b>').replace(/\u0002/g, '</b>').replace(/\u0003([^\u0004]*)\u0004/g, (m, l) => '<mark>' + l + '</mark>');
  }
  const heshtegi = (t) => arr(kz() ? (t.heshtegi_kz || t.heshtegi) : t.heshtegi).map((x) => String(x).replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean).slice(0, 8);

  function kartochka(t, n) {
    return `<button type="button" class="sh-card rv" data-i="${n}"><img src="${esc(t.img)}" alt="" loading="${n < 4 ? 'eager' : 'lazy'}" decoding="async" width="800" height="1000">
      <span class="sh-cap"><b>${kz() ? `<span data-no-i18n>${esc(t.n_kz || t.n)}</span>` : esc(t.n)}</b><small>${esc(nishaN(t.nisha))}</small></span></button>`;
  }

  function risovat() {
    const box = $('#shbox'); if (!box) return;
    const vse = arr(D && D.shablony).filter(goden);
    if (!vse.length) { box.innerHTML = '<p class="muted">Шаблоны скоро появятся. А пока — напишите, что нужно, в «Создать».</p>'; return; }
    const nishi = NISHI.filter((n) => vse.some((t) => t.nisha === n[0]));
    const spisok = vse.filter((t) => !filtr || t.nisha === filtr);
    box.innerHTML = `${nishi.length > 1 ? `<div class="sh-chips"><button type="button" class="chip ${filtr ? '' : 'on'}" data-n="" aria-pressed="${!filtr}">Все · ${vse.length}</button>${nishi.map((n) => `<button type="button" class="chip ${filtr === n[0] ? 'on' : ''}" data-n="${esc(n[0])}" aria-pressed="${filtr === n[0]}">${esc(n[1])}</button>`).join('')}</div>` : ''}
      <div class="sh-grid">${spisok.map((t) => kartochka(t, vse.indexOf(t))).join('')}</div>
      <p class="sh-note">Картинки — образцы: бизнесы вымышленные, совпадения случайны. Созданы в JASA с помощью ИИ.</p>`;
    $$('.rv', box).forEach((n, k) => { n.style.animationDelay = Math.min(k * 60, 600) + 'ms'; });
    box.onclick = (e) => {
      const c = e.target.closest('[data-n]'); if (c) { filtr = c.dataset.n; risovat(); const f = $$('[data-n]', box).find((x) => x.dataset.n === filtr); if (f) f.focus(); return; }
      const k = e.target.closest('[data-i]'); if (k) otkryt(vse[+k.dataset.i]);
    };
  }

  // Готовый пост — в ленту «Создать», как обычный результат: там же правка, копирование, «Отправить себе», публикация.
  function vLentu(t, zn, foto, kartinka, kredity) {
    const S = J.S;
    const vse = sobrat(t, zn, false).split(/\n{2,}/);
    const hook = (vse.shift() || '').trim();
    const nk = t.na_kartinke || {};
    const imgItems = foto.length ? foto.map((f, i) => ({ variant: i + 1, url: f.url, svoe: true })) : (kartinka ? [{ variant: 1, kod: kartinka.kod, url: kartinka.image, svoya: true }] : []);
    const item = { id: Date.now(), tip: 'post', tema: (kz() ? 'Үлгі: ' : 'Шаблон: ') + pole(t, 'n'), yazyk: kz() ? 'kz' : 'ru', state: 'done', shablon: t.id, kredity: kredity || 0, svoe: !!foto.length, imgItems,
      result: { hooks: [hook], text: vse.join('\n\n').trim(), hashtags: heshtegi(t), na_kartinke: { zagolovok: zaglavnaya(sobrat({ tekst: nk.z || '' }, zn, false)), stroka: sobrat({ tekst: nk.s || '' }, zn, false) } } };
    S.feed.push(item); S.feed = S.feed.slice(-20); store.set('feed', S.feed);
    location.hash = '#/sozdat';
    let n = 0; const k = setInterval(() => { const s = document.querySelector('#feed .sheet'); if (s || ++n > 20) { clearInterval(k); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 100);   // новый пост — первым в ленте: показываем его, а не верх экрана
  }

  function otkryt(t) {
    if (!t) return;
    stil();   // 13.12: из «Идей» лист шаблона открывается без захода на экран «Шаблоны» — оформление ставил только тот экран, и форма выходила голой
    const P = (D && D.polya) || {};
    const polya = arr(t.polya).filter((k) => P[k]);
    const zn = izvestno();
    let foto = [];
    const b = bsheet(`${bsHead(esc(pole(t, 'n')))}
      <div class="sh-two"><div><div class="sh-obr"><img src="${esc(t.img)}" alt="" width="800" height="1000"><span>Образец</span></div></div>
      <div>
        <div class="bs-lab">Замените на своё</div>
        <div class="sh-polya">${polya.map((k) => `<label>${kz() ? `<span data-no-i18n>${esc(P[k].l_kz || P[k].l)}</span>` : esc(P[k].l)}<input type="text" data-k="${esc(k)}" maxlength="${POLE_MAX}" autocomplete="off" value="${esc(zn[k] || '')}" placeholder="${esc(pole(P[k], 'ph'))}" data-no-i18n></label>`).join('')}</div>
        <div class="bs-lab">Фото к посту</div>
        <div id="shfoto"></div>
        <div class="bs-lab">Так выйдет</div>
        <p class="sh-pv" id="shpv" data-no-i18n></p>
        <div class="sh-knopki" style="margin-top:14px">
          <button type="button" class="btn accent" id="shgo">Готовый пост · бесплатно</button>
          <button type="button" class="btn" id="shdraw">Нарисовать картинку по образцу · до ${esc(cenaObrazec())} кр</button>
        </div>
        <p class="sh-sm" style="margin-top:10px">Пустые поля подсветятся в тексте — пост не опубликуется, пока их не заполните. Всё можно поправить и потом.</p>
      </div></div>`);
    const el = b.el;
    const chitat = () => { $$('input[data-k]', el).forEach((i) => { zn[i.dataset.k] = chist(i.value); }); };
    const pokazat = () => { const pv = $('#shpv', el); if (pv) pv.innerHTML = sobrat(t, zn, true) + (heshtegi(t).length ? `<span class="sh-tg">${heshtegi(t).map((x) => '#' + esc(x)).join(' ')}</span>` : ''); };
    const fotoBlok = () => {
      const fb = $('#shfoto', el); if (!fb) return;
      fb.innerHTML = foto.length
        ? `<div class="sh-fotos">${foto.map((f) => `<img src="${esc(absUrl(f.url))}" alt="">`).join('')}</div><button type="button" class="btn sm quiet" data-fotovybor style="margin-top:8px">Поменять фото</button>`
        : `<button type="button" class="btn sm" data-fotovybor><svg class="ic" style="width:18px;height:18px"><use href="#i-foto"/></svg>Своё фото · бесплатно</button><p class="sh-sm" style="margin-top:6px">Без фото пост выйдет только текстом — или нарисуем картинку по образцу.</p>`;
      const d = $('#shdraw', el); if (d) d.hidden = !!foto.length;
      const g = $('#shgo', el); if (g) g.textContent = foto.length ? 'Готовый пост с вашим фото · бесплатно' : 'Готовый пост · бесплатно';
    };
    const zapomnit = () => { const o = Object.assign({}, store.get('shablonPolya', {}) || {}); Object.keys(zn).forEach((k) => { if (k !== 'nazvanie' && zn[k] && P[k]) o[k] = zn[k]; }); store.set('shablonPolya', o); };
    el.addEventListener('input', (e) => { if (e.target.matches('input[data-k]')) { chitat(); pokazat(); } });
    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-fotovybor]')) {
        if (!J.foto) { toast('Обновите страницу — раздел фото ещё грузится'); return; }
        J.foto.vybrat({ vybrano: foto, gotovo: (sp) => { foto = arr(sp).slice(0, 10); fotoBlok(); } });
        return;
      }
      if (e.target.closest('#shgo')) { chitat(); zapomnit(); b.close(); vLentu(t, zn, foto, null, 0); return; }
      const d = e.target.closest('#shdraw');
      if (d && !d.disabled) {
        chitat(); zapomnit();
        const S = J.S;
        if (S.me && S.me.guest) { toast('Картинки рисуем после входа — войдите в Кабинете'); return; }
        const nk = t.na_kartinke || {};
        const old = d.textContent; d.disabled = true; d.textContent = 'Рисую, 1–2 минуты…';
        try {
          const r = await api('/api/kartinka_svoya', { opisanie: String(t.kadr || pole(t, 'n')), hudozhnik: 'gpt', aspect: '4:5', shablon: t.img, brand_id: S.useBrend ? (S.brandId || null) : null,
            zagolovok: zaglavnaya(sobrat({ tekst: nk.z || '' }, zn, false)).replace(/\[уточнить[^\]]*\]/g, '').trim(), podzagolovok: sobrat({ tekst: nk.s || '' }, zn, false).replace(/\[уточнить[^\]]*\]/g, '').trim() });
          spend(r.kredity, r.ostatok);
          if (!r.image) throw new Error('Картинка не пришла — кредиты за неё не списаны');
          b.close(); vLentu(t, zn, [], r, r.kredity || 0);
        } catch (err) { d.disabled = false; d.textContent = old; toast(err.message || 'Не получилось нарисовать'); }
      }
    });
    fotoBlok(); pokazat();
  }

  async function screen() {
    stil();
    const main = $('#main');
    main.innerHTML = topbar('Шаблоны') + `<div class="sh-wrap"><section style="max-width:680px;margin-bottom:18px"><h2>Возьмите готовый пост и сделайте своим</h2><p class="muted" style="margin-top:10px">Выберите шаблон, впишите название, цену и адрес, поставьте своё фото — пост готов. Бесплатно.</p></section><div id="shbox"><div class="working"><span class="spin"></span><span>Открываю…</span></div></div></div>`;
    if (!D) {
      try { const r = await fetch('shablony.json?v=' + VER, { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); D = await r.json(); }
      catch (e) { const box = $('#shbox'); if (box) box.innerHTML = '<div class="warn"><b>Шаблоны не открылись.</b> Проверьте связь и обновите страницу.</div>'; return; }
    }
    const moya = J.nishaIdei ? J.nishaIdei() : '';
    if (moya !== filtrPo) { filtrPo = moya; if (moya && arr(D.shablony).some((t) => t.nisha === moya && goden(t))) filtr = moya; }
    risovat();
  }

  J.routes.shablony = screen;
  // открыть шаблон по id или по картинке-образцу (из «Идей»); нет такого — список шаблонов
  J.shablony = { otkryt: (id) => { const go = () => { const t = arr(D && D.shablony).find((x) => (x.id === id || x.img === id) && goden(x)); if (t) otkryt(t); else location.hash = '#/shablony'; }; if (D) go(); else fetch('shablony.json?v=' + VER, { cache: 'no-cache' }).then((r) => r.json()).then((d) => { D = d; go(); }).catch(() => toast('Шаблоны не открылись')); } };
  if ((location.hash || '').replace('#/', '').split('?')[0] === 'shablony') J.route();
})();
