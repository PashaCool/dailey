(function () {
  'use strict';

  var Cycle = window.Cycle;
  var STORAGE_KEY = 'care-calendar:v1';

  var MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  var WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  var WEEKDAYS_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

  var BUILTIN_PHASES = [
    { id: 'period', name: 'Бережный период', color: '#e63946', builtin: true },
    { id: 'luteal', name: 'Лютеиновая фаза', color: '#7c5cf0', builtin: true },
    { id: 'ovulation', name: 'Овуляция', color: '#2f8fff', builtin: true }
  ];
  var PALETTE = ['#e8792b', '#2fb36f', '#e0a800', '#d63384', '#0dcaf0', '#6c757d', '#8e44ad', '#16a085'];

  var state = load();
  var now = new Date();
  var viewYear = now.getFullYear();
  var viewMonth = now.getMonth();
  var selectedISO = Cycle.todayISO();
  var sheetPhase = 'period';
  var importSelected = new Set();
  var newPhaseColor = PALETTE[0];
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function clonePhase(p) {
    return { id: p.id, name: p.name, color: p.color, builtin: !!p.builtin };
  }

  function validColor(c) {
    return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : null;
  }

  function defaults() {
    return {
      profile: { flowers: '', sweets: '', foods: '', avoid: '', support: '', extras: '' },
      spans: [],
      phaseTypes: BUILTIN_PHASES.map(clonePhase),
      settings: { cycleLength: 28, periodLength: 5 }
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return sanitize(JSON.parse(raw));
      var adopted = adoptExisting();
      if (adopted) return adopted;
      return defaults();
    } catch (e) {
      return defaults();
    }
  }

  // One-time pickup of data saved by earlier builds under another key.
  // Looks at the shape of the stored value, so no old key name is hardcoded.
  function looksLikeState(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (Array.isArray(obj.spans) || Array.isArray(obj.periods)) return true;
    if (obj.profile && typeof obj.profile === 'object') return true;
    if (Array.isArray(obj.phaseTypes)) return true;
    return false;
  }

  function adoptExisting() {
    var best = null;
    var bestKey = null;
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key === STORAGE_KEY) continue;
      try {
        var parsed = JSON.parse(localStorage.getItem(key));
        if (!looksLikeState(parsed)) continue;
        var clean = sanitize(parsed);
        if (!best || clean.spans.length > best.spans.length) { best = clean; bestKey = key; }
      } catch (e) { /* stored value is not JSON from this app */ }
    }
    if (!best) return null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(best));
      if (bestKey) localStorage.removeItem(bestKey);
    } catch (e) { /* ignore */ }
    return best;
  }

  function sanitize(parsed) {
    var out = defaults();
    if (!parsed || typeof parsed !== 'object') return out;

    if (parsed.profile && typeof parsed.profile === 'object') {
      Object.keys(out.profile).forEach(function (k) {
        if (typeof parsed.profile[k] === 'string') out.profile[k] = parsed.profile[k];
      });
    }

    if (parsed.settings && typeof parsed.settings === 'object') {
      var cl = Number(parsed.settings.cycleLength);
      var pl = Number(parsed.settings.periodLength);
      if (cl >= 15 && cl <= 60) out.settings.cycleLength = Math.round(cl);
      if (pl >= 1 && pl <= 10) out.settings.periodLength = Math.round(pl);
    }

    if (Array.isArray(parsed.phaseTypes)) {
      parsed.phaseTypes.forEach(function (pt) {
        if (!pt || !pt.id) return;
        var id = String(pt.id);
        if (out.phaseTypes.some(function (x) { return x.id === id; })) return;
        out.phaseTypes.push({
          id: id,
          name: String(pt.name || 'Фаза').slice(0, 24),
          color: validColor(pt.color) || PALETTE[0],
          builtin: false
        });
      });
    }

    var valid = {};
    out.phaseTypes.forEach(function (p) { valid[p.id] = true; });

    if (Array.isArray(parsed.spans)) {
      out.spans = parsed.spans.map(function (s) {
        if (!s || !s.type || !valid[s.type] || !Cycle.toDate(s.start)) return null;
        var start = Cycle.toISO(s.start);
        var end = s.end && Cycle.toDate(s.end) ? Cycle.toISO(s.end) : null;
        if (end && end < start) end = null;
        return { id: String(s.id || uid()), type: String(s.type), start: start, end: end };
      }).filter(Boolean);
    } else if (Array.isArray(parsed.periods)) {
      out.spans = parsed.periods.filter(function (p) {
        return p && Cycle.toDate(p.start);
      }).map(function (p) {
        return {
          id: uid(),
          type: 'period',
          start: Cycle.toISO(p.start),
          end: p.end && Cycle.toDate(p.end) ? Cycle.toISO(p.end) : null
        };
      });
    }

    return out;
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2400);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100;
    var b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }

  function formatDate(iso) {
    var d = Cycle.toDate(iso);
    if (!d) return iso;
    return d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ', ' + WEEKDAYS_FULL[(d.getDay() + 6) % 7];
  }

  function formatShort(iso) {
    var d = Cycle.toDate(iso);
    if (!d) return iso;
    return d.getDate() + ' ' + MONTHS_GEN[d.getMonth()];
  }

  function phaseById(id) {
    for (var i = 0; i < state.phaseTypes.length; i++) {
      if (state.phaseTypes[i].id === id) return state.phaseTypes[i];
    }
    return null;
  }

  function periodStarts() {
    return state.spans
      .filter(function (s) { return s.type === 'period'; })
      .map(function (s) { return s.start; });
  }

  function getModel() {
    return Cycle.buildModel({
      starts: periodStarts(),
      cycleLength: state.settings.cycleLength,
      periodLength: state.settings.periodLength
    });
  }

  function isPeriodStart(iso) {
    return state.spans.some(function (s) { return s.type === 'period' && s.start === iso; });
  }

  function periodWindowEnd(s) {
    return s.end || (s.type === 'period' ? Cycle.addDays(s.start, state.settings.periodLength - 1) : s.start);
  }

  function spanAt(iso, type) {
    var found = null;
    state.spans.forEach(function (s) {
      if (type && s.type !== type) return;
      if (iso >= s.start && iso <= periodWindowEnd(s)) found = s;
    });
    return found;
  }

  function spanLimitDays(type) {
    return type === 'period' ? 10 : 45;
  }

  function latestSpan(iso, type, onlyOpen) {
    var list = state.spans.filter(function (s) {
      if (s.start > iso) return false;
      if (type && s.type !== type) return false;
      if (onlyOpen && s.end) return false;
      return Cycle.diffDays(s.start, iso) <= spanLimitDays(s.type);
    });
    list.sort(function (a, b) { return a.start < b.start ? 1 : (a.start > b.start ? -1 : 0); });
    return list[0] || null;
  }

  function spanLabel(s) {
    var end = s.end || s.start;
    var n = Cycle.diffDays(s.start, end) + 1;
    return formatShort(s.start) + (n > 1 ? ' - ' + formatShort(end) : '') +
      ' · ' + n + ' ' + plural(n, 'день', 'дня', 'дней');
  }

  function effectiveMap(from, to) {
    var model = getModel();
    var auto = Cycle.buildDayMap(model, from, to);
    return { model: model, map: Cycle.buildEffectiveMap(auto, state.spans, state.settings.periodLength) };
  }

  /* ---------- Calendar ---------- */

  function renderWeekdays() {
    $('weekdays').innerHTML = WEEKDAYS.map(function (w) { return '<div>' + w + '</div>'; }).join('');
  }

  function renderLegend() {
    $('legend').innerHTML = state.phaseTypes.map(function (p) {
      return '<span><i class="dot" style="background:' + p.color + '"></i>' + escapeHtml(p.name) + '</span>';
    }).join('');
  }

  function renderCalendar() {
    $('monthLabel').textContent = MONTHS_NOM[viewMonth] + ' ' + viewYear;

    var first = new Date(viewYear, viewMonth, 1);
    var offset = (first.getDay() + 6) % 7;
    var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    var from = Cycle.toISO(new Date(viewYear, viewMonth, 1));
    var to = Cycle.toISO(new Date(viewYear, viewMonth, daysInMonth));

    var data = effectiveMap(from, to);
    var model = data.model;
    var today = Cycle.todayISO();
    var html = '';
    var i;

    for (i = 0; i < offset; i++) html += '<div class="day empty"></div>';

    for (var d = 1; d <= daysInMonth; d++) {
      var iso = Cycle.toISO(new Date(viewYear, viewMonth, d));
      var phaseId = data.map[iso] || null;
      var phase = phaseId ? phaseById(phaseId) : null;
      var cls = 'day';
      if (phase) cls += ' hasphase';
      if (iso === today) cls += ' today';
      if (iso === selectedISO) cls += ' selected';
      if (isPeriodStart(iso)) cls += ' period-start';
      var style = phase ? ' style="--c:' + phase.color + '"' : '';
      html += '<button type="button" class="' + cls + '" data-date="' + iso + '"' + style + '>' + d + '</button>';
    }

    $('calendarGrid').innerHTML = html;
    renderHint(model, today);
  }

  function renderHint(model, today) {
    var hint = $('calendarHint');
    if (!model.starts.length) {
      hint.hidden = false;
      if (state.spans.length) {
        hint.innerHTML = 'Авторасчёт включится, когда вы отметите начало <strong>бережного периода</strong>.';
      } else {
        hint.innerHTML = '<strong>Пока нет данных.</strong> Нажмите на день и отметьте начало месячных — клетки раскрасятся сами.';
      }
      return;
    }
    var up = Cycle.upcoming(model, today);
    if (!up.nextPeriod) { hint.hidden = true; return; }
    var days = up.daysToPeriod;
    var when = days === 0 ? 'сегодня' :
      (days > 0 ? 'через ' + days + ' ' + plural(days, 'день', 'дня', 'дней')
        : days + ' ' + plural(Math.abs(days), 'день', 'дня', 'дней') + ' назад');
    hint.hidden = false;
    hint.innerHTML = 'Следующие месячные: <strong>' + formatShort(up.nextPeriod) + '</strong> (' + when + '). Средний цикл: ' + model.cycleLength + ' дн.';
  }

  /* ---------- Day sheet ---------- */

  function tipsFor(phaseId) {
    var pr = state.profile;
    var flowers = pr.flowers ? 'Купи: ' + pr.flowers : 'Купи её любимые цветы';
    var sweets = pr.sweets ? 'Возьми: ' + pr.sweets : 'Возьми её любимую шоколадку';
    var support = pr.support ? pr.support : 'Сегодня лучше не спорить и просто обнять';
    var tips;

    if (phaseId === 'period') {
      tips = [flowers, sweets, support];
      if (pr.avoid) tips.push('Не бери: ' + pr.avoid);
    } else if (phaseId === 'luteal') {
      tips = ['Больше тепла и терпения', support, 'Возьми часть быта на себя'];
    } else if (phaseId === 'ovulation') {
      tips = ['Хорошее время для близости', 'Предложи свидание или вечер вдвоём', 'Скажи ей что-то приятное'];
    } else if (phaseId) {
      var p = phaseById(phaseId);
      tips = ['Особый день: ' + (p ? p.name : 'своя фаза'), 'Небольшой знак внимания будет кстати'];
    } else {
      tips = ['Обычный день — небольшой знак внимания не помешает'];
      if (pr.extras) tips.push('Идеи: ' + pr.extras);
    }
    return tips;
  }

  function renderTips(phaseId) {
    var ul = $('sheetTips');
    ul.innerHTML = '';
    tipsFor(phaseId).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      ul.appendChild(li);
    });
  }

  function renderPhasePicker() {
    $('phasePicker').innerHTML = state.phaseTypes.map(function (p) {
      var on = p.id === sheetPhase ? ' on' : '';
      return '<button type="button" class="phase-chip' + on + '" data-phase="' + p.id + '">' +
        '<i class="pdot" style="background:' + p.color + '"></i>' + escapeHtml(p.name) + '</button>';
    }).join('');
  }

  function applySheetPhase(phaseId) {
    var phase = phaseId ? phaseById(phaseId) : null;
    var badge = $('sheetPhase');
    badge.textContent = phase ? phase.name : 'Обычный день';
    badge.className = 'phase-badge';
    badge.style.background = phase ? phase.color + '22' : '';
    badge.style.color = phase ? phase.color : '';
    renderTips(phaseId);
  }

  function renderSpanInfo() {
    var el = $('spanInfo');
    var span = spanAt(selectedISO, sheetPhase) || spanAt(selectedISO, null);
    if (!span) { el.hidden = true; el.textContent = ''; return; }
    var ph = phaseById(span.type);
    el.hidden = false;
    el.textContent = (ph ? ph.name : 'Фаза') + ': ' + spanLabel(span) + (span.end ? '' : ' · конец не отмечен');
  }

  function openDay(iso) {
    selectedISO = iso;
    var data = effectiveMap(Cycle.addDays(iso, -2), Cycle.addDays(iso, 2));
    var phaseId = data.map[iso] || null;
    sheetPhase = phaseId || (state.phaseTypes[0] ? state.phaseTypes[0].id : 'period');

    $('sheetDate').textContent = formatDate(iso);
    applySheetPhase(sheetPhase);
    renderPhasePicker();
    renderSpanInfo();

    $('sheetBackdrop').hidden = false;
    $('daySheet').hidden = false;
  }

  function closeDay() {
    $('sheetBackdrop').hidden = true;
    $('daySheet').hidden = true;
  }

  function markStart() {
    var iso = selectedISO;
    var type = sheetPhase;
    var at = spanAt(iso, type);
    if (at) {
      if (at.start === iso) { toast('Начало уже отмечено'); return; }
      at.start = iso;
      if (at.end && at.end < iso) at.end = null;
      save();
      renderCalendar();
      openDay(iso);
      toast('Начало сдвинуто: ' + spanLabel(at));
      return;
    }
    var next = null;
    state.spans.forEach(function (s) {
      if (s.type !== type || s.start < iso) return;
      if (Cycle.diffDays(iso, s.start) > spanLimitDays(s.type)) return;
      if (!next || s.start < next.start) next = s;
    });
    if (next) {
      next.start = iso;
      save();
      renderCalendar();
      openDay(iso);
      toast('Начало сдвинуто: ' + spanLabel(next));
      return;
    }
    var span = { id: uid(), type: type, start: iso, end: null };
    state.spans.push(span);
    save();
    renderCalendar();
    openDay(iso);
    toast('Начало отмечено: ' + spanLabel(span) + '. Отметьте «Конец» в последний день');
  }

  function markEnd() {
    var iso = selectedISO;
    var type = sheetPhase;
    var span = latestSpan(iso, type, true) || latestSpan(iso, type);
    if (!span) {
      var open = latestSpan(iso, null, true);
      if (open) { span = open; sheetPhase = open.type; }
    }
    if (!span) {
      toast('Сначала отметьте начало: выберите день и нажмите «Начало»');
      return;
    }
    span.end = iso;
    save();
    renderCalendar();
    openDay(iso);
    toast('Конец: ' + spanLabel(span));
  }

  function clearMark() {
    var iso = selectedISO;
    var span = spanAt(iso, sheetPhase) || spanAt(iso, null);
    if (!span) { toast('На этот день отметок нет'); return; }
    state.spans = state.spans.filter(function (s) { return s.id !== span.id; });
    save();
    renderCalendar();
    openDay(iso);
    toast('Отметка убрана');
  }

  /* ---------- Custom phases ---------- */

  function openPhaseModal() {
    $('newPhaseName').value = '';
    newPhaseColor = PALETTE[0];
    renderSwatches();
    renderCustomList();
    $('phaseBackdrop').hidden = false;
    $('phaseModal').hidden = false;
  }

  function closePhaseModal() {
    $('phaseBackdrop').hidden = true;
    $('phaseModal').hidden = true;
  }

  function renderSwatches() {
    $('colorSwatches').innerHTML = PALETTE.map(function (c) {
      var on = c === newPhaseColor ? ' on' : '';
      return '<button type="button" class="swatch' + on + '" data-color="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
    }).join('');
  }

  function renderCustomList() {
    var customs = state.phaseTypes.filter(function (p) { return !p.builtin; });
    if (!customs.length) {
      $('customPhaseList').innerHTML = '<p class="footnote">Своих фаз пока нет.</p>';
      return;
    }
    $('customPhaseList').innerHTML = customs.map(function (p) {
      return '<div class="custom-row"><span class="name"><i class="pdot" style="background:' + p.color + '"></i>' +
        escapeHtml(p.name) + '</span><button type="button" data-del="' + p.id + '" aria-label="Удалить">✕</button></div>';
    }).join('');
  }

  function createPhase() {
    var name = $('newPhaseName').value.trim();
    if (!name) { toast('Введите название'); return; }
    var id = 'c' + uid();
    state.phaseTypes.push({ id: id, name: name.slice(0, 24), color: newPhaseColor, builtin: false });
    save();
    sheetPhase = id;
    renderLegend();
    renderCalendar();
    renderPhasePicker();
    closePhaseModal();
    toast('Фаза добавлена');
  }

  function deletePhase(id) {
    if (!confirm('Удалить фазу и все её отметки?')) return;
    state.phaseTypes = state.phaseTypes.filter(function (p) { return p.id !== id; });
    state.spans = state.spans.filter(function (s) { return s.type !== id; });
    if (sheetPhase === id) sheetPhase = 'period';
    save();
    renderCustomList();
    renderLegend();
    renderCalendar();
    renderPhasePicker();
    toast('Фаза удалена');
  }

  /* ---------- Profile ---------- */

  function renderProfile() {
    var form = $('profileForm');
    Object.keys(state.profile).forEach(function (k) {
      var el = form.elements[k];
      if (el) el.value = state.profile[k] || '';
    });
  }

  function saveProfile(event) {
    event.preventDefault();
    var form = $('profileForm');
    Object.keys(state.profile).forEach(function (k) {
      var el = form.elements[k];
      if (el) state.profile[k] = el.value.trim();
    });
    save();
    toast('Профиль сохранён');
  }

  /* ---------- Settings ---------- */

  function openSettings() {
    $('cycleLength').value = state.settings.cycleLength;
    $('periodLength').value = state.settings.periodLength;
    $('settingsBackdrop').hidden = false;
    $('settingsModal').hidden = false;
  }

  function closeSettings() {
    $('settingsBackdrop').hidden = true;
    $('settingsModal').hidden = true;
  }

  function applySettings() {
    var cl = Number($('cycleLength').value);
    var pl = Number($('periodLength').value);
    if (cl >= 15 && cl <= 60) state.settings.cycleLength = Math.round(cl);
    if (pl >= 1 && pl <= 10) state.settings.periodLength = Math.round(pl);
    save();
    renderCalendar();
  }

  function seedDemo() {
    var t = Cycle.todayISO();
    var pl = state.settings.periodLength;
    state.spans = [-60, -32, -4].map(function (off) {
      var s = Cycle.addDays(t, off);
      return { id: uid(), type: 'period', start: s, end: Cycle.addDays(s, pl - 1) };
    });
    save();
    renderCalendar();
    closeSettings();
    toast('Пример заполнен');
  }

  function resetAll() {
    if (!confirm('Сбросить все данные на этом устройстве?')) return;
    state = defaults();
    save();
    renderProfile();
    renderLegend();
    renderCalendar();
    closeSettings();
    toast('Данные сброшены');
  }

  function exportData() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'care-calendar-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Файл сохранён');
  }

  function importJsonFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        state = sanitize(JSON.parse(String(reader.result)));
        save();
        renderProfile();
        renderLegend();
        renderCalendar();
        closeSettings();
        toast('Данные импортированы');
      } catch (e) {
        toast('Не удалось прочитать файл');
      }
    };
    reader.readAsText(file);
  }

  /* ---------- Flo import (generic date extraction) ---------- */

  function validISO(iso) {
    var d = Cycle.toDate(iso);
    return !!d && Cycle.toISO(d) === iso;
  }

  function extractDates(text) {
    var found = new Set();
    var m;
    var re1 = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
    while ((m = re1.exec(text))) {
      var iso = m[1] + '-' + m[2] + '-' + m[3];
      if (validISO(iso)) found.add(iso);
    }
    var re2 = /\b(\d{1,2})[./](\d{1,2})[./](20\d{2}|\d{2})\b/g;
    while ((m = re2.exec(text))) {
      var y = m[3].length === 2 ? '20' + m[3] : m[3];
      var iso2 = y + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
      if (validISO(iso2)) found.add(iso2);
    }
    return Array.from(found).sort();
  }

  function importFloFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      var dates = extractDates(text).filter(function (iso) { return iso <= Cycle.todayISO(); });
      if (!dates.length) { toast('В файле не нашлось дат'); return; }
      importSelected = new Set();
      var chips = $('dateChips');
      chips.innerHTML = '';
      dates.forEach(function (iso) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = formatShort(iso) + ' ' + iso.slice(0, 4);
        b.dataset.date = iso;
        b.addEventListener('click', function () {
          if (importSelected.has(iso)) {
            importSelected.delete(iso);
            b.classList.remove('on');
          } else {
            importSelected.add(iso);
            b.classList.add('on');
          }
        });
        chips.appendChild(b);
      });
      $('importNote').textContent = 'Найдено дат: ' + dates.length + '. Если это .zip — распакуйте и загрузите файл внутри.';
      closeSettings();
      $('importBackdrop').hidden = false;
      $('importModal').hidden = false;
    };
    reader.readAsText(file);
  }

  function closeImport() {
    $('importBackdrop').hidden = true;
    $('importModal').hidden = true;
  }

  function selectAllDates() {
    Array.prototype.forEach.call($('dateChips').querySelectorAll('.chip'), function (c) {
      importSelected.add(c.dataset.date);
      c.classList.add('on');
    });
  }

  function applyDates() {
    var added = 0;
    importSelected.forEach(function (iso) {
      if (!isPeriodStart(iso)) {
        state.spans.push({ id: uid(), type: 'period', start: iso, end: null });
        added++;
      }
    });
    save();
    renderCalendar();
    closeImport();
    toast(added ? 'Добавлено дат: ' + added : 'Новых дат нет');
  }

  /* ---------- Views ---------- */

  function showView(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      v.classList.remove('active');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('active', t.dataset.view === name);
    });
    var view = $(name === 'profile' ? 'profileView' : 'calendarView');
    if (view) view.classList.add('active');
  }

  /* ---------- Wiring ---------- */

  function bind() {
    renderWeekdays();

    $('prevMonth').addEventListener('click', function () {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      renderCalendar();
    });
    $('nextMonth').addEventListener('click', function () {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      renderCalendar();
    });

    $('calendarGrid').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-date]');
      if (!btn) return;
      selectedISO = btn.dataset.date;
      renderCalendar();
      openDay(btn.dataset.date);
    });

    $('sheetBackdrop').addEventListener('click', closeDay);
    $('markStart').addEventListener('click', markStart);
    $('markEnd').addEventListener('click', markEnd);
    $('clearMark').addEventListener('click', clearMark);
    $('addPhaseBtn').addEventListener('click', openPhaseModal);

    $('phasePicker').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-phase]');
      if (!chip) return;
      sheetPhase = chip.dataset.phase;
      renderPhasePicker();
      applySheetPhase(sheetPhase);
      renderSpanInfo();
    });

    $('profileForm').addEventListener('submit', saveProfile);

    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.addEventListener('click', function () { showView(t.dataset.view); });
    });

    $('menuBtn').addEventListener('click', openSettings);
    $('closeSettings').addEventListener('click', closeSettings);
    $('settingsBackdrop').addEventListener('click', closeSettings);
    $('cycleLength').addEventListener('change', applySettings);
    $('periodLength').addEventListener('change', applySettings);
    $('demoBtn').addEventListener('click', seedDemo);
    $('resetBtn').addEventListener('click', resetAll);
    $('exportBtn').addEventListener('click', exportData);

    $('importFloBtn').addEventListener('click', function () { $('floFile').click(); });
    $('floFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) importFloFile(f);
      e.target.value = '';
    });

    $('importJsonBtn').addEventListener('click', function () { $('jsonFile').click(); });
    $('jsonFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) importJsonFile(f);
      e.target.value = '';
    });

    $('closeImport').addEventListener('click', closeImport);
    $('importBackdrop').addEventListener('click', closeImport);
    $('selectAllDates').addEventListener('click', selectAllDates);
    $('applyDates').addEventListener('click', applyDates);

    $('closePhase').addEventListener('click', closePhaseModal);
    $('phaseBackdrop').addEventListener('click', closePhaseModal);
    $('createPhase').addEventListener('click', createPhase);
    $('colorSwatches').addEventListener('click', function (e) {
      var sw = e.target.closest('[data-color]');
      if (!sw) return;
      newPhaseColor = sw.dataset.color;
      renderSwatches();
    });
    $('customPhaseList').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-del]');
      if (!btn) return;
      deletePhase(btn.dataset.del);
    });

    if (window.Telegram && window.Telegram.WebApp) {
      try {
        var tg = window.Telegram.WebApp;
        tg.ready();
        tg.expand();
        if (tg.setHeaderColor) tg.setHeaderColor('#f7f4ff');
        if (tg.setBackgroundColor) tg.setBackgroundColor('#ffffff');
      } catch (e) { /* ignore */ }
    }
  }

  function init() {
    renderProfile();
    renderLegend();
    bind();
    renderCalendar();
  }

  init();
})();
