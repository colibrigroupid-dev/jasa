/* JASA · Мультик для Instagram (07.12.2026). Короткий рисованный ролик 10–30 с, вертикальный 9:16 или горизонтальный 16:9.
   Идея и картинки → план → стоп-кадры («да» на съёмку) → съёмка (черновик 480p / чистовой 720p) → готовый ролик.
   Подключается после app.js, экран #/reels. Зависит от window.JASA. Замысел — REELS-PLAN.md. */
(function () {
  'use strict';
  const J = window.JASA; if (!J) return;
  const { api, esc, toast, spend, $, $$, arr, lightbox, S, topbar, loadImg, loadMe, absUrl } = J;
  let L = null;          // /api/reels: цены, длины, список
  let P = null;          // открытый мультик
  let sig = '';          // чтобы опрос перерисовывал только при изменениях
  let novye = [];        // картинки новой формы: {b64, rol, src}
  const sobirayu = {};   // качество → отпечаток, для которого сборка уже запрошена (не просить дважды)
  let ochEkran = null;   // есть ли у человека экран очереди («одно окно»): спрашиваем один раз, ссылка на очередь — только тогда
  const RES = ['480p', '720p'];
  const ROL = { geroj: 'Герой', tovar: 'Товар', logo: 'Логотип', mesto: 'Место', pervyj: 'Первый кадр', poslednij: 'Последний кадр' };
  const RISUNOK = ['geroj', 'pervyj', 'poslednij'];   // сюда фото людей не берём: сервер требует подтверждение «это рисунок»
  const FMT = { '9:16': 'Вертикальный', '16:9': 'Горизонтальный' };
  const gor = (f) => f === '16:9';
  const roli = () => arr(L && L.roli).filter((r) => ROL[r]);
  const STIL = { '3d': '3D', '2d': '2D', plastilin: 'Пластилин' };
  const GOLOS = { bez_slov: 'Без слов', govorit: 'Герой говорит' };
  const KACH = { '480p': 'Черновик', '720p': 'Чистовой' };
  const num = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
  const kr = (n) => `<span>${num(n)} кр</span>`;
  const sek = (n) => `<span>${n} с</span>`;
  const pidOf = () => ((location.hash.split('?')[1] || '').match(/(?:^|&)p=([0-9a-f]{12})/) || [])[1] || null;
  const T = (t) => (window.JASA_I18N ? window.JASA_I18N.t(t) : t);
  const startKey = (pid, r) => 'jasa.rl.start.' + pid + '.' + r;
  const startT = (pid, r) => { try { return +localStorage.getItem(startKey(pid, r)) || 0; } catch (e) { return 0; } };
  const startZapomnit = (pid, r) => { try { localStorage.setItem(startKey(pid, r), String(Date.now())); } catch (e) { /* без памяти — таймера не будет */ } };
  const startZabyt = (pid, r) => { try { localStorage.removeItem(startKey(pid, r)); } catch (e) { /* — */ } };
  const mmss = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  if (!window.__rlTimer) window.__rlTimer = setInterval(() => document.querySelectorAll('[data-rltm]').forEach((e) => { e.textContent = mmss(Date.now() - +e.dataset.rltm); }), 1000);
  const ready = (x) => x && x.status === 'gotovo' && !x.ustarel;
  const idet = (x) => x && x.status === 'idet';
  const uiKz = () => (window.JASA_I18N && window.JASA_I18N.ui === 'kz');
  // системное окно «да/нет» рисует не страница — переводчик узлов его не видит, переводим строку сами
  const ask = (msg) => J.confirm(window.JASA_I18N ? window.JASA_I18N.t(msg) : msg);

  style();

  async function screen() {
    const main = $('#main');
    main.innerHTML = topbar('Мультик', '<a class="btn sm quiet" href="#/reels">Все мультики</a>') + '<div id="rl"><div class="working"><span class="spin"></span><span>Открываю…</span></div></div>';
    try { L = await api('/api/reels'); } catch (e) { $('#rl').innerHTML = `<div class="warn">${esc(e.message)}</div>`; return; }
    const pid = pidOf();
    if (!pid) { P = null; list(); return; }
    try { P = (await api('/api/reels/' + pid)).proekt; } catch (e) { $('#rl').innerHTML = `<div class="warn">${esc(e.message)}</div>`; return; }
    sig = ''; draw(); poll(); uznatOch();
  }
  function uznatOch() {
    if (ochEkran !== null || !J.okno) return;
    ochEkran = false;
    J.okno.priznak().then(() => { ochEkran = J.okno.vkl(); if (ochEkran && P && $('#rl') && !(P.plan && izmeneno())) draw(); }).catch(() => { /* без признака ссылки просто нет */ });
  }

  // ---------- список и новая форма ----------
  function intro() {
    return `<section class="rl-intro"><h2>Мультик для Instagram</h2>
      <p class="muted">Короткий рисованный ролик до 30 секунд: герой, товар и одна мысль. Кадры вы видите до съёмки, а платите только за то, что запускаете сами.</p>
      ${L.zaglushka ? '<p class="warn"><b>Демо-режим:</b> кадры и ролики — примеры, кредиты считаются как настоящие.</p>' : ''}</section>`;
  }

  function list() {
    const box = $('#rl');
    if (L.zakryto) { box.innerHTML = intro() + '<p class="skoro"><b>Скоро.</b> Раздел открывается после первых проб — напишем в Telegram, когда можно будет делать мультики.</p>'; return; }
    if (L.guest) { box.innerHTML = intro() + '<a class="btn accent" href="#/kabinet" style="margin-top:14px">Войти через Telegram</a><p class="dim small" style="margin-top:10px">Мультик хранится за вами — для этого нужен вход.</p>'; return; }
    novye = [];
    const pr = arr(L.proekty);
    box.innerHTML = intro() + `<form class="card rl-form" id="rlf" autocomplete="off"><span class="caps">Новый мультик</span>
      <div class="field"><label for="rli">О чём мультик</label><textarea id="rli" rows="3" maxlength="600" placeholder="Например: кот-бариста показывает новый латте с корицей и зовёт на скидку до пятницы"></textarea>
        <div class="rl-row"><button class="btn sm quiet" type="button" id="rlpom">Помочь с идеей · до ${num(L.ideya_kr || 3)} кр</button></div><div id="rlzam"></div></div>
      <div class="field"><label>Картинки</label><div class="rl-kart" id="rlk"></div>
        <p class="small muted">До 6 картинок: герой, товар, логотип, место, первый или последний кадр. Герой и кадры — рисунки. Героя по фото нарисуем на следующем шаге.</p>
        <p class="small muted">Логотип встанет заставкой в конце ролика файлом как есть — художник его не перерисует.</p></div>
      <div class="field"><label>Формат</label><div class="chips" id="rlfm">${arr(L.formaty).map((v, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-v="${v}"><span>${FMT[v]}</span> <span data-no-i18n>${v}</span></button>`).join('')}</div>
        <p class="small muted" id="rlfmp"></p></div>
      <div class="field"><label>Длина</label><div class="chips" id="rld">${arr(L.dlit).map((v) => `<button type="button" class="chip ${v === 15 ? 'on' : ''}" data-v="${v}">${sek(v)}</button>`).join('')}</div></div>
      <div class="field"><label>Стиль</label><div class="chips" id="rls">${Object.keys(STIL).map((v, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-v="${v}">${STIL[v]}</button>`).join('')}</div></div>
      <div class="field"><label>Язык субтитров</label><div class="chips" id="rly">${[['ru', 'Русский'], ['kz', 'Қазақша']].map(([v, t]) => `<button type="button" class="chip ${(uiKz() ? 'kz' : 'ru') === v ? 'on' : ''}" data-v="${v}" data-no-i18n>${t}</button>`).join('')}</div></div>
      <div class="field"><label>Звук</label><div class="chips" id="rlg">${Object.keys(GOLOS).map((v, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-v="${v}">${GOLOS[v]}</button>`).join('')}</div>
        <p class="small muted" id="rlgp"></p></div>
      <p class="rl-cena" id="rlc"></p>
      <div class="rl-row"><button class="btn accent" type="submit">Начать · бесплатно</button></div></form>` +
      (pr.length ? `<span class="caps rl-moi">Мои мультики</span><div class="rl-list">${pr.map((x) => `<a class="card rl-pr ${gor(x.format) ? 'gor' : ''}" href="#/${x.po_shagam ? 'multik' : 'reels'}?p=${esc(x.id)}">${x.kadr ? `<img src="${esc(absUrl(x.kadr))}" alt="">` : '<span class="rl-pusto"></span>'}<span class="rl-prt"><b data-no-i18n>${esc(x.nazvanie)}</b><span class="small muted">${x.gotov ? `<span>Готов</span> <span data-no-i18n>· ${x.gotov}</span>` : '<span>В работе</span>'} · ${sek(x.dlit)}</span></span></a>`).join('')}</div>` : '');
    const f = $('#rlf');
    drawNovye();
    const val = (id) => ($(id + ' .chip.on', f) || {}).dataset.v;
    const sm = () => {
      const d = val('#rld'), c = L.ceny;
      $('#rlc').innerHTML = `<span>Весь мультик:</span> <span class="rl-nb"><span>черновик</span> ≈ ${kr(c.plan + c.kadry[d] + c.video[d]['480p'])}</span> · <span class="rl-nb"><span>чистовой</span> ≈ ${kr(c.plan + c.kadry[d] + c.video[d]['720p'])}</span>`;
      const kz = val('#rly') === 'kz';
      if (kz && val('#rlg') === 'govorit') { $$('#rlg .chip', f).forEach((x) => x.classList.toggle('on', x.dataset.v === 'bez_slov')); }
      $('#rlfmp').textContent = gor(val('#rlfm')) ? 'Для ленты, YouTube и сайта. В Reels горизонтальный ролик покажут с полосами.' : 'Для Reels, Stories и TikTok — на весь экран телефона.';
      $('#rlgp').textContent = kz ? 'Голос героя пока только по-русски: в казахском ролике — музыка, звуки и субтитры.' : (val('#rlg') === 'govorit' ? 'Герой скажет короткую фразу по-русски. Субтитры всё равно будут.' : 'Музыка и звуки, история — в субтитрах: так ролик понятен и без звука.');
      if (window.JASA_I18N) window.JASA_I18N.sledit();
    };
    ['#rld', '#rls', '#rly', '#rlg', '#rlfm'].forEach((id) => $(id, f).addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (!c) return; $$(id + ' .chip', f).forEach((x) => x.classList.toggle('on', x === c)); sm(); }));
    sm();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('[type=submit]', f); btn.disabled = true;
      try {
        const r = await api('/api/reels/sozdat', { brif: { ideya: $('#rli').value, dlit: +val('#rld'), stil: val('#rls'), golos: val('#rlg'), yazyk: val('#rly'), format: val('#rlfm') || '9:16' },
          kartinki: novye.map((k) => ({ rol: k.rol, risunok: RISUNOK.includes(k.rol), fajl: { b64: k.b64, mime: 'image/jpeg' } })) });
        P = r.proekt; novye = []; location.hash = '#/reels?p=' + P.id;
      } catch (er) { toast(er.message); btn.disabled = false; }
    });
    // «Помочь с идеей»: сценарист переписывает идею под мультик и честно говорит, что не выйдет. Платно, по факту
    $('#rlpom').onclick = async () => {
      const b = $('#rlpom'), t = b.innerHTML, ta = $('#rli');
      if (ta.value.trim().length < 3) { toast('Напишите хотя бы пару слов: что продаёте или о чём хотите рассказать'); ta.focus(); return; }
      b.disabled = true; b.innerHTML = '<span class="spin"></span><span>Думаю…</span>';
      try {
        const r = await api('/api/reels/ideya', { ideya: ta.value, dlit: +val('#rld') });
        if (r.kredity) spend(r.kredity, r.ostatok);
        ta.value = r.ideya;
        $('#rlzam').innerHTML = arr(r.zamechaniya).length ? `<div class="rl-zam"><b>Учтите:</b><ul>${arr(r.zamechaniya).map((z) => `<li data-no-i18n>${esc(z)}</li>`).join('')}</ul></div>` : '';
      } catch (e) { toast(e.message); }
      b.disabled = false; b.innerHTML = t;
      if (window.JASA_I18N) window.JASA_I18N.sledit();
    };
  }

  // картинка с телефона → JPEG до 2048 px (так запрос лёгкий и тип один)
  async function szhat(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImg(url); const c = document.createElement('canvas'); const k = Math.min(1, 2048 / Math.max(im.naturalWidth, im.naturalHeight));
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      const src = c.toDataURL('image/jpeg', 0.88);
      return { b64: src.split(',')[1], src };
    } finally { URL.revokeObjectURL(url); }
  }
  const geroj = () => ask('Это рисунок, а не фото человека? Героя по фото рисует кнопка «Нарисовать по фото».');
  const geroiIdut = () => arr(P && P.geroi_foto).filter((g) => g.status === 'idet');
  const rolSel = (rol, attr) => `<select ${attr} aria-label="Что на картинке">${roli().map((v) => `<option value="${v}" ${v === rol ? 'selected' : ''}>${ROL[v]}</option>`).join('')}</select>`;
  const svobodnaya = (est) => ['tovar', 'logo', 'mesto'].find((r) => !est.includes(r)) || 'tovar';
  const plus = (max, n) => (n < max ? `<label class="rl-plus"><input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden data-add><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg><span>Добавить</span></label>` : '');

  function drawNovye() {
    const box = $('#rlk'); if (!box) return;
    box.innerHTML = novye.map((k, i) => `<div class="rl-k"><img src="${k.src}" alt="">${rolSel(k.rol, `data-rol="${i}"`)}<button type="button" class="rl-x" data-del="${i}" aria-label="Убрать картинку">×</button></div>`).join('') + plus(L.max_kartinok, novye.length);
    const inp = $('[data-add]', box);
    if (inp) inp.onchange = async () => {
      const zanyato = novye.map((k) => k.rol);
      for (const file of Array.from(inp.files).slice(0, L.max_kartinok - novye.length)) {
        try { const k = await szhat(file); k.rol = svobodnaya(zanyato); zanyato.push(k.rol); novye.push(k); } catch (e) { toast('Картинка не открылась — попробуйте другую'); }
      }
      drawNovye();
    };
    $$('[data-rol]', box).forEach((s) => { s.onchange = async () => { const k = novye[+s.dataset.rol]; if (RISUNOK.includes(s.value) && !(await geroj())) { s.value = k.rol; return; } k.rol = s.value; }; });
    $$('[data-del]', box).forEach((b) => { b.onclick = () => { novye.splice(+b.dataset.del, 1); drawNovye(); }; });
    if (window.JASA_I18N) window.JASA_I18N.sledit();
  }

  // ---------- мультик ----------
  async function call(btn, op, body, label) {
    const t = btn ? btn.innerHTML : ''; if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + esc(label || 'Работаю…'); }
    try {
      const r = await api('/api/reels/' + op, Object.assign({ pid: P.id }, body));
      if (r.kredity) spend(r.kredity, r.ostatok);
      if (r.proekt) { const ch = op === 'plan' ? null : chernovik(); P = r.proekt; draw(); vernut(ch); poll(); }
      return r;
    } catch (e) { toast(e.message); if (btn) { btn.disabled = false; btn.innerHTML = t; } return null; }
  }

  function scenaHtml(s) {
    const k = s.kadr, b = P.brif;
    const kadr = idet(k) ? '<div class="rl-ph"><span class="spin"></span><span>Рисую кадр…</span></div>'
      : k.url ? `<img src="${esc(absUrl(k.url))}" alt="Стоп-кадр" data-lb>${k.ustarel ? '<span class="rl-star">Устарел</span>' : ''}`
        : '<div class="rl-ph"><span>Кадра пока нет</span></div>';
    return `<div class="card rl-sc" data-n="${s.n}"><div class="rl-kadr">${kadr}</div><div class="rl-sct">
      <span class="caps"><span>Сцена</span> <span data-no-i18n>${s.n}</span> · ${sek(s.sek)}</span>
      <div class="field"><label for="rlch${s.n}">Что происходит</label><textarea id="rlch${s.n}" rows="3" maxlength="400" data-chto data-no-i18n>${esc(s.chto)}</textarea></div>
      <div class="field"><label>Субтитры</label>${[0, 1, 2].map((i) => `<input maxlength="46" data-titr value="${esc(s.titry[i] || '')}" placeholder="Строка субтитров">`).join('')}</div>
      ${b.golos === 'govorit' ? `<div class="field"><label for="rlre${s.n}">Что говорит герой</label><input id="rlre${s.n}" maxlength="160" data-replika value="${esc(s.replika)}" data-no-i18n></div>` : ''}
      ${k.error ? `<p class="warn small">${esc(k.error)}</p>` : ''}
      ${s.svoj_kadr ? '<p class="small muted">Кадр — ваша картинка: рисовать его не нужно.</p>' : ''}
      ${s.posl_kadr ? '<p class="small muted">Сцена закончится вашей картинкой «Последний кадр».</p>' : ''}
      <div class="rl-row">${idet(k) || (s.svoj_kadr && ready(k)) ? '' : s.svoj_kadr ? `<button class="btn sm quiet" type="button" data-kadr="${s.n}">Поставить ваш кадр · бесплатно</button>`
        : `<button class="btn sm quiet" type="button" data-kadr="${s.n}"><span>${k.url ? 'Перерисовать кадр' : 'Нарисовать кадр'}</span> · ${kr(P.ceny.kadr)}</button>`}${idet(k) ? '' : `<label class="btn sm quiet"><input type="file" accept="image/png,image/jpeg,image/webp" hidden data-svoj="${s.n}"><span>Загрузить свой кадр · бесплатно</span></label>`}</div></div></div>`;
  }

  function kachHtml(r) {
    const sc = P.sceny, sb = P.sborka[r], gotovo = P.video_gotovo[r];
    const snimayu = sc.some((s) => idet(s.video[r])), nado = sc.filter((s) => !ready(s.video[r]));
    const cena = nado.reduce((a, s) => a + s.cena[r], 0);
    const osh = sc.map((s) => s.video[r].error).filter(Boolean)[0] || sb.error;
    let telo;
    if (snimayu) telo = `<div class="rl-prin" role="status"><div class="rl-ph sm"><span class="spin"></span><span>Заказ принят. Снимаю…</span> <span data-no-i18n>${sc.filter((s) => ready(s.video[r])).length}/${sc.length}</span></div><div class="rl-pol"><i></i></div>
      ${startT(P.id, r) ? `<p class="small"><span>Прошло</span> <b data-no-i18n data-rltm="${startT(P.id, r)}">${mmss(Date.now() - startT(P.id, r))}</b></p>` : ''}<p class="small muted">Съёмка идёт несколько минут. Страницу можно закрыть — ролик дождётся вас здесь.</p></div>`;
    else if (gotovo && ready(sb)) telo = `<video src="${esc(absUrl(sb.url))}" controls playsinline preload="metadata"></video>
      <div class="rl-row"><a class="btn sm accent" href="${esc(absUrl(sb.url))}" download="jasa-multik-${r}.mp4">Скачать</a>${r === '720p' ? (P.v_ocheredi ? `<span class="small muted">Черновик поста уже в очереди публикаций</span>${ochEkran ? ' <a class="small" href="#/sozdat?vid=ochered">Открыть очередь</a>' : ''}` : '<button class="btn sm quiet" type="button" data-ochered>В очередь Instagram</button>') : ''}</div>
      ${r === '480p' ? '<p class="small muted">Черновик — чтобы посмотреть и поправить. Для Instagram нужен чистовой: черновик слишком мелкий, приложение покажет его размытым.</p>' : ''}`;
    else if (gotovo) telo = idet(sb) ? '<div class="rl-ph sm"><span class="spin"></span><span>Собираю ролик…</span></div>' : '<div class="rl-row"><button class="btn sm accent" type="button" data-sobrat="' + r + '">Собрать ролик · бесплатно</button></div>';
    else telo = `<div class="rl-row"><button class="btn sm ${r === '720p' ? 'accent' : 'quiet'}" type="button" data-snyat="${r}" ${P.kadry_ok ? '' : 'disabled'}><span>${r === '720p' ? 'Снять чистовой' : 'Снять черновик'}</span> · ${kr(cena)}</button></div>`;
    return `<div class="card rl-kach"><span class="caps"><span>${KACH[r]}</span> <span data-no-i18n>· ${r}</span></span>
      <p class="small muted">${r === '480p' ? 'Дешевле в два с лишним раза: проверить движение и историю.' : gor(P.brif.format) ? 'Для публикации: 1280×720, со звуком и субтитрами.' : 'Для публикации: 720×1280, со звуком и субтитрами.'}</p>
      ${osh && !snimayu ? `<p class="warn small">${esc(osh)}</p>` : ''}${telo}</div>`;
  }

  function draw() {
    const box = $('#rl'); if (!box || !P) return;
    const b = P.brif, sc = arr(P.sceny);
    const risuyu = sc.some((s) => idet(s.kadr)), nado = sc.filter((s) => !ready(s.kadr) && !idet(s.kadr)), nadoKadrov = nado.length;
    const cenaKadrov = nado.reduce((a, s) => a + (s.kadr_cena == null ? P.ceny.kadr : s.kadr_cena), 0);
    box.classList.toggle('rl-gor', gor(b.format));
    const est = P.kartinki.map((x) => x.rol), ktoBylo = ($('#rlkto', box) || {}).value || '', obrazBylo = ($('#rlobraz', box) || {}).value || '';
    box.innerHTML = `<div class="rl-head"><h2 data-no-i18n>${esc(P.nazvanie)}</h2>
        <p class="small muted">${sek(b.dlit)} · <span>${FMT[b.format] || FMT['9:16']}</span> <span data-no-i18n>${esc(b.format || '9:16')}</span> · <span>${STIL[b.stil]}</span> · <span>${GOLOS[b.golos]}</span> · <span>${b.yazyk === 'kz' ? 'Субтитры на казахском' : 'Субтитры на русском'}</span></p>
        <p class="rl-ideya" data-no-i18n>${esc(b.ideya)}</p></div>
      <section class="rl-sec"><span class="caps">Картинки</span><div class="rl-kart" id="rlk2">${P.kartinki.map((k) => `<div class="rl-k"><img src="${esc(absUrl(k.url))}" alt="" data-lb><span class="rl-rol">${k.kto ? `<span data-no-i18n>${esc(k.kto)}</span>` : k.scena ? `<span>Кадр сцены</span> <span data-no-i18n>${k.scena}</span>` : ROL[k.rol]}</span><button type="button" class="rl-x" data-kdel="${esc(k.id)}" aria-label="Убрать картинку">×</button></div>`).join('')}${geroiIdut().map((g) => `<div class="rl-k"><div class="rl-ph sm rl-gi"><span class="spin"></span></div><span class="rl-rol">${g.kto ? `<span data-no-i18n>${esc(g.kto)}</span>` : 'Рисую героя…'}</span></div>`).join('')}${plus(L.max_kartinok, P.kartinki.length + geroiIdut().length)}</div>
        ${P.kartinki.length < L.max_kartinok ? `<label class="rl-nrol"><span>Следующая картинка:</span> ${rolSel(svobodnaya(est), 'id="rlnr"')}</label>` : ''}
        ${L.geroj_kr && !geroiIdut().length && P.kartinki.length < L.max_kartinok ? `<div class="rl-gf"><b>Герой по фото</b>
          <p class="small muted">Нарисуем героя мультика по фото взрослого человека. Фото обработает ИИ-сервис, у нас оно не хранится: остаётся только рисунок.</p>
          <div class="field rl-obr"><label for="rlobraz">Каким нарисовать</label><textarea id="rlobraz" rows="2" maxlength="200" placeholder="Например: в зелёном плаще, с длинными волосами, как эльф"></textarea>
            <p class="small muted">Одежда, причёска, образ, настроение — как вы видите героя. Лицо, возраст и фигура останутся как на фото. Можно не заполнять.</p></div>
          <div class="rl-row"><input id="rlkto" maxlength="40" placeholder="Кто это: имя или «подруга»" aria-label="Кто это">
            <label class="btn sm accent" id="rlgfb"><input type="file" accept="image/png,image/jpeg,image/webp" hidden id="rlgf"><span>Нарисовать по фото</span> · ${kr(L.geroj_kr)}</label></div></div>` : ''}
        ${arr(P.geroi_foto).filter((g) => g.error && g.status === 'oshibka').map((g) => `<p class="warn small">${esc(g.error)}</p>`).join('')}
        <p class="small muted">Новая картинка меняет кадры: их нужно будет перерисовать. Логотип кадры не меняет — он встаёт заставкой в конце ролика.</p></section>
      <section class="rl-sec"><span class="caps">План</span>
        ${P.plan ? `${sc.map(scenaHtml).join('')}
          <div class="rl-row"><button class="btn sm" type="button" id="rlsave">Сохранить правки</button>
            ${nadoKadrov && !risuyu ? `<button class="btn sm accent" type="button" id="rlvse"><span>${nadoKadrov === sc.length ? 'Нарисовать кадры' : 'Дорисовать кадры'}</span> · ${kr(cenaKadrov)}</button>` : ''}
            <button class="btn sm quiet" type="button" id="rlplan">Переписать план · до ${num(P.ceny.plan)} кр</button></div>`
      : `<p class="muted">Сценарист разложит идею на сцены, напишет субтитры и подпись к посту. Всё можно поправить руками.</p>
          <div class="rl-row"><button class="btn accent" type="button" id="rlplan">Написать план · до ${num(P.ceny.plan)} кр</button></div>`}</section>
      ${P.plan ? `<section class="rl-sec"><span class="caps">Съёмка</span>
        ${P.kadry_ok ? '<p class="rl-da">Кадры утверждены — можно снимать.</p>'
      : P.kadry_gotovy ? '<p class="muted">Посмотрите кадры: ролик начнётся с них. Нравятся — скажите «да», и откроется съёмка.</p><div class="rl-row"><button class="btn accent" type="button" id="rlda">Да, кадры нравятся</button></div>'
        : '<p class="muted">Съёмка откроется, когда готовы все кадры и вы сказали им «да».</p>'}
        <div class="rl-2">${RES.map(kachHtml).join('')}</div></section>
      <section class="rl-sec"><span class="caps">Подпись к посту</span>
        <textarea id="rlpod" rows="5" maxlength="1500" data-no-i18n>${esc(P.podpis)}</textarea>
        <input id="rlhes" maxlength="300" value="${esc(P.heshtegi.join(' '))}" aria-label="Хэштеги">
        <div class="rl-row"><button class="btn sm quiet" type="button" id="rlcopy">Скопировать подпись</button>${sc[0] && sc[0].kadr.url ? '<button class="btn sm quiet" type="button" id="rlobl">Скачать обложку</button>' : ''}</div>
        <p class="small muted">Обложка — первый кадр с названием: в сетке профиля виден её центр.</p></section>` : ''}
      <div class="rl-niz"><span class="small muted"><span>Потрачено:</span> ${kr(P.potracheno)}</span><button class="btn sm quiet" type="button" id="rldel">Удалить мультик</button></div>`;
    if (ktoBylo && $('#rlkto', box)) $('#rlkto', box).value = ktoBylo;
    if (obrazBylo && $('#rlobraz', box)) $('#rlobraz', box).value = obrazBylo;   // и пожелание тоже   // набранное имя переживает перерисовку
    bind(box);
    if (window.JASA_I18N) window.JASA_I18N.sledit();
    avtoSborka();
  }

  function pravki() {
    return { sceny: $$('.rl-sc').map((el) => ({ n: +el.dataset.n, chto: $('[data-chto]', el).value, titry: $$('[data-titr]', el).map((i) => i.value.trim()).filter(Boolean),
      replika: ($('[data-replika]', el) || {}).value || '' })), podpis: ($('#rlpod') || {}).value || '', heshtegi: (($('#rlhes') || {}).value || '').split(/\s+/).filter(Boolean) };
  }
  const izmeneno = () => { const p = pravki(); return p.podpis !== P.podpis || p.heshtegi.join(' ') !== P.heshtegi.join(' ') || p.sceny.some((x, i) => { const s = P.sceny[i]; return x.chto !== s.chto || x.titry.join('|') !== s.titry.join('|') || x.replika !== s.replika; }); };
  // набранное, но не сохранённое: экран перерисовывается сам (пришёл кадр, собрался ролик) — текст человека при этом остаётся в полях
  const chernovik = () => (P && P.plan && $('#rl .rl-sc') && izmeneno()) ? { sc: $$('.rl-sc').map((el) => ({ n: el.dataset.n, chto: $('[data-chto]', el).value,
    titry: $$('[data-titr]', el).map((i) => i.value), replika: ($('[data-replika]', el) || {}).value })), pod: ($('#rlpod') || {}).value, hes: ($('#rlhes') || {}).value } : null;
  function vernut(ch) {
    if (!ch) return;
    ch.sc.forEach((x) => {
      const el = $('.rl-sc[data-n="' + x.n + '"]'); if (!el) return;
      const c = $('[data-chto]', el); if (c) c.value = x.chto;
      $$('[data-titr]', el).forEach((i, k) => { if (x.titry[k] != null) i.value = x.titry[k]; });
      const r = $('[data-replika]', el); if (r && x.replika != null) r.value = x.replika;
    });
    const p = $('#rlpod'); if (p && ch.pod != null) p.value = ch.pod;
    const h = $('#rlhes'); if (h && ch.hes != null) h.value = ch.hes;
  }
  // правки, набранные в полях, сохраняются перед любым платным шагом: иначе кадр нарисуется по старому тексту
  async function sohranit(molcha) {
    if (!P.plan || !izmeneno()) return true;
    try { P = (await api('/api/reels/pravka', Object.assign({ pid: P.id }, pravki()))).proekt; if (!molcha) toast('Сохранено'); return true; } catch (e) { toast(e.message); return false; }
  }

  function bind(box) {
    const on = (sel, fn) => { const el = $(sel, box); if (el) el.onclick = () => fn(el); };
    $$('img[data-lb]', box).forEach((im) => { im.onclick = () => lightbox(im.src, im.alt); });
    const inp = $('[data-add]', box);
    const nr = $('#rlnr', box);
    if (nr) nr.onchange = async () => { if (RISUNOK.includes(nr.value) && !(await geroj())) nr.value = svobodnaya(P.kartinki.map((x) => x.rol)); };
    if (inp) inp.onchange = async () => {
      const rol = nr ? nr.value : svobodnaya(P.kartinki.map((x) => x.rol));
      for (const file of Array.from(inp.files).slice(0, RISUNOK.includes(rol) || rol === 'logo' ? 1 : L.max_kartinok - P.kartinki.length)) {
        let k; try { k = await szhat(file); } catch (e) { toast('Картинка не открылась — попробуйте другую'); continue; }
        await call(null, 'kartinka', { rol, risunok: RISUNOK.includes(rol), fajl: { b64: k.b64, mime: 'image/jpeg' } });
      }
    };
    // готовый кадр человека для любой сцены: загрузили — сразу встал в сцену, рисовать и платить не нужно
    $$('[data-svoj]', box).forEach((el) => { el.onchange = async () => {
      const file = el.files[0], n = +el.dataset.svoj; if (!file) return;
      let k = null;
      if (await geroj()) { try { k = await szhat(file); } catch (e) { toast('Картинка не открылась — попробуйте другую'); } }
      el.value = '';
      if (!k || !(await sohranit(true))) return;
      if (await call(null, 'kartinka', { rol: 'pervyj', scena: n, risunok: true, fajl: { b64: k.b64, mime: 'image/jpeg' } })) await call(null, 'kadr', { n });
    }; });
    const gf = $('#rlgf', box);
    if (gf) gf.onchange = async () => {
      const file = gf.files[0]; if (!file) return;
      const kto = $('#rlkto').value.trim();
      const obraz = (($('#rlobraz') || {}).value || '').trim();
      const da = await ask('На фото один взрослый человек, и он согласен стать героем мультика? Детей по фото не рисуем.');
      let k = null;
      if (da) { try { k = await szhat(file); } catch (e) { toast('Картинка не открылась — попробуйте другую'); } }
      gf.value = '';
      if (!k || !(await sohranit(true))) return;
      $('#rlgfb').classList.add('rl-zan');
      if (!(await call(null, 'geroj_foto', Object.assign({ kto, soglasie: true, fajl: { b64: k.b64, mime: 'image/jpeg' } }, obraz ? { obraz } : {})))) { const b = $('#rlgfb'); if (b) b.classList.remove('rl-zan'); }
    };
    $$('[data-kdel]', box).forEach((b) => { b.onclick = () => call(b, 'kartinka_ubrat', { id: b.dataset.kdel }, ''); });
    on('#rlplan', async (b) => { if (P.plan && !(await ask('Переписать план заново? Ваши правки и кадры заменятся новыми.'))) return; call(b, 'plan', {}, 'Пишу план…'); });
    on('#rlsave', async (b) => { b.disabled = true; if (await sohranit()) draw(); else b.disabled = false; });
    on('#rlvse', async (b) => { if (await sohranit(true)) call(b, 'kadr', { n: 'vse' }, 'Рисую…'); });
    $$('[data-kadr]', box).forEach((b) => { b.onclick = async () => { if (await sohranit(true)) call(b, 'kadr', { n: +b.dataset.kadr }, 'Рисую…'); }; });
    on('#rlda', async (b) => { if (await sohranit(true)) { if (!P.kadry_gotovy) { draw(); toast('Текст сцены изменился — перерисуйте её кадр'); return; } call(b, 'utverdit', {}, ''); } });
    $$('[data-snyat]', box).forEach((b) => { b.onclick = async () => {
      const r = b.dataset.snyat, html0 = b.innerHTML, nazad = () => { b.disabled = false; b.innerHTML = html0; };
      b.disabled = true; b.innerHTML = '<span class="spin"></span>' + esc(T('Проверяю…'));       // человек видит: нажатие принято, не «тишина»
      if (!(await sohranit(true))) { nazad(); return; }
      if (!P.kadry_ok) { nazad(); draw(); toast('Текст сцены изменился — перерисуйте её кадр и скажите «да»'); return; }
      let c; try { c = await api('/api/reels/snyat', { pid: P.id, res: r, n: 'vse', get_cost: true }); } catch (e) { nazad(); toast(e.message); return; }
      if (!(await ask((r === '720p' ? 'Снять чистовой ролик? Спишется ' : 'Снять черновик? Спишется ') + num(c.cena) + ' кр. Если съёмка не выйдет, кредиты вернутся.'))) { nazad(); return; }
      startZapomnit(P.id, r);
      const ok = await call(b, 'snyat', { res: r, n: 'vse' }, T('Отправляю заказ…'));
      if (ok) toast(T('Заказ принят: съёмка началась')); else startZabyt(P.id, r);
    }; });
    $$('[data-sobrat]', box).forEach((b) => { b.onclick = () => sobrat(b.dataset.sobrat, b); });
    on('[data-ochered]', async (b) => { const r = await call(b, 'v_ochered', {}, 'Кладу в очередь…'); if (r) toast('Ролик в очереди. Сам он не выйдет: выберите там, куда и когда его выложить'); });
    on('#rlcopy', async () => { await sohranit(true); const t = [P.podpis, P.heshtegi.join(' ')].filter(Boolean).join('\n\n'); try { await navigator.clipboard.writeText(t); toast('Скопировано'); } catch (e) { toast('Не удалось скопировать'); } });
    on('#rlobl', oblozhka);
    on('#rldel', async (b) => { if (!(await ask('Удалить мультик со всеми кадрами и роликами? Вернуть его будет нельзя.'))) return; b.disabled = true; try { await api('/api/reels/udalit', { pid: P.id }); P = null; location.hash = '#/reels'; } catch (e) { toast(e.message); b.disabled = false; } });
  }

  // ---------- субтитры и обложка: рисуем здесь, сервер только накладывает ----------
  // кадр субтитра: 720×1280 у вертикального, 1280×720 у горизонтального (сервер сверяет размер: reels.titr_holst)
  const CW = () => (gor(P && P.brif.format) ? 1280 : 720), CH = () => (gor(P && P.brif.format) ? 720 : 1280);
  const FONT = 'Geologica, Onest, system-ui, sans-serif';
  function cnv(w, h) { const c = document.createElement('canvas'); c.width = w || CW(); c.height = h || CH(); return c; }
  function wrap(g, text, maxW) {
    const words = String(text || '').split(/\s+/); const lines = []; let line = '';
    words.forEach((w) => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line); return lines;
  }
  // субтитр — в безопасной зоне Reels: низ строки не ниже 64 % высоты (нижнюю треть закрывают подпись и кнопки приложения);
  // в горизонтальном полос приложения нет — субтитр внизу, как в кино (низ на 88 %)
  function titr(text) {
    const W = CW(), H = CH();
    const c = cnv(); const g = c.getContext('2d'); g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = wrap(g, text, Math.min(W - 150, 900)), lh = 58, h = lines.length * lh + 30, niz = Math.round(H * (gor(P.brif.format) ? 0.88 : 0.64)), y0 = niz - h;
    const w = Math.min(W - 80, Math.max(...lines.map((l) => g.measureText(l).width)) + 56);
    g.fillStyle = 'rgba(12,16,28,.62)'; g.beginPath(); g.roundRect((W - w) / 2, y0, w, h, 18); g.fill();
    g.fillStyle = '#fff'; lines.forEach((l, i) => g.fillText(l, W / 2, y0 + 15 + lh / 2 + i * lh));
    return c;
  }
  // метку «ИИ» в углу ролика кладёт сервер сам (reels.py: _metka): её нельзя ни забыть, ни подменить
  const b64 = (c) => c.toDataURL('image/png').split(',')[1];
  async function sobrat(r, btn) {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const titry = {}, teksty = {}; P.sceny.forEach((s) => { teksty[s.n] = s.titry; titry[s.n] = s.titry.map((t) => b64(titr(t))); });
    return call(btn || null, 'sobrat', { res: r, titry, teksty }, 'Собираю…');
  }
  // все сцены качества сняты — ролик собирается сам (сборка бесплатная); после ошибки — только по кнопке
  function avtoSborka() {
    RES.forEach((r) => {
      const sb = P.sborka[r]; if (!P.video_gotovo[r] || ready(sb) || idet(sb) || sb.error) return;
      // логотип (заставка) и формат меняют сборку на сервере — значит, и ключ «уже просили собрать» (ревью 08.12)
      const klyuch = P.id + (P.zastavka ? 'z' : '') + (P.brif.format || '') + P.sceny.map((s) => s.video[r].url + '|' + s.titry.join('|')).join('~');
      if (sobirayu[r] === klyuch) return; sobirayu[r] = klyuch; sobrat(r);
    });
  }
  // обложка 1080×1920 (горизонтальный — 1920×1080): первый кадр и название в центре — в сетке профиля виден центр 3:4
  async function oblozhka() {
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const im = await loadImg(absUrl(P.sceny[0].kadr.url)); const W = gor(P.brif.format) ? 1920 : 1080, H = gor(P.brif.format) ? 1080 : 1920; const c = cnv(W, H); const g = c.getContext('2d');
      const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
      const text = (P.oblozhka || P.nazvanie || '').trim();
      if (text) {
        g.font = `800 104px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const lines = wrap(g, text, W - 220).slice(0, 3), lh = 122, y0 = H * (gor(P.brif.format) ? 0.5 : 0.62) - (lines.length * lh) / 2;
        const gr = g.createLinearGradient(0, y0 - 200, 0, y0 + lines.length * lh + 200); gr.addColorStop(0, 'rgba(10,14,26,0)'); gr.addColorStop(0.5, 'rgba(10,14,26,.6)'); gr.addColorStop(1, 'rgba(10,14,26,0)');
        g.fillStyle = gr; g.fillRect(0, y0 - 200, W, lines.length * lh + 400);
        g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 18; g.shadowOffsetY = 4; lines.forEach((l, i) => g.fillText(l, W / 2, y0 + lh / 2 + i * lh));
      }
      const a = document.createElement('a'); a.href = c.toDataURL('image/jpeg', 0.9); a.download = 'jasa-multik-oblozhka.jpg'; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast('Обложка не собралась — попробуйте ещё раз'); }
  }

  // ---------- опрос фоновых задач ----------
  const busy = () => !!P && (geroiIdut().length > 0 || arr(P.sceny).some((s) => idet(s.kadr) || RES.some((r) => idet(s.video[r]))) || RES.some((r) => idet(P.sborka[r])));
  function poll() {
    const token = S.pollToken;
    if (!busy()) return;
    clearTimeout(poll.h);
    poll.h = setTimeout(async function tick() {
      if (token !== S.pollToken || !$('#rl') || !P) return;
      try {
        const pid = P.id; const r = await api('/api/reels/' + pid);
        if (token !== S.pollToken || !P || P.id !== pid || pidOf() !== pid) return;   // человек уже ушёл на другой мультик
        const novyj = JSON.stringify([r.proekt.sceny.map((s) => [s.kadr, s.video]), r.proekt.sborka, r.proekt.kadry_ok, r.proekt.kartinki, r.proekt.geroi_foto]);
        const polya = document.activeElement && document.activeElement.closest && document.activeElement.closest('#rl textarea, #rl input');
        if (novyj !== sig && !(polya && izmeneno())) { const ch = chernovik(); sig = novyj; P = r.proekt; draw(); vernut(ch); } else if (novyj !== sig) { /* человек печатает — не сбиваем, перерисуем следующим кругом */ }
      } catch (e) { /* сеть моргнула — спросим ещё раз */ }
      if (busy()) poll.h = setTimeout(tick, 3000); else loadMe();
    }, 3000);
  }

  function style() {
    if (document.getElementById('rl-style')) return;
    const s = document.createElement('style'); s.id = 'rl-style';
    s.textContent = `
.rl-intro{max-width:720px;margin-bottom:18px}.rl-intro p{margin-top:8px}
.rl-form{max-width:760px;display:grid;gap:14px}.rl-form textarea,.rl-sec textarea,.rl-sec input,.rl-sc input{width:100%;border:1px solid var(--line);border-radius:var(--r-sm);padding:11px 12px;font:inherit;background-color:var(--field);color:var(--ink)}
.rl-sc input+input,.rl-sec textarea+input{margin-top:6px}
.rl-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
.rl-cena{font-size:14px;color:var(--muted)}.rl-nb{white-space:nowrap}
.rl-kart{display:flex;flex-wrap:wrap;gap:10px}
.rl-k{position:relative;width:104px}.rl-k img{width:104px;height:104px;object-fit:cover;border-radius:var(--r-sm);display:block;background:var(--surface-2,var(--bg))}
.rl-k select{width:100%;margin-top:4px;border:1px solid var(--line);border-radius:8px;padding:6px 4px;font:inherit;font-size:13px;background-color:var(--field);color:var(--ink);min-height:36px}
.rl-rol{display:block;margin-top:4px;font-size:13px;color:var(--muted);text-align:center}
.rl-x{position:absolute;top:-8px;right:-8px;width:32px;height:32px;border-radius:50%;border:0;background:var(--ink);color:var(--bg);font-size:18px;line-height:1;cursor:pointer}
.rl-plus{width:104px;height:104px;border:1.5px dashed var(--line);border-radius:var(--r-sm);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;color:var(--muted);font-size:13px}
.rl-plus .ic{width:22px;height:22px}
.rl-moi{display:block;margin:24px 0 10px}
.rl-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.rl-pr{display:flex;gap:12px;align-items:center;text-decoration:none;padding:10px 12px}.rl-pr img,.rl-pusto{width:54px;height:96px;object-fit:cover;border-radius:8px;flex:none;background:var(--surface-2,var(--bg))}
.rl-prt{display:flex;flex-direction:column;gap:4px;min-width:0}.rl-prt b{overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.rl-head{max-width:760px;margin-bottom:6px}.rl-ideya{margin-top:8px}
.rl-sec{max-width:860px;margin-top:22px;display:grid;gap:10px}
.rl-sc{display:grid;grid-template-columns:180px 1fr;gap:14px;padding:14px}
.rl-kadr{position:relative}.rl-kadr img{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:var(--r-sm);display:block;cursor:zoom-in}
.rl-ph{aspect-ratio:9/16;border:1.5px dashed var(--line);border-radius:var(--r-sm);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--muted);font-size:13px;text-align:center;padding:8px}
.rl-ph.sm{aspect-ratio:auto;flex-direction:row;padding:14px}
.rl-prin{display:grid;gap:8px}.rl-pol{height:8px;border-radius:99px;background:var(--line);overflow:hidden}.rl-pol i{display:block;width:40%;height:100%;border-radius:99px;background:var(--accent);animation:rlpol 1.6s ease-in-out infinite}
@keyframes rlpol{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}@media (prefers-reduced-motion:reduce){.rl-pol i{animation:none;width:100%;opacity:.5}}
.rl-star{position:absolute;left:8px;top:8px;background:var(--warn-bg,#FFF3D6);color:var(--warn-ink,#7A5200);font-size:12px;padding:3px 8px;border-radius:999px}
.rl-sct{display:grid;gap:10px;align-content:start;min-width:0}
.rl-2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px}
.rl-kach{padding:14px;display:grid;gap:8px;align-content:start}.rl-kach video{width:100%;max-width:300px;aspect-ratio:9/16;border-radius:var(--r-sm);background:#000}
.rl-da{color:var(--accent-text,var(--accent));font-weight:600}
.rl-niz{max-width:860px;margin-top:26px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.rl-pr.gor img,.rl-pr.gor .rl-pusto{width:96px;height:54px}
.rl-gor .rl-sc{grid-template-columns:280px 1fr}.rl-gor .rl-kadr img,.rl-gor .rl-ph{aspect-ratio:16/9}.rl-gor .rl-ph.sm{aspect-ratio:auto}
.rl-gor .rl-kach video{max-width:100%;aspect-ratio:16/9}
.rl-gf{border:1px solid var(--line);border-radius:var(--r-sm);padding:14px;margin:12px 0}.rl-gf .rl-row{margin-top:8px}.rl-gf .rl-obr{margin-top:10px}.rl-gf .rl-obr label{font-size:13px;color:var(--muted)}.rl-gf .rl-obr textarea{width:100%;border:1px solid var(--line);border-radius:var(--r-sm);padding:11px 12px;font:inherit;font-size:16px;background:var(--surface);color:var(--ink);resize:vertical}.rl-gf .rl-obr p{margin:6px 0 0}.rl-gf input#rlkto{flex:1 1 200px;min-width:0}.rl-gf label.btn{cursor:pointer}.rl-zan{opacity:.5;pointer-events:none}.rl-gi{width:104px;height:104px;min-height:0;display:grid;place-items:center}
.rl-nrol{display:flex;gap:8px;align-items:center;font-size:14px;color:var(--muted)}.rl-nrol>span{white-space:nowrap}.rl-nrol select{width:auto;max-width:220px;border:1px solid var(--line);border-radius:8px;padding:6px 8px;font:inherit;background-color:var(--field);color:var(--ink);min-height:36px}
.rl-zam{margin-top:8px;padding:10px 12px;border-radius:var(--r-sm);background:var(--warn-bg,#FFF3D6);color:var(--warn-ink,#7A5200);font-size:14px}.rl-zam ul{margin:4px 0 0 18px}
@media (max-width:640px){.rl-gor .rl-sc{grid-template-columns:1fr}.rl-gor .rl-kadr img{max-width:100%}.rl-sc{grid-template-columns:1fr}.rl-kadr img{max-width:200px}.rl-kadr .rl-ph{aspect-ratio:auto;min-height:84px}.rl-2{grid-template-columns:1fr}.rl-row .btn{min-height:44px}}`;
    document.head.appendChild(s);
  }

  J.routes.reels = screen;
  if ((location.hash || '').startsWith('#/reels')) J.route();
})();
