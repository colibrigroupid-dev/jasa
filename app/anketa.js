/* JASA · «Мультик по шагам» (10.12.2026, часть F задания JASA/MULTIK-ANKETA/SPEC-SBORKI.md). Экран #/multik для людей 50–60 лет.
   Один вопрос на экране. Ответы пишутся в проект на сервере: поле brif.ideya несёт теги [Герой] [Похожи] [Идея] [Смешное] [Место] [Конец].
   Шаг выводится из состояния проекта: перезагрузка возвращает на тот же вопрос. В браузере — фото до перезагрузки и время старта съёмки.
   Старый экран #/reels не трогаем. Подключается после reels.js. Зависит от window.JASA и window.JASA_I18N. */
(function () {
  'use strict';
  const J = window.JASA; if (!J) return;
  const { api, esc, toast, spend, $, $$, arr, voice, S, topbar, loadImg, loadMe, absUrl, lightbox } = J;
  const T = (t) => (window.JASA_I18N ? window.JASA_I18N.t(t) : t);
  const kzUi = () => !!window.JASA_I18N && window.JASA_I18N.ui === 'kz';
  let P = null;            // проект с сервера (null — ещё не создан)
  let L = null;            // /api/reels: цены и лимиты
  let vid = null;          // вопрос, открытый вручную («Назад», «Изменить»); null — шаг из проекта
  let ocherk = null;       // открытое подтверждение платного шага: {tekst, daHtml, da}
  let zanyat = '';         // идёт шаг сервера: текст над спиннером
  let fotoMem = {};        // фото из этого открытия страницы: ya, dvoe, tovar, mesto → {b64, src}. Сервер фото не хранит
  let sig = '';            // отпечаток проекта: опрос перерисовывает только при изменениях
  let snyatErr = null;     // съёмка не началась: {tekst, popolnit} — показываем на экране, пока человек не нажмёт снова
  let ostZanovo = null;    // пересъёмка пробы оборвалась посреди: {pid, n: [номера сцен, которые ещё не ушли]} — до перезагрузки страницы
  let sobirayu = {};       // ролик → ключ, для которого сборка уже просилась (не просить дважды)
  let sborkaErr = {};      // ролик → сборка не началась (сеть, старый телефон): говорим словами и даём «Попробовать ещё раз»
  const vybor = {};        // выбор варианта на текущем экране (до «Дальше»): pov, mesto, konec
  const ORDER = ['istoriya', 'kto', 'foto', 'pohozh', 'itog'];   // шаги по порядку (для «Назад»)
  const PROG = { istoriya: 1, kto: 2, foto: 2, pohozh: 2, popravka: 2, itog: 3, detali: 3 };   // «Шаг N из 3»
  const KTO_VID = [['ya', 'Я'], ['dvoe', 'Я и близкий человек'], ['tovar', 'Мой товар']];
  const KTO_KL = { ya: 'я', dvoe: 'я и близкий человек', tovar: 'мой товар' };   // значение поля [Герой] в брифе
  const POLYA = ['Герой', 'Похожи', 'Идея', 'Смешное', 'Место', 'Конец'];
  const DLIT = 20;         // мультик на 20 секунд: две сцены по 10 с
  let pomState = null;     // подсказка помощника на экране: {shag, f, list, i, vopros, err}
  let pomOff = false;      // ручки помощника нет (404): кнопки «Помогите» скрыты
  let sozdatErr = false;   // первое сохранение истории не прошло: показываем «Попробовать ещё раз»

  const num = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
  // «кредит» — отдельным узлом, число — в data-no-i18n: переводим только слово
  const kredit = (n) => { const d = Math.abs(Math.round(n)) % 100, e = d % 10; return d > 10 && d < 20 ? 'кредитов' : e === 1 ? 'кредит' : e > 1 && e < 5 ? 'кредита' : 'кредитов'; };
  const cena = (n) => `<span class="anq-pr"><span data-no-i18n>${num(n)}</span> <span>${kredit(n)}</span></span>`;
  const pid = () => ((location.hash.split('?')[1] || '').match(/(?:^|&)p=([0-9a-f]{12})/) || [])[1] || null;
  const startKey = (p, r) => 'jasa.mk.start.' + p + '.' + r;
  const startT = (p, r) => { try { return +localStorage.getItem(startKey(p, r)) || 0; } catch (e) { return 0; } };
  const startZapomnit = (p, r) => { try { localStorage.setItem(startKey(p, r), String(Date.now())); } catch (e) { /* без памяти — таймера не будет */ } };
  const startZabyt = (p, r) => { try { localStorage.removeItem(startKey(p, r)); } catch (e) { /* — */ } };
  const mmss = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  if (!window.__mkTimer) window.__mkTimer = setInterval(() => document.querySelectorAll('[data-mktm]').forEach((e) => { e.textContent = mmss(Date.now() - +e.dataset.mktm); }), 1000);
  const ready = (x) => !!x && x.status === 'gotovo' && !x.ustarel;
  const idet = (x) => !!x && x.status === 'idet';

  // ---------- поля брифа: «[Герой] я [Идея] …» ----------
  function polya(s) {
    const out = {}, parts = String(s || '').split(new RegExp('\\[(' + POLYA.join('|') + ')\\] '));
    for (let i = 1; i < parts.length; i += 2) out[parts[i]] = parts[i + 1].replace(/\s+/g, ' ').trim();
    return out;
  }
  const sobrat = (f) => POLYA.filter((k) => f[k]).map((k) => `[${k}] ${f[k]}`).join(' ');
  const geroi = () => arr(P && P.kartinki).filter((k) => k.rol === 'geroj');
  const busyGeroi = () => arr(P && P.geroi_foto).some((g) => g.status === 'idet');
  const kto = () => { const v = polya(P && P.brif.ideya)['Герой']; return (KTO_VID.find((x) => KTO_KL[x[0]] === v) || [])[0] || 'ya'; };
  const idetRes = (r) => arr(P && P.sceny).some((s) => idet(s.video[r]));
  const busy = () => !!P && (busyGeroi() || arr(P.sceny).some((s) => idet(s.kadr) || idetRes('480p') || idetRes('720p')) || ['480p', '720p'].some((r) => idet(P.sborka[r])));
  const cenaRes = (r) => arr(P && P.sceny).filter((s) => !ready(s.video[r])).reduce((a, s) => a + (s.cena[r] || 0), 0);
  // пересъёмка: все сцены заново; после обрыва посреди — только те, что не ушли (второй раз за снятую сцену не берём)
  const scenyZanovo = () => { const vse = arr(P && P.sceny); const ost = ostZanovo && P && ostZanovo.pid === P.id ? vse.filter((s) => ostZanovo.n.includes(s.n)) : []; return ost.length ? ost : vse; };
  const cenaVse = (r) => scenyZanovo().reduce((a, s) => a + (s.cena[r] || 0), 0);
  const cenaGeroj = (n) => (L && L.geroj_kr ? L.geroj_kr : 12) * n;
  // место рисуем, только если его описали (или приложили фото) и оно ещё не нарисовано; цена считается по тому же правилу
  const mestoNado = () => Array.isArray(P.mesta) && !P.mesta.some((m) => m.status === 'gotovo' || m.status === 'idet')
    && (((polya(P.brif.ideya)['Место'] || '').trim().length >= 5) || !!fotoMem.mesto);
  const cenaKonveyer = () => (P.plan ? 0 : (P.ceny.plan || 0)) + (mestoNado() ? (P.ceny.mesto || P.ceny.kadr || 0) : 0) + ((P.ceny.kadry && P.ceny.kadry[String(DLIT)]) || 0);

  // ---------- шаг из состояния проекта ----------
  function etap() {
    if (!P) return 'istoriya';
    const f = polya(P.brif.ideya), k = kto();
    if (!f['Идея']) return 'istoriya';
    if (!f['Герой']) return 'kto';
    if (k === 'tovar' ? !arr(P.kartinki).some((x) => x.rol === 'tovar') : geroi().length < (k === 'dvoe' ? 2 : 1)) return 'foto';
    if (k !== 'tovar' && !f['Похожи']) return 'pohozh';
    if (!P.plan) return 'itog';
    if (!P.kadry_gotovy) return 'kadry';
    if (!P.kadry_ok) return 'kartinki';
    if (!P.video_gotovo['480p'] && !idetRes('480p')) return 'proba';
    if (idetRes('480p')) return 'snimayu480';
    if (!P.video_gotovo['720p'] && !idetRes('720p')) return 'proba_gotova';
    if (idetRes('720p')) return 'snimayu720';
    return 'gotovo';
  }

  // «Назад» Telegram: пока на экране мастер и у шага есть свой «Назад» — шаг назад внутри мастера (app.js спрашивает J.tgNazad)
  J.tgNazad = () => { const k = $('#anq [data-act="net"]') || $('#anq [data-act="nazad"]'); if (!k) return false; k.click(); return true; };

  // ---------- экран ----------
  style();
  async function screen() {
    const main = $('#main');
    main.innerHTML = topbar('Мультик по шагам') + '<div id="anq"><div class="anq-zhdu"><span class="spin"></span><span>' + T('Открываю…') + '</span></div></div>';
    try { L = await api('/api/reels'); } catch (e) { $('#anq').innerHTML = `<div class="anq-warn">${esc(e.message)}</div>`; return; }
    const p = pid();
    if (!p) { P = null; vid = null; draw(); return; }
    try { P = (await api('/api/reels/' + p)).proekt; } catch (e) {
      $('#anq').innerHTML = `<section class="anq-q"><h1>${T('Мультик не найден')}</h1><p class="anq-p">${esc(e.message)}</p><a class="anq-btn gl" href="#/multik">${T('Начать сначала')}</a></section>`; return; }
    vid = null; sig = ''; draw();
    // шаг «картинки к сценам» без работы сервера — значит, рисование прервалось при перезагрузке: довести тем же «да», что дали на итоге
    if (etap() === 'kadry' && !busy() && !arr(P.sceny).some((s) => s.kadr && s.kadr.error)) konveyer();
    else { poll(); dosborka(); }
  }

  // картинка с телефона → JPEG до 2048 px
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

  // ---------- отрисовка ----------
  function draw() {
    const box = $('#anq'); if (!box) return;
    const chern = drafts(box);
    const v = zanyat ? 'zanyat' : (vid || etap());
    const shag = PROG[v] || 0;
    const view = (VIEWS[v] || VIEWS.istoriya)();
    const nazadHtml = !zanyat && prevOf(v) ? `<div class="anq-nazad-w"><button type="button" class="anq-tiho" data-act="nazad">${T('Назад')}</button></div>` : '';
    box.innerHTML = (shag ? `<div class="anq-hod"><span><span>${T('Шаг')}</span> <span data-no-i18n>${shag}</span> <span>${T('из')}</span> <span data-no-i18n>3</span></span><div><i style="width:${Math.round(shag / 3 * 100)}%"></i></div></div>` : '') +
      nazadHtml + view.html;
    box.dataset.view = v;
    if (ocherk) {   // вопрос о съёмке встаёт на место нажатой кнопки: экран не прыгает вверх, палец остаётся там же (12.12)
      const conf = document.createElement('div'); conf.className = 'anq-conf'; conf.setAttribute('role', 'alertdialog'); conf.setAttribute('aria-live', 'assertive');
      conf.innerHTML = `<p class="anq-big">${ocherk.tekst}</p><button type="button" class="anq-btn gl" data-act="da">${ocherk.daHtml}</button><button type="button" class="anq-btn" data-act="net">${T('Нет, вернуться')}</button>`;
      const kn = ocherk.act && box.querySelector(`[data-act="${ocherk.act}"]`);
      if (kn) kn.replaceWith(conf); else box.insertBefore(conf, box.querySelector('.anq-q') || box.firstChild);
    }
    restore(box, chern);
    bind(box);
    if (window.JASA_I18N) window.JASA_I18N.sledit();
  }
  function drafts(box) { const o = {}; $$('textarea[data-d],input[data-d]', box).forEach((el) => { o[el.dataset.d] = el.value; }); $$('input[type=checkbox][id]', box).forEach((el) => { o['chk:' + el.id] = el.checked; }); return o; }
  function restore(box, o) { $$('textarea[data-d],input[data-d]', box).forEach((el) => { if (o[el.dataset.d] != null) el.value = o[el.dataset.d]; }); $$('input[type=checkbox][id]', box).forEach((el) => { if (o['chk:' + el.id] != null) el.checked = o['chk:' + el.id]; }); }
  function bind(box) {
    box.onclick = (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'net') { ocherk = null; return draw(); }
      if (act === 'da') { const f = ocherk && ocherk.da; ocherk = null; b.disabled = true; b.innerHTML = '<span class="spin"></span><span>' + T('Принято…') + '</span>'; if (f) f(); return; }
      if (act === 'nazad') return nazad();
      if (act === 'sobrat-eshche') { sborkaErr[P.id + b.dataset.r] = false; return srazu(b, () => { draw(); dosborka(); }); }
      if (act === 'kopiya') return kopiyaPodpisi(b);
      if (act === 'dalee') return dalee();
      if (act === 'kto') return vyborKto(b.dataset.k);
      if (act === 'pom') return pomoch(b.dataset.shag, b.dataset.f, '');
      if (act === 'pom-prinyat') { if (!pomState) return draw(); const el = $('#' + pomState.f, box); if (el) el.value = pomState.list[pomState.i]; pomState = null; return draw(); }
      if (act === 'pom-eshche') { if (!pomState || !pomState.list.length) return draw(); pomState.i = (pomState.i + 1) % pomState.list.length; return draw(); }
      if (act === 'pom-sam') { pomState = null; return draw(); }
      if (act === 'pom-otvet') { if (!pomState) return draw(); const a = (($('#anqotvet', box)) || { value: '' }).value.trim(); if (!a) return hint('Ответьте хотя бы пару слов'); return pomoch(pomState.shag, pomState.f, a); }
      if (act === 'pohozh-da') return zapisat({ Похожи: 'да' });
      if (act === 'pohozh-net') { vid = 'popravka'; return draw(); }
      if (act === 'narisovat') return platno('foto', () => narisovat(false), b);
      if (act === 'perepisat') return platno('popravka', () => narisovat(true), b);
      if (act === 'detali') { vid = 'detali'; return draw(); }
      if (act === 'detali-gotovo') return detaliSohranit();
      if (act === 'izmenit') { vid = b.dataset.v; return draw(); }
      if (act === 'itog') return platno('itog', () => konveyer(), b);
      if (act === 'da-kartinki') { b.disabled = true; b.innerHTML = '<span class="spin"></span><span>' + T('Принято…') + '</span>'; return utverdit(); }
      if (act === 'proba') return platno('proba', () => snyat('480p'), b);
      if (act === 'chistovoj') return platno('chistovoj', () => snyat('720p'), b);
      if (act === 'proba-eshche') return platno('proba-eshche', () => snyatZanovo(), b);
      if (act === 'vpered') { vid = null; return draw(); }
      if (act === 'popolnit') { if (J.kupitList) J.kupitList(); else location.hash = '#/kabinet'; return; }
      if (act === 'kadr-ret') return konveyer();
      if (act === 'v-ochered') return vOchered(b);
      if (act === 'novyj') { location.hash = '#/multik'; return; }
    };
    $$('[data-ph]', box).forEach((inp) => { inp.onchange = async () => {
      const file = inp.files[0]; inp.value = ''; if (!file) return;
      try { fotoMem[inp.dataset.ph] = await szhat(file); } catch (e) { toast('Картинка не открылась — попробуйте другую'); return; }
      if (inp.dataset.ph === 'tovar') return tovarFoto();
      draw();
    }; });
    $$('[data-mic]', box).forEach((btn) => voice(btn, (t) => {
      const ta = $('#' + btn.dataset.mic, box); if (!ta) return;
      ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + t;
      const s = $('#anqslysh', box); if (s) { s.textContent = T('Услышал') + ': «' + t + '». ' + T('Поправьте текст, если не так.'); s.hidden = false; }
    }, {   // 12.12: человек видит, что запись идёт и как её закончить; пока слова превращаются в текст — тоже видно
      stopBtn: document.createElement('i'), cancelBtn: document.createElement('i'),
      on: (idet) => { if (btn.isConnected) btn.innerHTML = idet ? '<span class="anq-rec" aria-hidden="true"></span><span>' + T('Идёт запись. Нажмите, чтобы закончить') + '</span>' : T('Нажмите и говорите'); },
      pusto: () => hint('Не расслышал. Скажите ещё раз или напишите в поле ниже.'),
      zhdu: (idet) => { if (!btn.isConnected) return; btn.disabled = !!idet; btn.innerHTML = idet ? '<span class="spin"></span><span>' + T('Превращаю запись в текст…') + '</span>' : T('Нажмите и говорите'); },
    }));
    $$('img[data-lb]', box).forEach((im) => { im.onclick = () => lightbox(im.src, im.alt); });
  }
  function hint(t) { const h = $('#anqhint'); if (h) { h.textContent = T(t); h.hidden = false; h.setAttribute('role', 'alert'); h.scrollIntoView({ block: 'nearest' }); /* подсказка всегда в поле зрения: на длинном шаге она выше кнопки */ } else toast(T(t)); }
  // «Назад»: на шаге «Всё верно?» — к подбору героя или фото товара; у деталей — к итогу.
  // Когда сценарий написан, шаг назад только показывает прошлый экран: ответы уже не меняются и ничего не списывается,
  // поэтому раньше «Всё верно?» вернуться нельзя (перерисованный герой заставил бы заново платить за картинки).
  function prevOf(v) {
    if (v === 'popravka') return 'pohozh';
    if (v === 'pohozh' && arr(P && P.geroi_foto).length) return 'kto';   // герой уже есть: на «Ваше фото» снова стояла бы платная кнопка
    if (v === 'detali') return 'itog';
    if (v === 'gotovo') return 'proba_gotova';
    if (v === 'proba_gotova' || v === 'proba') return 'kartinki';
    if (v === 'kartinki') return 'itog';
    if (v === 'itog') return P && P.plan ? null : kto() === 'tovar' ? 'foto' : 'pohozh';
    if (v === 'foto' && kto() === 'tovar') return 'kto';
    const i = ORDER.indexOf(v); return i > 0 ? ORDER[i - 1] : null;
  }
  function nazad() { const v = vid || etap(); vid = prevOf(v); pomState = null; draw(); }

  // ---------- записи в проект ----------
  async function brifSohranit(poleA) {
    const f = Object.assign(polya(P.brif.ideya), poleA);
    const b = Object.assign({}, P.brif, { ideya: sobrat(f) });
    try { P = (await api('/api/reels/brif', { pid: P.id, brif: b })).proekt; } catch (e) { toast(e.message); return false; }
    return true;
  }
  async function zapisat(poleA) { if (await brifSohranit(poleA)) { vid = null; sig = ''; draw(); } }
  async function vyborKto(k) {
    if (!(await brifSohranit({ Герой: KTO_KL[k] }))) return;
    vid = null; sig = ''; draw();
  }

  // фото героя: по одному на человека; для двоих — по очереди (сервер рисует одного героя за раз)
  async function narisovat(popr) {
    const k = kto(), lyudi = k === 'dvoe' ? [['ya', ''], ['dvoe', (($('#anqkto')) || { value: '' }).value.trim()]] : [['ya', '']];
    const popravka = popr ? (($('#anqpop')) || { value: '' }).value.trim() : '';
    for (const [key, imya] of lyudi) {
      const foto = fotoMem[key];
      if (!foto) { vid = 'foto'; return draw(); }
      zanyat = T('Рисую вас по фото…'); draw();
      await zhdat();
      try {
        const r = await api('/api/reels/geroj_foto', { pid: P.id, kto: imya, soglasie: true, popravka, fajl: { b64: foto.b64, mime: 'image/jpeg' } });
        P = r.proekt;
      } catch (e) { zanyat = ''; toast(e.message); vid = 'foto'; return draw(); }
    }
    zanyat = ''; vid = null; sig = ''; draw(); loadMe(); poll();
  }
  async function zhdat() { for (let i = 0; i < 200 && busyGeroi(); i++) { await new Promise((x) => setTimeout(x, 2500)); P = (await api('/api/reels/' + P.id)).proekt; } }

  async function tovarFoto() {
    zanyat = T('Сохраняю фото товара…'); draw();
    try { P = (await api('/api/reels/kartinka', { pid: P.id, rol: 'tovar', risunok: false, fajl: { b64: fotoMem.tovar.b64, mime: 'image/jpeg' } })).proekt; }
    catch (e) { toast(e.message); }
    zanyat = ''; vid = null; sig = ''; draw();
  }

  // шаг 1: первое «Дальше» создаёт черновик (ideya = текст истории, может быть коротким); дальше — правка истории
  async function dalee() {
    const t = (($('#anqidea') || { value: '' }).value || '').trim();
    if (t.length < 3) return hint('Расскажите хотя бы пару слов');
    if (!P) {
      try {
        const r = await api('/api/reels/sozdat', { brif: { ideya: sobrat({ Идея: t }), dlit: DLIT, stil: '3d', golos: 'bez_slov', yazyk: kzUi() ? 'kz' : 'ru', format: '9:16' }, kartinki: [], chernovik: true });
        P = r.proekt; history.replaceState(history.state, '', '#/multik?p=' + P.id); sozdatErr = false;
      } catch (e) { sozdatErr = true; draw(); return; }
    } else if (!(await brifSohranit({ Идея: t }))) return;
    vid = null; sig = ''; pomState = null; draw();
  }
  // шаг 3 «Добавить детали»: пустые поля не пишутся — сценарий придумает сам
  async function detaliSohranit() {
    const v = (id) => (($('#' + id) || { value: '' }).value || '').trim();
    if (await brifSohranit({ Смешное: v('anqpov'), Место: v('anqmesto'), Конец: v('anqkonec') })) { vid = null; sig = ''; pomState = null; draw(); }
  }

  // платный шаг. Картинки — по одному нажатию (цена на кнопке). Ролики — вопрос в самой странице с ценой на кнопке, «Нет, вернуться» рядом
  function platno(v, da, b) {
    const dv = kto() === 'dvoe' ? 2 : 1;
    if (v === 'foto') {
      if (!fotoMem.ya || (dv === 2 && !fotoMem.dvoe)) return hint(dv === 2 ? 'Добавьте оба фото' : 'Сначала добавьте фото');
      const sg = $('#anqsogl'); if (!sg || !sg.checked) return hint('Поставьте галочку о согласии');
      return srazu(b, da);
    }
    if (v === 'popravka') {
      if (!fotoMem.ya || (dv === 2 && !fotoMem.dvoe)) return hint('Добавьте фото ещё раз: после перезагрузки фото не хранится');
      return srazu(b, da);
    }
    if (v === 'itog') return srazu(b, da);
    if (v === 'proba') { const c = cenaRes('480p'); return confirm_(`${T('Снять пробный ролик? Спишется')} ${cena(c)}. ${T('Если съёмка не выйдет, кредиты вернутся.')}`, `${T('Да, снимать')} · ${cena(c)}`, da, b && b.dataset.act); }
    if (v === 'proba-eshche') { const c = cenaVse('480p'); return confirm_(`${T('Снять пробный ролик? Спишется')} ${cena(c)}. ${T('Если съёмка не выйдет, кредиты вернутся.')}`, `${T('Да, снимать')} · ${cena(c)}`, da, b && b.dataset.act); }
    if (v === 'chistovoj') { const c = cenaRes('720p'); return confirm_(`${T('Снять чёткий ролик? Спишется')} ${cena(c)}. ${T('Если съёмка не выйдет, кредиты вернутся.')}`, `${T('Да, снимать')} · ${cena(c)}`, da, b && b.dataset.act); }
  }
  // подпись к посту — в буфер; если буфер закрыт (часть версий Telegram), выделяем текст в поле: скопировать можно рукой
  function kopiyaPodpisi(b) {
    const ok = () => { b.innerHTML = '<span class="anq-lab">' + T('Скопировано') + '</span>'; };
    const zapas = () => { const ta = $('#anqpodpis'); if (!ta) return; ta.focus(); ta.select(); try { if (document.execCommand('copy')) ok(); } catch (e) { /* текст выделен — человек скопирует сам */ } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(P && P.podpis || '').then(ok, zapas); else zapas();
  }
  // картинки (герой, сценарий с картинками): цена стоит на самой кнопке — одно нажатие, второго вопроса нет (12.12, слово Александра:
  // «одну кнопочку нажимаем»). Кнопка сразу показывает, что нажатие принято; дальше экран «Рисую…» объясняет, что идёт.
  function srazu(b, da) { if (b) { if (b.disabled) return; b.disabled = true; b.innerHTML = '<span class="spin"></span><span>' + T('Принято…') + '</span>'; } da(); }
  // ролики стоят сотни кредитов — один вопрос остаётся, но на месте нажатой кнопки, без прыжка экрана
  function confirm_(tekst, daHtml, da, act) { ocherk = { tekst, daHtml, da, act }; draw(); const d = $('#anq .anq-conf'); if (d) d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }

  // помощник: бесплатный для человека; 404 — ручки ещё нет, кнопки прячем; ошибка — человеческими словами, поле не трогаем
  async function pomoch(shag, f, otvet) {
    const val = (id) => { const el = $('#' + id); return el ? el.value.trim() : ''; };
    const ps = polya(P && P.brif.ideya);
    const slova = otvet || (f ? val(f) : '');
    if (shag === 'istoriya' && !slova) return hint('Напишите хотя бы пару слов: о чём мультик');
    const kontekst = { istoriya: val('anqidea') || ps['Идея'] || '', kto: KTO_KL[kto()] || '', povorot: val('anqpov') || ps['Смешное'] || '', mesto: val('anqmesto') || ps['Место'] || '', konec: val('anqkonec') || ps['Конец'] || '' };
    const body = { shag, slova, kontekst, yazyk: kzUi() ? 'kz' : 'ru' };
    if (P) body.pid = P.id;
    try {
      const r = await api('/api/reels/pomoshnik', body);
      pomState = { shag, f, list: [r.tekst].concat(arr(r.varianty)).filter(Boolean), i: 0, vopros: r.vopros || '' };
    } catch (e) {
      if (e.status === 404) pomOff = true;
      else pomState = { shag, f, list: [], i: 0, vopros: '', err: T('Помощник сейчас не может помочь. Напишите сами, как получится.') };
    }
    draw();
  }

  async function utverdit() {
    try { P = (await api('/api/reels/utverdit', { pid: P.id })).proekt; } catch (e) { toast(e.message); }
    vid = null; sig = ''; draw(); poll();
  }

  // ---------- конвейер после «да» на итоге: сценарий → место → картинки к сценам ----------
  async function konveyer() {
    try {
      if (!P.plan) { zanyat = T('Пишу сценарий и подпись…'); draw(); const r = await api('/api/reels/plan', { pid: P.id }); if (r.kredity) spend(r.kredity, r.ostatok); P = r.proekt; }
      const tekstMesta = (polya(P.brif.ideya)['Место'] || '').trim();
      if (mestoNado()) {
        // место рисуем только если человек его описал или приложил фото; сбой места не мешает картинкам к сценам
        try {
          zanyat = T('Рисую место, где всё происходит…'); draw();
          P = (await api('/api/reels/mesto_risovat', { pid: P.id, tekst: tekstMesta, foto: fotoMem.mesto ? { fajl: { b64: fotoMem.mesto.b64, mime: 'image/jpeg' }, soglasie: true } : undefined })).proekt;
        } catch (e) { toast(e.message); }
      }
      if (!P.kadry_gotovy && !arr(P.sceny).some((s) => idet(s.kadr))) { zanyat = T('Рисую картинки к сценам…'); draw(); P = (await api('/api/reels/kadr', { pid: P.id, n: 'vse' })).proekt; }
    } catch (e) { toast(e.message); }
    zanyat = ''; vid = null; sig = ''; draw(); poll(); loadMe();
  }

  // ---------- съёмка ----------
  async function snyat(res) {
    if (!P.kadry_ok) { vid = 'kartinki'; return draw(); }
    snyatErr = null; startZapomnit(P.id, res);
    try { P = (await api('/api/reels/snyat', { pid: P.id, res, n: 'vse' })).proekt; }
    catch (e) {
      ocherk = null;
      await perechitat();   // ответ мог потеряться, а съёмка — начаться: смотрим, что на сервере
      if (idetRes(res)) { vid = null; sig = ''; draw(); poll(); loadMe(); return; }
      snyatErr = { tekst: e.message, popolnit: e.status === 402 };
      startZabyt(P.id, res); vid = res === '480p' ? 'proba' : 'proba_gotova'; return draw();
    }
    vid = null; sig = ''; draw(); poll(); loadMe();
  }
  async function perechitat() { try { P = (await api('/api/reels/' + P.id)).proekt; } catch (e) { /* связи нет — остаёмся на том, что знаем */ } }
  // «Снять пробу ещё раз»: все сцены уже сняты, «vse» сервер отклонит — просим каждую сцену по номеру
  async function snyatZanovo() {
    const p0 = P.id, spisok = scenyZanovo().map((s) => s.n);
    const snimaetsya = (n) => { const s = arr(P.sceny).find((x) => x.n === n); return !!s && idet(s.video['480p']); };
    snyatErr = null; startZapomnit(p0, '480p');
    let i = 0;
    try {
      for (; i < spisok.length; i++) {
        if (snimaetsya(spisok[i])) continue;   // эта сцена уже снимается — второй раз не просим
        P = (await api('/api/reels/snyat', { pid: p0, res: '480p', n: spisok[i] })).proekt;
      }
      ostZanovo = null;
    } catch (e) {
      ocherk = null;
      await perechitat();   // ответ мог потеряться, а съёмка — начаться
      if (idetRes('480p')) toast(e.message); else snyatErr = { tekst: e.message, popolnit: e.status === 402 };
      const ost = spisok.slice(i).filter((n) => !snimaetsya(n));
      ostZanovo = ost.length ? { pid: p0, n: ost } : null;   // кнопка покажет цену только этих сцен
      if (!idetRes('480p')) startZabyt(p0, '480p');
    }
    vid = null; sig = ''; draw(); poll(); loadMe();
  }
  async function vOchered(b) {
    b.disabled = true; b.innerHTML = '<span class="spin"></span><span>' + T('Кладу в очередь…') + '</span>';
    try { const r = await api('/api/reels/v_ochered', { pid: P.id }); P = r.proekt || P; toast(T('Ролик в очереди. Сам он не выйдет: выберите там, куда и когда его выложить')); } catch (e) { toast(e.message); }
    draw();
  }

  // ---------- опрос фоновых шагов ----------
  function poll() {
    if (!P || !busy() || !$('#anq')) return;
    const token = S.pollToken, p0 = P.id;
    clearTimeout(poll.h);
    poll.h = setTimeout(async function tick() {
      if (token !== S.pollToken || !$('#anq') || !P || P.id !== p0 || pid() !== p0) return;
      try {
        const r = await api('/api/reels/' + p0);
        if (token !== S.pollToken || !P || P.id !== p0 || pid() !== p0) return;
        const novyj = JSON.stringify([r.proekt.sceny.map((s) => [s.kadr, s.video]), r.proekt.sborka, r.proekt.kadry_ok, r.proekt.kartinki, r.proekt.geroi_foto, r.proekt.mesta, r.proekt.plan, r.proekt.brif.ideya]);
        if (novyj !== sig) { sig = novyj; P = r.proekt; if (!zanyat) draw(); }
        dosborka();
      } catch (e) { /* сеть моргнула — спросим ещё раз */ }
      if (busy()) poll.h = setTimeout(tick, 3000); else loadMe();
    }, 3000);
  }

  // ролик собирается сам, когда все сцены сняты (сборка бесплатная); титры рисуем здесь — сервер только накладывает их
  function dosborka() {
    if (!P || zanyat) return;
    ['480p', '720p'].forEach((r) => {
      const sb = P.sborka[r]; if (!P.video_gotovo[r] || ready(sb) || idet(sb) || sb.error) return;
      const klyuch = P.id + r + arr(P.sceny).map((s) => s.video[r].url + '|' + s.titry.join('|')).join('~');
      if (sobirayu[r] === klyuch || sborkaErr[P.id + r]) return; sobirayu[r] = klyuch; sobratRoliki(r);
    });
  }
  async function sobratRoliki(r) {
    const chej = P.id;   // сбой помним за этим мультиком: у другого он не показывается и его сборку не держит
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const titry = {}, teksty = {};
      P.sceny.forEach((s) => { teksty[s.n] = s.titry; titry[s.n] = s.titry.map((t) => b64(titr(t))); });
      sborkaErr[chej + r] = false;
      const otvet = (await api('/api/reels/sobrat', { pid: chej, res: r, titry, teksty })).proekt;
      if (!P || P.id !== chej) return;   // пока собирали, человек открыл другой мультик
      P = otvet; sig = ''; draw(); poll();
    } catch (e) { sobirayu[r] = ''; sborkaErr[chej + r] = true; if (P && P.id === chej) draw(); }
  }
  const CW = 720, CH = 1280;   // вертикальный кадр субтитров (сервер сверяет размер)
  function titr(text) {
    const c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d');
    g.font = '700 44px Geologica, Onest, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = String(text || '').split(/\s+/); const lines = []; let line = '';
    words.forEach((w) => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > Math.min(CW - 150, 900) && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    const lh = 58, h = lines.length * lh + 30, niz = Math.round(CH * 0.64), y0 = niz - h;
    const w = Math.min(CW - 80, Math.max(...lines.map((l) => g.measureText(l).width)) + 56);
    g.fillStyle = 'rgba(12,16,28,.62)'; g.beginPath(); if (g.roundRect) g.roundRect((CW - w) / 2, y0, w, h, 18); else g.rect((CW - w) / 2, y0, w, h); g.fill();
    g.fillStyle = '#fff'; lines.forEach((l, i) => g.fillText(l, CW / 2, y0 + 15 + lh / 2 + i * lh));
    return c;
  }
  const b64 = (c) => c.toDataURL('image/png').split(',')[1];

  // ---------- тексты шагов ----------
  const knop = (act, html, cls, extra) => `<button type="button" class="anq-btn ${cls || ''}" data-act="${act}" ${extra || ''}><span class="anq-lab">${html}</span></button>`;
  const h1 = (t) => `<h1 tabindex="-1">${t}</h1>`;
  const zhdu = (t, big) => `<div class="anq-zhdu${big ? ' big' : ''}" role="status"><span class="spin"></span><span>${t}</span></div>`;
  const fotoKnopka = (k, nadpis) => {
    const m = fotoMem[k];
    return `<label class="anq-btn ${m ? '' : 'gl'}"><input type="file" accept="image/png,image/jpeg,image/webp" hidden data-ph="${k}"><span>${m ? nadpis + ' ✓' : nadpis}</span></label>` + (m ? `<img class="anq-prev" src="${m.src}" alt="">` : '');
  };
  function heroCards() {
    const latest = {}; geroi().forEach((g) => { latest[g.kto || ''] = g; });
    return Object.values(latest).map((g) => `<figure class="anq-kart-w"><img class="anq-kart" src="${esc(absUrl(g.url))}" alt="" data-lb><figcaption>${g.kto ? '<span data-no-i18n>' + esc(g.kto) + '</span>' : '<span>' + T('Вы') + '</span>'}</figcaption></figure>`).join('');
  }
  function kadrySetka() {
    return `<div class="anq-kart-r">${arr(P.sceny).map((s) => ready(s.kadr) ? `<figure class="anq-kart-w"><img class="anq-kart" src="${esc(absUrl(s.kadr.url))}" alt="" data-lb><figcaption><span>${T('Сцена')}</span> <span data-no-i18n>${s.n}</span></figcaption></figure>` : '').join('')}</div>`;
  }
  function snimaetHtml(res, zag) {
    const sc = arr(P.sceny), gotovo = sc.filter((s) => ready(s.video[res])).length, t0 = startT(P.id, res);
    return `${h1(zag)}<div class="anq-prin" role="status"><p class="anq-p">${T('Заказ принят. Съёмка идёт несколько минут.')}</p><div class="anq-pol"><i></i></div>
      <p class="anq-p">${t0 ? '<span>' + T('Прошло') + '</span> <b data-mktm="' + t0 + '" data-no-i18n>' + mmss(Date.now() - t0) + '</b>' : ''}</p>
      <p class="anq-p small"><span>${T('Готово сцен')}</span> <span data-no-i18n>${gotovo} / ${sc.length}</span>. ${T('Страницу можно закрыть: ролик дождётся вас здесь.')}</p></div>`;
  }
  function roliksh(res) {
    const sb = P.sborka[res];
    if (sb && sb.error) return oshibka(sb.error);   // сборка не вышла: не крутим «Собираю…» вечно
    if (sborkaErr[P.id + res]) return oshibka(T('Ролик не собрался. Сцены сняты и сохранены.')) + knop('sobrat-eshche', T('Попробовать ещё раз'), 'gl', 'data-r="' + res + '"');
    return ready(sb) ? `<video class="anq-video" src="${esc(absUrl(sb.url))}" controls playsinline preload="metadata"></video>` : zhdu(T('Собираю ролик…'), true);
  }
  const oshibka = (x) => (x ? `<p class="anq-warn">${esc(x)}</p>` : '');
  // «Всё верно?»: вся цена мультика до первого списания — три шага, платит человек по одному
  const vsyaCena = (c) => {
    const v = (P.ceny.video || {})[String(DLIT)] || {}; if (!v['480p'] || !v['720p']) return '';
    const stroki = [[T('Сценарий и картинки'), c], [T('Пробный ролик'), v['480p']], [T('Чёткий ролик'), v['720p']]];
    return `<ul class="anq-ceny">${stroki.map(([a, n]) => `<li><span>${a}</span>${cena(n)}</li>`).join('')}<li class="vsego"><span>${T('Всего')}</span>${cena(c + v['480p'] + v['720p'])}</li></ul>`;
  };
  const otkazHtml = () => (snyatErr ? oshibka(snyatErr.tekst) + (snyatErr.popolnit ? knop('popolnit', T('Пополнить'), '') : '') : '');
  // ролики идут только на купленные кредиты: говорим заранее, если купленных не хватает
  const kuplennye = () => { const k = S.me && S.me.koshelki; return k && typeof k.lichnye === 'number' ? k.lichnye : null; };
  const tolkoKuplennye = (nado) => { const k = kuplennye(); return k !== null && k < nado ? `<p class="anq-p small">${T('Ролики снимаем на купленные кредиты.')}</p>` : ''; };

  const pomKnop = (shag, f, cls, txt) => (pomOff ? '' : knop('pom', T(txt), cls, `data-shag="${shag}" data-f="${f}"`));
  // карточка помощника: улучшенная формулировка с тремя действиями, либо один вопрос с полем ответа
  function pomHtml(shag) {
    const s = pomState; if (!s || s.shag !== shag) return '';
    if (s.err) return `<div class="anq-pomk">${oshibka(s.err)}</div>`;
    const cur = s.list[s.i] || '';
    return `<section class="anq-pomk" aria-live="polite">${cur ? `<p class="anq-big">${T('Вот как можно сказать ярче')}</p><p class="anq-text">${esc(cur)}</p>
      <div class="anq-pomrow">${knop('pom-prinyat', T('Берём'), 'gl')}${s.list.length > 1 ? knop('pom-eshche', T('Ещё вариант'), 'quiet') : ''}${knop('pom-sam', T('Напишу сам'), 'quiet')}</div>` : ''}
      ${s.vopros ? `<p class="anq-big">${esc(s.vopros)}</p><label class="anq-pole"><input id="anqotvet" data-d="anqotvet" maxlength="300" autocomplete="off" aria-label="${T('Ответ')}"></label>${knop('pom-otvet', T('Ответить и улучшить'), 'gl')}` : ''}</section>`;
  }
  const blok = (id, nadpis, val, shag, extra) => `<div class="anq-blok"><label class="anq-pole"><span>${nadpis}</span><textarea id="${id}" data-d="${id}" rows="3" aria-label="${nadpis}">${esc(val || '')}</textarea></label>${extra || ''}${pomKnop(shag, id, 'quiet', 'Делай')}${pomHtml(shag)}</div>`;

  const VIEWS = {
    istoriya: () => {
      const ps = polya(P && P.brif.ideya);
      // открыл из меню бота без номера проекта — видишь свои мультики, а не только пустую форму
      const moi = P ? [] : arr(L && L.proekty).filter((x) => x.po_shagam).slice(0, 3);
      const moiHtml = moi.length ? `<section class="anq-moi" aria-label="${T('Мои мультики')}"><h2>${T('Мои мультики')}</h2>${moi.map((x) => `<a class="anq-moj" href="#/multik?p=${esc(x.id)}">${x.kadr ? `<img src="${esc(absUrl(x.kadr))}" alt="" loading="lazy">` : '<span class="anq-moj-pusto" aria-hidden="true"></span>'}<span class="anq-moj-t"><b data-no-i18n>${esc(x.nazvanie || '')}</b><span>${T(x.gotov === '720p' ? 'Готов' : 'В работе')}</span></span></a>`).join('')}</section>` : '';
      return { html: `${moiHtml}<section class="anq-q">${h1(T(moi.length ? 'Новый мультик' : 'Расскажите историю'))}
        <p class="anq-p">${T('Одна-две фразы: кто и что делает.')}</p>
        <button type="button" class="anq-btn quiet" data-mic="anqidea" aria-label="${T('Нажмите и говорите')}">${T('Нажмите и говорите')}</button>
        <textarea id="anqidea" data-d="anqidea" rows="5" aria-label="${T('Ваша история')}" placeholder="${T('Или напишите здесь')}">${esc(ps['Идея'] || '')}</textarea>
        <p class="anq-p small" id="anqslysh" hidden></p>
        <p class="anq-hint" id="anqhint" hidden></p>
        ${sozdatErr ? oshibka(T('Не получилось сохранить. Попробуйте ещё раз.')) + knop('dalee', T('Попробовать ещё раз'), 'gl') : pomKnop('istoriya', 'anqidea', 'gl', 'Делай')}
        ${pomHtml('istoriya')}
        ${sozdatErr ? '' : knop('dalee', T('Дальше'), 'quiet')}</section>` };
    },
    kto: () => ({ html: `<section class="anq-q">${h1(T('Кто в мультике?'))}
      ${KTO_VID.map(([k, a]) => `<button type="button" class="anq-vyb" data-act="kto" data-k="${k}" aria-pressed="${!!P && !!polya(P.brif.ideya)['Герой'] && kto() === k}"><span>${T(a)}</span></button>`).join('')}</section>` }),
    foto: () => {
      if (busyGeroi()) return { html: `<section class="anq-q">${h1(T('Рисую героя по фото'))}${zhdu(T('Обычно около минуты'), true)}</section>` };
      const k = kto();
      if (k === 'tovar') return { html: `<section class="anq-q">${h1(T('Фото товара'))}
        <p class="anq-p">${T('Однотонный фон, без лишних предметов.')}</p>
        ${fotoKnopka('tovar', T('Выбрать фото'))}</section>` };
      const dvoe = k === 'dvoe';
      return { html: `<section class="anq-q">${h1(T(dvoe ? 'Два фото' : 'Ваше фото'))}
        <p class="anq-p">${T('Обычное фото, где видно лицо.')}</p>
        ${fotoKnopka('ya', T('Выбрать фото'))}
        ${dvoe ? `${fotoKnopka('dvoe', T('Фото близкого человека'))}<label class="anq-pole"><span>${T('Как его или её зовут?')}</span><input id="anqkto" data-d="anqkto" maxlength="40" placeholder="${T('Имя')}" autocomplete="off"></label>` : ''}
        <label class="anq-sogl"><input type="checkbox" id="anqsogl"><span>${T(dvoe ? 'Мы оба взрослые и согласны стать героями' : 'Мне есть 18 лет, на фото я')}</span></label>
        <p class="anq-p small">${T('Фото не хранится: остаётся только рисунок.')}</p>
        <p class="anq-hint" id="anqhint" hidden></p>
        ${knop('narisovat', `<span>${T(dvoe ? 'Нарисовать нас' : 'Нарисовать героя')}</span> · ${cena(cenaGeroj(dvoe ? 2 : 1))}`, 'gl')}</section>` };
    },
    pohozh: () => {
      const ocenka = arr(P.geroi_foto).find((g) => typeof g.pohozh === 'number');
      const b = busyGeroi();
      return { html: `<section class="anq-q">${h1(T('Похоже?'))}
        ${b ? zhdu(T('Рисую героя по фото…'), true) : ''}
        <div class="anq-kart-r">${heroCards()}</div>
        ${ocenka && ocenka.pohozh < 7 ? `<p class="anq-warn">${T('Похоже, не совсем.')}</p>` : ''}
        ${b ? '' : knop('pohozh-da', T('Да, похоже'), 'gl') + knop('pohozh-net', T('Нет, поправить'))}</section>` };
    },
    popravka: () => ({ html: `<section class="anq-q">${h1(T('Что поправить?'))}
      <button type="button" class="anq-btn quiet" data-mic="anqpop" aria-label="${T('Нажмите и говорите')}">${T('Нажмите и говорите')}</button>
      <textarea id="anqpop" data-d="anqpop" rows="3" aria-label="${T('Что поправить')}" placeholder="${T('Или напишите здесь')}"></textarea>
      <p class="anq-p small" id="anqslysh" hidden></p>
      <p class="anq-hint" id="anqhint" hidden></p>
      ${fotoMem.ya ? '' : fotoKnopka('ya', T('Выбрать фото'))}
      ${knop('perepisat', `<span>${T('Перерисовать')}</span> · ${cena(cenaGeroj(kto() === 'dvoe' ? 2 : 1))}`, 'gl')}</section>` }),
    detali: () => {
      const ps = polya(P.brif.ideya);
      return { html: `<section class="anq-q">${h1(T('Добавить детали'))}
        <p class="anq-p small">${T('Необязательно. Что не заполните, придумает сценарий.')}</p>
        <p class="anq-hint" id="anqhint" hidden></p>
        ${blok('anqpov', T('Что будет смешного?'), ps['Смешное'], 'povorot')}
        ${blok('anqmesto', T('Где это происходит?'), ps['Место'], 'mesto', fotoKnopka('mesto', T('Фото своего места')))}
        ${blok('anqkonec', T('Что сказать в конце?'), ps['Конец'], 'konec')}
        ${knop('detali-gotovo', T('Готово'), 'gl')}</section>` };
    },
    itog: () => {
      const f = polya(P.brif.ideya), k = kto();
      const rows = [[T('Герой'), T(k === 'dvoe' ? 'Вы и близкий человек' : k === 'tovar' ? 'Ваш товар' : 'Вы'), 'kto'], [T('Ваша история'), f['Идея'], 'istoriya']];
      if (f['Смешное'] || f['Место'] || f['Конец']) rows.push([T('Детали'), [f['Смешное'], f['Место'], f['Конец']].filter(Boolean).join('. '), 'detali']);
      const c = cenaKonveyer();
      if (P.plan && P.kadry_gotovy) return { html: `<section class="anq-q">${h1(T('Ваш мультик'))}
        <ul class="anq-itog">${rows.map(([a, b]) => `<li><span><b>${a}</b><span data-no-i18n>${esc(b || '—')}</span></span></li>`).join('')}</ul>
        <p class="anq-p small">${T('Сценарий готов. Другая история — новый мультик.')}</p>
        ${knop('vpered', T('Дальше'), 'gl')}</section>` };
      return { html: `<section class="anq-q">${h1(T('Всё верно?'))}
        <ul class="anq-itog">${rows.map(([a, b, v]) => `<li><span><b>${a}</b><span data-no-i18n>${esc(b || '—')}</span></span><button type="button" class="anq-tiho" data-act="izmenit" data-v="${v}">${T('Изменить')}</button></li>`).join('')}</ul>
        ${vsyaCena(c)}
        ${knop('itog', `<span>${T('Сделать мультик')}</span> · ${cena(c)}`, 'gl')}
        ${vsyaCena(c) ? `<p class="anq-p small">${T('Платите по шагам: перед каждым спросим.')}</p>${tolkoKuplennye(((P.ceny.video || {})[String(DLIT)] || {})['480p'] || 0)}` : ''}
        <button type="button" class="anq-tiho" data-act="detali">${T('Добавить детали (необязательно)')}</button></section>` };
    },
    kadry: () => {
      const err = arr(P.sceny).map((s) => s.kadr && s.kadr.error).filter(Boolean)[0];
      return { html: `<section class="anq-q">${h1(T('Рисую картинки к сценам'))}
        ${err ? oshibka(err) + knop('kadr-ret', T('Попробовать ещё раз'), 'gl') : zhdu('<span data-no-i18n>' + arr(P.sceny).filter((s) => ready(s.kadr)).length + ' / ' + arr(P.sceny).length + '</span>', true)}
        <p class="anq-p">${T('Можно закрыть страницу. Картинки дождутся вас здесь.')}</p>${kadrySetka()}</section>` };
    },
    kartinki: () => (P.kadry_ok ? { html: `<section class="anq-q">${h1(T('Картинки к сценам'))}${kadrySetka()}
      ${knop('vpered', T('Дальше'), 'gl')}</section>` } : { html: `<section class="anq-q">${h1(T('Нравятся картинки?'))}
      <p class="anq-p">${T('Если нравятся, снимем пробу.')}</p>${kadrySetka()}
      ${knop('da-kartinki', T('Да, нравится'), 'gl')}</section>` }),
    proba: () => {
      const err = arr(P.sceny).map((s) => s.video['480p'].error).filter(Boolean)[0];
      return { html: `<section class="anq-q">${h1(T('Снимем пробу?'))}
        ${snyatErr ? otkazHtml() : oshibka(err)}
        <p class="anq-p">${T('Черновой ролик, чтобы проверить движение.')}</p>
        ${tolkoKuplennye(cenaRes('480p'))}
        ${knop('proba', `<span>${T('Снять пробу')}</span> · ${cena(cenaRes('480p'))}`, 'gl')}</section>` };
    },
    zanyat: () => ({ html: `<section class="anq-q">${h1(T('Рисую мультик'))}${zhdu(esc(zanyat), true)}</section>` }),
    snimayu480: () => ({ html: `<section class="anq-q">${snimaetHtml('480p', T('Снимаю пробу'))}</section>` }),
    snimayu720: () => ({ html: `<section class="anq-q">${snimaetHtml('720p', T('Снимаю чёткий ролик'))}</section>` }),
    proba_gotova: () => (P.video_gotovo['720p'] || idetRes('720p') ? { html: `<section class="anq-q">${h1(T('Пробный ролик'))}
      ${roliksh('480p')}
      ${knop('vpered', T('Дальше'), 'gl')}</section>` } : { html: `<section class="anq-q">${h1(T('Нравится?'))}
      ${roliksh('480p')}
      ${otkazHtml()}${tolkoKuplennye(cenaRes('720p'))}
      ${knop('chistovoj', `<span>${T('Да, сделать чёткий')}</span> · ${cena(cenaRes('720p'))}`, 'gl')}
      ${ready(P.sborka['480p']) || (P.sborka['480p'] && P.sborka['480p'].error) ? knop('proba-eshche', `<span>${T('Снять пробу ещё раз')}</span> · ${cena(cenaVse('480p'))}`, 'quiet') : ''}</section>` }),
    gotovo: () => {
      const gotov = ready(P.sborka['720p']);
      return { html: `<section class="anq-q">${h1(T(gotov ? 'Готово!' : 'Почти готово'))}
        ${roliksh('720p')}
        ${gotov ? `<a class="anq-btn gl" href="${esc(absUrl(P.sborka['720p'].url))}" download="jasa-multik.mp4">${T('Сохранить в телефон')}</a>` : ''}
        ${gotov && !P.v_ocheredi ? knop('v-ochered', T('В очередь Instagram'), '') : ''}
        ${P.v_ocheredi ? `<p class="anq-p">${T('Ролик в очереди публикаций. Выложить его выберете там сами.')}</p>` : ''}
        <p class="anq-p small">${T('Подпись к посту уже написана:')}</p>
        <textarea readonly rows="4" id="anqpodpis" aria-label="${T('Подпись к посту')}" data-no-i18n>${esc(P.podpis || '')}</textarea>
        ${P.podpis ? knop('kopiya', T('Скопировать подпись'), '') : ''}
        ${knop('novyj', T('Сделать ещё один'), 'quiet')}</section>` };
    },
  };

  // ---------- стиль: крупно, контрастно, без прокрутки вбок ----------
  function style() {
    if (document.getElementById('anq-style')) return;
    const s = document.createElement('style'); s.id = 'anq-style';
    s.textContent = `
#anq{max-width:640px;font-size:20px;line-height:1.45;color:var(--text)}
#anq .anq-hod{margin:0 0 18px}#anq .anq-hod>span{font-size:20px;color:var(--muted)}#anq .anq-hod div{height:10px;border-radius:9px;background:var(--line);overflow:hidden;margin-top:8px}#anq .anq-hod i{display:block;height:100%;background:var(--accent);border-radius:9px;transition:width .3s var(--ease)}
#anq .anq-q{display:grid;gap:14px}
#anq h1{font:700 clamp(1.9rem,1.4rem + 2.2vw,2.5rem)/1.15 var(--disp);color:var(--ink);margin:0 0 6px;text-wrap:balance;outline:0}
#anq .anq-p{margin:0;font-size:20px;color:var(--text);max-width:60ch}#anq .anq-hint,#anq .anq-warn{font-size:20px;line-height:1.35;margin:0}#anq .anq-p.small,#anq .small{font-size:20px;color:var(--muted)}
#anq .anq-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:68px;border-radius:20px;border:2px solid var(--ink);background:var(--surface);color:var(--ink);font:600 20px/1.25 var(--body);padding:12px 20px;text-align:center;text-decoration:none;cursor:pointer}
#anq .anq-btn.gl{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}#anq .anq-conf .anq-btn{display:block;text-align:center;line-height:1.3}#anq .anq-lab{display:block;text-align:center;line-height:1.3}#anq .anq-pr{white-space:nowrap}
#anq .anq-btn.big{min-height:88px;font-size:22px}
#anq .anq-btn.quiet{background:var(--surface-2);border-color:var(--line)}
#anq .anq-btn:disabled{opacity:.8;cursor:default}
#anq .anq-btn:focus-visible,#anq .anq-vyb:focus-visible,#anq .anq-tiho:focus-visible,#anq textarea:focus-visible,#anq input:focus-visible{outline:4px solid var(--ink);outline-offset:3px}
#anq .anq-vyb{display:block;width:100%;text-align:left;min-height:72px;border-radius:20px;border:2px solid var(--line);background:var(--surface);color:var(--ink);font:600 20px/1.3 var(--body);padding:14px 20px;cursor:pointer}
#anq .anq-vyb small{display:block;font:400 20px/1.35 var(--body);color:var(--muted);margin-top:4px}
#anq .anq-vyb:hover{border-color:var(--ink)}#anq .anq-vyb[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft);box-shadow:inset 0 0 0 2px var(--accent)}
#anq .anq-tiho{background:none;border:0;color:var(--ink);text-decoration:underline;text-underline-offset:4px;min-height:48px;padding:0 6px;cursor:pointer;font:500 20px/1.3 var(--body);justify-self:start}
#anq .anq-nazad-w{margin:0 0 4px}
#anq .anq-pole{display:grid;gap:6px;font-size:20px;color:var(--ink)}
#anq textarea,#anq .anq-pole input{width:100%;border:2px solid var(--ink);border-radius:20px;background:var(--field);color:var(--ink);font:400 20px/1.45 var(--body);padding:14px 16px;resize:vertical;min-height:64px}
#anq .anq-pole input{min-height:60px}
#anq textarea[readonly]{font-size:20px;min-height:110px}
#anq .anq-sogl{display:flex;gap:14px;align-items:flex-start;font-size:20px;cursor:pointer;min-height:48px;color:var(--ink)}#anq .anq-sogl input{width:30px;height:30px;flex:none;accent-color:var(--accent);margin:2px 0 0}
#anq .anq-hint,#anq .anq-warn{color:var(--ink);background:var(--warn-soft);border-radius:14px;padding:12px 16px;font-size:20px}
#anq .anq-conf{display:grid;gap:12px;background:var(--surface-2);border:2px solid var(--ink);border-radius:22px;padding:18px;margin-bottom:6px}
#anq .anq-big{font-size:20px;color:var(--ink);margin:0}
#anq .anq-zhdu{display:flex;gap:12px;align-items:center;color:var(--muted);font-size:20px;min-height:64px}#anq .anq-zhdu.big{min-height:88px}
#anq .spin{width:26px;height:26px;flex:none;border-width:3px}
#anq .anq-kart-r{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}
#anq .anq-kart-w{margin:0;display:grid;gap:6px}#anq .anq-kart{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:18px;border:2px solid var(--line);display:block;cursor:zoom-in;background:var(--surface)}
#anq .anq-kart-w figcaption{font-size:20px;color:var(--muted)}
#anq .anq-prev{width:120px;height:120px;object-fit:cover;border-radius:14px;display:block}
#anq .anq-itog{list-style:none;margin:0;padding:0;border-top:2px solid var(--line)}#anq .anq-itog li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 14px;align-items:center;border-bottom:2px solid var(--line);padding:12px 0}
#anq .anq-itog b{display:block;font-size:20px;font-weight:500;color:var(--muted)}
#anq .anq-ceny{list-style:none;margin:0;padding:0;display:grid;gap:8px;font-size:20px}#anq .anq-ceny li{display:flex;justify-content:space-between;gap:14px;align-items:baseline}#anq .anq-ceny li.vsego{border-top:2px solid var(--line);padding-top:10px;font-weight:600}
#anq .anq-prin{display:grid;gap:10px}#anq .anq-pol{height:12px;border-radius:99px;background:var(--line);overflow:hidden}#anq .anq-pol i{display:block;width:40%;height:100%;border-radius:99px;background:var(--accent);animation:mkpol 1.6s ease-in-out infinite}
@keyframes mkpol{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
#anq .anq-video{width:100%;max-width:320px;aspect-ratio:9/16;border-radius:18px;background:#000;display:block}
#anq .anq-pomk{display:grid;gap:12px;background:var(--surface-2);border:2px solid var(--accent);border-radius:22px;padding:16px}
#anq .anq-text{margin:0;font-size:22px;line-height:1.4;color:var(--ink)}
#anq .anq-pomrow{display:grid;gap:10px}
#anq .anq-blok{display:grid;gap:10px;padding-bottom:12px;border-bottom:2px solid var(--line)}
#anq .anq-rec{width:16px;height:16px;flex:none;border-radius:50%;background:#d92d20;animation:mkrec 1.1s ease-in-out infinite}
@keyframes mkrec{0%,100%{opacity:1}50%{opacity:.25}}
#anq .anq-btn.zapis{border-color:#d92d20;background:var(--surface)}
#anq .anq-moi{display:grid;gap:10px;margin:0 0 26px;padding-bottom:22px;border-bottom:2px solid var(--line)}#anq .anq-moi h2{font:600 22px/1.2 var(--disp);color:var(--ink);margin:0}
#anq .anq-moj{display:grid;grid-template-columns:72px minmax(0,1fr);gap:14px;align-items:center;min-height:72px;padding:8px;border-radius:18px;border:2px solid var(--line);background:var(--surface);color:var(--ink);text-decoration:none}
#anq .anq-moj:hover{border-color:var(--ink)}#anq .anq-moj:focus-visible{outline:4px solid var(--ink);outline-offset:3px}
#anq .anq-moj img,#anq .anq-moj-pusto{width:72px;height:72px;object-fit:cover;border-radius:12px;background:var(--surface-2);display:block}
#anq .anq-moj-t{display:grid;gap:2px;min-width:0}#anq .anq-moj-t b{font-weight:600;font-size:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#anq .anq-moj-t span{font-size:18px;color:var(--muted)}
@media (max-width:640px){#anq .anq-kart-r{grid-template-columns:1fr 1fr}}
@media (prefers-reduced-motion:reduce){#anq .anq-rec{animation:none}#anq .anq-pol i{animation:none;width:100%;opacity:.5}#anq .spin{animation:none}#anq .anq-hod i{transition:none}}
`;
    document.head.appendChild(s);
  }

  J.routes.multik = screen;
  if ((location.hash || '').startsWith('#/multik')) J.route();
})();
