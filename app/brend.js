/* JASA · Карта бренда (28.10.2026). Папки-отделы бренда, файлы, помощник; генерация берёт всё отсюда сама.
   Подключается после app.js и заменяет экран «Мой бренд». Зависит от window.JASA. */
(function () {
  'use strict';
  const J = window.JASA; if (!J) return;
  const { api, esc, toast, voice, spend, $, $$, arr, lightbox, S, store, topbar, toB64, trimAlpha, loadImg, API_BASE } = J;
  let D = null;          // ответ /api/brend
  let cur = 'golos';     // открытая папка
  let lastQ = [];        // вопросы помощника

  const B = () => (D && D.brands.find((b) => b.id === D.active)) || null;
  const sec = (b, kod) => (b.sections[kod] || (b.custom || []).find((c) => c.kod === kod) || { fields: {}, files: [] });
  const sch = (kod) => (D.schema.find((s) => s.kod === kod) || { kod, name: ((B().custom || []).find((c) => c.kod === kod) || {}).name || 'Папка', opis: 'Своя папка: всё, что агенты должны знать. Текст попадёт в контекст каждого поста.', files: true, agent: 'все агенты', fields: [{ key: 'tekst', label: 'Содержимое', hint: 'заметки, правила, факты' }] });

  const logoOf = (b) => { const f = b && b.sections && b.sections.logo && b.sections.logo.files; return f && f[0] && f[0].url ? f[0].url : null; };

  function remember(b) {
    S.brandId = b ? b.id : null; S.brandName = b ? b.name : null;
    S.brandLogo = logoOf(b); store.set('brandLogo', S.brandLogo);   // 13.12: лого в шапке вместо буквы
    /* 10.11: адрес, запись и часы из папки «Призыв и контакты» — лист «Создать» показывает, что они уже есть */
    const kf = (b && b.sections && b.sections.kontakty && b.sections.kontakty.fields) || {}; const one = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    S.brandFakty = b ? { adres: one(kf.adres), kontakt: one(kf.ssylki), chasy: one(kf.chasy) } : null; store.set('brandFakty', S.brandFakty);
    if (b && J.openSec) J.openSec('brend');
    store.set('brandId', S.brandId); store.set('brandName', S.brandName);
    if (J.drawHead) J.drawHead();
  }

  async function load() {
    D = await api('/api/brend');
    if (!D.active && D.brands.length) D.active = D.brands[0].id;
    remember(B()); lastQ = arr(D.voprosy);
  }

  async function screen() {
    const main = $('#main');
    main.innerHTML = topbar('Мой бренд') + '<div id="bk"><div class="working"><span class="spin"></span><span>Открываю карту…</span></div></div>';
    try { await load(); } catch (e) { $('#bk').innerHTML = `<div class="warn">${esc(e.message)}</div>`; return; }
    draw();
  }

  function draw() {
    const box = $('#bk'); if (!box) return;
    const b = B();
    if (!b) { quickStart(box); return; }
    const all = D.schema.map((s) => s.kod).concat((b.custom || []).map((c) => c.kod));
    if (!all.includes(cur)) cur = all[0];
    box.innerHTML = `
      <div class="bhead">
        <div class="ring sm" style="--v:${b.percent}"><b>${b.percent}<small>%</small></b></div>
        <div style="min-width:0"><div class="bsel"><select id="bsel">${D.brands.map((x) => `<option value="${esc(x.id)}" ${x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
          <button class="chip" id="bnew">+ Бренд</button>${arr(D.shablony).includes('welluma') && !D.brands.some((x) => x.name === 'Welluma') ? '<button class="chip" id="btpl">Карта Welluma</button>' : ''}</div>
          <p class="small muted" style="margin-top:6px">${b.percent < 30 ? 'Основа есть — посты уже пишутся от вашего имени. Дальше по желанию: каждая папка делает их точнее.' : 'Заполнено на ' + b.percent + ' %. Всё отсюда JASA берёт сама — в боте и на сайте.'} ${S.useBrend ? '' : '<b>Сейчас выключено: посты пишутся без вашего стиля.</b>'}</p></div>
        <label class="btoggle"><input type="checkbox" id="buse" ${S.useBrend ? 'checked' : ''}> писать в моём стиле</label>
      </div>
      <div class="bgrid">
        <nav class="bnav">${D.schema.map((s) => navItem(b, s.kod, s.name)).join('')}
          ${(b.custom || []).map((c) => navItem(b, c.kod, c.name)).join('')}
          <button class="bnew-folder" id="bfold">+ Своя папка</button></nav>
        <section class="card beditor" id="bed"></section>
        <aside class="card bassist" id="bas"></aside>
      </div>`;
    $('#bsel').onchange = async (e) => { await api('/api/brend/aktivnyj', { bid: e.target.value }); await load(); draw(); };
    $('#bnew').onclick = newBrand; const t = $('#btpl'); if (t) t.onclick = () => template('welluma');
    $('#buse').onchange = (e) => { S.useBrend = e.target.checked; store.set('useBrend', S.useBrend); draw(); };
    $('#bfold').onclick = async () => { const name = await J.prompt('Название папки (например: «Отзывы клиентов», «Сезонные акции»)'); if (!name) return; try { const r = await api('/api/brend/papka', { bid: b.id, name }); await load(); cur = r.papka.kod; draw(); } catch (e) { toast(e.message); } };
    $$('.bnav a').forEach((a) => { a.onclick = (e) => { e.preventDefault(); cur = a.dataset.kod; draw(); }; });
    editor(b); assistant(b);
  }

  function navItem(b, kod, name) {
    const st = (b.sost || {})[kod]; const s = sec(b, kod);
    const filled = st ? (st.fields > 0 || st.files > 0) : (Object.values(s.fields || {}).some((v) => String(v).trim()) || arr(s.files).length);
    const full = st ? (st.fields >= st.of && (!sch(kod).files || st.files > 0)) : filled;
    return `<a href="#" data-kod="${esc(kod)}" class="${kod === cur ? 'on' : ''}"><i class="st ${full ? 'full' : filled ? 'part' : ''}"></i><span>${esc(name)}</span>${arr(s.files).length ? `<em>${arr(s.files).length}</em>` : ''}</a>`;
  }

  function editor(b) {
    const s = sch(cur); const d = sec(b, cur); const ed = $('#bed');
    ed.innerHTML = `<span class="caps">Папка · используют: ${esc(String(s.agent || '').replace(/промптер/gi, 'художник'))}</span><h3 style="margin:6px 0 6px">${esc(s.name)}</h3><p class="small muted">${esc(s.opis)}</p>
      <div class="bfields">${s.fields.map((f) => `<div class="field"><label for="f_${esc(f.key)}">${esc(f.label)}</label><textarea id="f_${esc(f.key)}" data-key="${esc(f.key)}" rows="${cur === 'primery' ? 9 : 2}" placeholder="${esc(f.hint || '')}">${esc((d.fields || {})[f.key] || '')}</textarea></div>`).join('')}</div>
      ${s.files ? `<div class="bfiles"><div class="caps" style="margin:6px 0 8px">Файлы · ${arr(d.files).length}</div><div class="bthumbs">${arr(d.files).map((f) => `<div class="bthumb ${cur === 'logo' ? 'checker' : ''}"><img src="${esc(J.absUrl(f.url))}" alt="${esc(f.name)}" loading="lazy" crossorigin="anonymous"><button class="bx" data-fid="${esc(f.id)}" title="Удалить">×</button><small>${esc(f.name || '')}</small></div>`).join('')}
        <label class="bthumb badd"><input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden id="bfile"><span>+ Загрузить</span><small>${cur === 'logo' ? 'PNG с прозрачным фоном, края обрежем сами' : 'PNG, JPEG, WEBP до 9 МБ'}</small></label></div></div>` : ''}
      <div class="dim small" style="margin-top:12px" id="bsaved">Сохраняется само, когда вы выходите из поля.</div>`;
    $$('textarea', ed).forEach((ta) => ta.addEventListener('change', () => saveField(b, ta)));
    /* 10.11: поле растёт по тексту — короткие (адрес, часы) не занимают пол-экрана */
    const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 480) + 'px'; };
    $$('.bfields textarea', ed).forEach((ta) => { grow(ta); ta.addEventListener('input', () => grow(ta)); });
    const fi = $('#bfile'); if (fi) fi.onchange = () => upload(b, Array.from(fi.files || []));
    $$('.bx', ed).forEach((x) => { x.onclick = async (e) => { e.stopPropagation(); if (!(await J.confirm('Удалить файл из карты?'))) return; try { await api('/api/brend/fajl-udalit', { bid: b.id, kod: cur, fid: x.dataset.fid }); await load(); draw(); } catch (er) { toast(er.message); } }; });
    $$('.bthumb img', ed).forEach((im) => { im.onclick = () => lightbox(im.src, im.alt); });
  }

  async function saveField(b, ta) {
    try {
      const r = await api('/api/brend/sohranit', { bid: b.id, kod: cur, polya: { [ta.dataset.key]: ta.value } });
      const i = D.brands.findIndex((x) => x.id === b.id); D.brands[i] = r.brand; if (r.brand.id === D.active) remember(r.brand);
      $('#bsaved').textContent = 'Сохранено · ' + new Date().toLocaleTimeString().slice(0, 5);
      $$('.bnav a').forEach((a) => { if (a.dataset.kod === cur) a.outerHTML = navItem(r.brand, cur, a.querySelector('span').textContent); });
      $$('.bnav a').forEach((a) => { a.onclick = (e) => { e.preventDefault(); cur = a.dataset.kod; draw(); }; });
      const ring = $('.bhead .ring'); if (ring) { ring.style.setProperty('--v', r.brand.percent); ring.querySelector('b').innerHTML = r.brand.percent + '<small>%</small>'; }
    } catch (e) { toast(e.message); }
  }

  async function prepare(file, kod) {
    if (file.size > 25e6) throw new Error('файл больше 25 МБ: ' + file.name);
    const url = URL.createObjectURL(file); const im = await loadImg(url);
    let c;
    if (kod === 'logo') {
      c = trimAlpha(im);
      const k = Math.min(1, 2048 / Math.max(c.width, c.height));
      if (k < 1) { const s2 = document.createElement('canvas'); s2.width = Math.round(c.width * k); s2.height = Math.round(c.height * k); s2.getContext('2d').drawImage(c, 0, 0, s2.width, s2.height); c = s2; }
    } else { c = document.createElement('canvas'); const k = Math.min(1, 2048 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); }
    URL.revokeObjectURL(url);
    const mime = kod === 'logo' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((res) => c.toBlob(res, mime, 0.9));
    return { b64: await toB64(blob), mime, name: file.name.slice(0, 80) };
  }

  async function upload(b, files) {
    if (!files.length) return;
    const kod = cur;   // пользователь может переключить папку, пока файлы грузятся
    if (D.guest) { toast('Файлы — после входа через Telegram (раздел «Кабинет»)'); return; }
    if (kod === 'lica' && !(await J.confirm('Люди на фото согласны, что их лицо используют для картинок бренда? Фото детей сюда не загружаем.'))) return;
    toast('Загружаю ' + files.length + '…');
    for (const f of files.slice(0, 8)) {
      try { await api('/api/brend/fajl', { bid: b.id, kod, fajl: await prepare(f, kod) }); } catch (e) { toast(f.name + ': ' + e.message); }
    }
    await load(); draw();
  }

  function assistant(b) {
    const as = $('#bas');
    as.innerHTML = `<span class="caps">Помощник собирает карту</span>
      <p class="small muted" style="margin:6px 0 10px">Вставьте посты, описание, текст презентации или ссылку на сайт — помощник разложит всё по папкам. Пустые поля заполнит, ваши не тронет.</p>
      <textarea id="bmat" rows="6" placeholder="3–5 постов целиком, о чём бренд, что продаёте, кому…"></textarea>
      <input id="bsite" placeholder="Сайт (необязательно): https://…" style="margin-top:8px">
      <div style="display:flex;gap:8px;align-items:center;margin-top:10px"><button class="btn sm accent" id="bgo">Собрать · ≈6 кр</button><button class="icobtn" id="bmic" title="Рассказать голосом"><svg><use href="#i-mic"/></svg></button></div>
      <div id="bres" class="small" style="margin-top:10px"></div>
      <div class="caps" style="margin-top:18px">Чего не хватает${lastQ.length ? ' · ' + lastQ.length : ''}</div>
      <div id="bq">${lastQ.length ? lastQ.map((q, i) => `<div class="bqi"><a href="#" class="bqk" data-kod="${esc(q.kod)}">${esc((D.schema.find((s) => s.kod === q.kod) || {}).name || q.kod)}</a><p>${esc(q.vopros)}</p><div class="inrow"><input data-i="${i}" placeholder="Ответ или голосом"><button class="icobtn qmic" data-i="${i}"><svg><use href="#i-mic"/></svg></button><button class="btn sm quiet qgo" data-i="${i}">→</button></div></div>`).join('') : '<p class="small muted" style="margin-top:6px">Всё главное заполнено. Добавляйте примеры постов — так слог точнее.</p>'}</div>`;
    voice($('#bmic'), (t) => { const m = $('#bmat'); m.value = (m.value ? m.value + '\n' : '') + t; });
    $('#bgo').onclick = () => sobrat(b);
    $$('.qmic', as).forEach((btn) => voice(btn, (t) => { const i = $(`input[data-i="${btn.dataset.i}"]`, as); i.value = (i.value ? i.value + ' ' : '') + t; }));
    $$('.qgo', as).forEach((btn) => { btn.onclick = () => otvet(b, +btn.dataset.i); });
    $$('.bqk', as).forEach((a) => { a.onclick = (e) => { e.preventDefault(); cur = a.dataset.kod; draw(); }; });
  }

  async function sobrat(b) {
    const material = $('#bmat').value.trim(); const sajt = $('#bsite').value.trim();
    if (material.length < 80 && !sajt) { toast('Нужно хотя бы несколько абзацев или ссылка на сайт'); return; }
    const btn = $('#bgo'); btn.disabled = true; btn.textContent = 'Раскладываю по папкам…';
    try {
      const r = await api('/api/brend/sobrat', { bid: b.id, material, sajt });
      spend(r.kredity, r.ostatok); lastQ = arr(r.voprosy);
      await load(); draw();
      $('#bres').innerHTML = `<b>Заполнено полей: ${arr(r.zapolneno).length}.</b> ${esc(r.itog || '')}` + (r.materialy_obrezany ? `<p class="small muted" style="margin-top:6px">Прочитали первые ${esc(Number(r.prochitano_znakov || 12000).toLocaleString('ru-RU'))} знаков. Остальное вставьте вторым заходом — заполним пустые поля.</p>` : '');
    } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Собрать · ≈6 кр'; }
  }

  async function otvet(b, i) {
    const q = lastQ[i]; const inp = $(`#bas input[data-i="${i}"]`); const val = (inp.value || '').trim();
    if (!val) { inp.focus(); return; }
    inp.disabled = true;
    try {
      const r = await api('/api/brend/otvet', { bid: b.id, kod: q.kod, vopros: q.vopros, otvet: val });
      spend(r.kredity, r.ostatok);
      lastQ = arr(r.voprosy); if (r.sleduyushchij && !lastQ.some((x) => x.vopros === r.sleduyushchij)) lastQ.unshift({ kod: q.kod, vopros: r.sleduyushchij });
      await load(); cur = q.kod; draw(); toast('Внесено в «' + ((D.schema.find((s) => s.kod === q.kod) || {}).name || q.kod) + '»');
    } catch (e) { toast(e.message); inp.disabled = false; }
  }

  // Первый раз — две строки и лого по желанию. Остальные папки человек заполняет потом сам, если захочет.
  function quickStart(box) {
    const head = '<section style="max-width:620px"><h2>Пишем вашим голосом</h2><p class="muted" style="margin-top:10px">Три ответа сейчас — остальное потом и по желанию.</p></section>';
    if (D.guest) { box.innerHTML = head + '<a class="btn accent" href="#/kabinet" style="margin-top:16px">Войти через Telegram</a><p class="dim small" style="margin-top:10px">Бренд сохраняется за вами — поэтому нужен вход.</p>'; return; }
    box.innerHTML = head + `<form class="card qsform" id="qsf" autocomplete="off" style="max-width:620px;margin-top:18px">
      <div class="field"><label for="qn">Как называетесь</label><input id="qn" placeholder="Кофейня «Тыква», блог @aigerim_style" required maxlength="60"></div>
      <div class="field"><label for="qf">Чем занимаетесь и для кого</label><div class="inrow"><input id="qf" placeholder="Варим кофе для студентов у КазНУ, недорого и быстро" maxlength="200"><button type="button" class="icobtn" id="qmic" title="Сказать голосом"><svg><use href="#i-mic"/></svg></button></div></div>
      <div class="field"><label>Как говорите с клиентами</label><div class="chips" id="qt">${[['На «ты», просто', 'простой, дружеский', 'на «ты»'], ['На «вы», вежливо', 'вежливый, спокойный', 'на «вы»'], ['С юмором', 'лёгкий, с юмором', 'на «ты»']].map(([l, t, o], i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-ton="${t}" data-ob="${o}">${l}</button>`).join('')}</div></div>
      <div class="field"><label>Лого <span class="dim">— по желанию, PNG без фона</span></label><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><input id="ql" type="file" accept="image/png,image/jpeg,image/webp" hidden><label for="ql" class="file-btn">Загрузить лого</label><span class="file-name" id="qln"></span></div></div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn accent" type="submit">Сохранить</button>${arr(D.shablony).includes('welluma') ? '<button class="btn quiet" type="button" id="btpl">Карта Welluma</button>' : ''}</div></form>`;
    $('#qt').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (!c) return; $$('#qt .chip').forEach((x) => x.classList.toggle('on', x === c)); });
    voice($('#qmic'), (t) => { const f = $('#qf'); f.value = (f.value ? f.value + ' ' : '') + t; });
    $('#ql').addEventListener('change', () => { const f = $('#ql').files[0]; $('#qln').textContent = f ? f.name : ''; });   // 09.11: своя кнопка вместо системного «Choose File»
    const t = $('#btpl'); if (t) t.onclick = () => template('welluma');
    $('#qsf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#qsf [type=submit]'); btn.disabled = true; btn.textContent = 'Сохраняю…';
      try {
        const r = await api('/api/brend/sozdat', { name: $('#qn').value.trim() });
        const bid = r.brand.id; const fraza = $('#qf').value.trim();
        if (fraza) await api('/api/brend/sohranit', { bid, kod: 'missiya', polya: { odnoj_frazoj: fraza } });
        const ton = $('#qt .chip.on'); if (ton) await api('/api/brend/sohranit', { bid, kod: 'golos', polya: { ton: ton.dataset.ton, obrashchenie: ton.dataset.ob } });
        const file = $('#ql').files[0];
        if (file) { try { await api('/api/brend/fajl', { bid, kod: 'logo', fajl: await prepare(file, 'logo') }); } catch (er) { toast('Лого: ' + er.message); } }
        await load(); cur = 'missiya'; draw();
        toast('Готово. Следующий пост — уже в вашем стиле');
      } catch (er) { toast(er.message); btn.disabled = false; btn.textContent = 'Сохранить'; }
    });
  }

  async function newBrand() {
    const name = await J.prompt('Как называется бренд или блог?'); if (!name) return;
    try { await api('/api/brend/sozdat', { name }); await load(); cur = 'golos'; draw(); } catch (e) { toast(e.message); }
  }
  async function template(kod) {
    const otp = window.JASA.zanyato(document.getElementById('btpl'), 'Собираю…');   // 12.12: видно, что нажатие принято; второе нажатие не создаёт вторую карту
    try { await api('/api/brend/shablon', { kod }); await load(); cur = 'logo'; draw(); toast('Карта Welluma собрана: лого, палитра, голос, право'); } catch (e) { otp(); toast(e.message); }
  }

  /* 07.12 · Александр: нажал на название бренда в шапке — хочет видеть все свои бренды и переходить между ними.
     Имя бренда в шапке открывает лист «Мои бренды»; выбранный бренд становится рабочим везде (сервер помнит выбор). */
  let vyborIdet = false;
  async function vybor() {
    if (vyborIdet) return; vyborIdet = true;
    try { await load(); } catch (e) { toast(e.message); return; } finally { vyborIdet = false; }
    if (!D.brands.length) { location.hash = '#/brend'; return; }
    const row = (x) => { const on = x.id === D.active; return `<button type="button" class="bs-row ${on ? 'on' : ''}" data-bid="${esc(x.id)}" aria-pressed="${on}">${J.brandAva(x.name, logoOf(x))}<span class="tx"><b data-no-i18n>${esc(x.name)}</b><small>${on ? 'Сейчас пишем от него' : 'Перейти к этому бренду'}</small></span>${on ? '<svg class="ic bv-ok" aria-hidden="true"><use href="#i-check"/></svg>' : ''}</button>`; };
    const s = J.bsheet(`${J.bsHead('Мои бренды')}<div class="bvybor">${D.brands.map(row).join('')}</div>${B() && !logoOf(B()) ? `<label class="bs-link bv-logo"><input type="file" accept="image/png,image/jpeg,image/webp" hidden data-blogo><span>+ Загрузить лого: ${esc(B().name)}</span></label>` : ''}<button type="button" class="btn accent bv-new" data-bnew>+ Новый бренд</button><a class="bs-link" href="#/brend" data-bs-close>Открыть карту бренда</a>`);
    /* 13.12 · Александр: у бренда без лого — загрузка прямо отсюда, без похода в карту бренда. Пока файл идёт, строка говорит об этом. */
    s.el.addEventListener('change', async (e) => {
      const inp = e.target.closest('[data-blogo]'); const file = inp && inp.files[0]; if (!file) return;
      const sp = inp.parentNode.querySelector('span'); const bylo = sp.innerHTML;
      inp.disabled = true; sp.innerHTML = '<span class="spin"></span> Загружаю лого…';
      try { await api('/api/brend/fajl', { bid: D.active, kod: 'logo', fajl: await prepare(file, 'logo') }); await load(); }
      catch (er) { toast('Лого не загрузилось: ' + er.message); inp.disabled = false; inp.value = ''; sp.innerHTML = bylo; return; }
      toast('Лого загружено'); s.close();
      if ((location.hash || '').startsWith('#/brend')) J.route();
      vybor();   // список открывается заново — уже с лого
    });
    const zamok = (v) => $$('[data-bid]', s.el).forEach((x) => { x.disabled = v; });
    s.el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-bnew]')) {
        s.close(); const name = await J.prompt('Как называется бренд или блог?'); if (!name) return;
        try { await api('/api/brend/sozdat', { name }); await load(); cur = 'golos'; } catch (er) { toast(er.message); return; }
        if ((location.hash || '').startsWith('#/brend')) J.route(); else location.hash = '#/brend';
        return;
      }
      const r = e.target.closest('[data-bid]'); if (!r || r.disabled) return;
      if (r.dataset.bid === D.active) { s.close(); return; }
      zamok(true);
      try { await api('/api/brend/aktivnyj', { bid: r.dataset.bid }); await load(); cur = 'golos'; } catch (er) { toast(er.message); zamok(false); return; }
      s.close(); J.route();   // шапка, пилюля на «Создать» и карта бренда — уже от нового бренда
    });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('#mproj'); if (!a || a.getAttribute('href') !== '#/brend' || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); vybor();
  });

  J.routes.brend = screen;
  if ((location.hash || '').startsWith('#/brend')) J.route();
  // имя активного бренда для пилюли на «Создать» — сразу при загрузке
  api('/api/brend').then((d) => { D = d; if (!D.active && D.brands.length) D.active = D.brands[0].id; remember(B()); }).catch(() => {});
})();
