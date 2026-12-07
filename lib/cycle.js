/* Cycle math: pure functions, works in browser (window.Cycle) and Node (module.exports). */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    global.Cycle = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DAY_MS = 24 * 60 * 60 * 1000;
  var PRIORITY = { normal: 0, luteal: 1, ovulation: 2, period: 3 };

  function toDate(iso) {
    if (iso instanceof Date) {
      return new Date(iso.getFullYear(), iso.getMonth(), iso.getDate());
    }
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function toISO(date) {
    var d = date instanceof Date ? date : toDate(date);
    if (!d) return null;
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function addDays(iso, days) {
    var d = toDate(iso);
    if (!d) return null;
    d.setDate(d.getDate() + days);
    return toISO(d);
  }

  function diffDays(a, b) {
    var da = toDate(a);
    var db = toDate(b);
    if (!da || !db) return NaN;
    return Math.round((db - da) / DAY_MS);
  }

  function todayISO() {
    return toISO(new Date());
  }

  function dedupeSorted(list) {
    var set = new Set();
    (list || []).forEach(function (x) {
      var iso = toISO(x);
      if (iso) set.add(iso);
    });
    return Array.from(set).sort();
  }

  function computeCycleLength(starts, fallback) {
    var fb = (Number.isFinite(fallback) && fallback >= 15 && fallback <= 60)
      ? Math.round(fallback) : 28;
    var dates = dedupeSorted(starts);
    if (dates.length < 2) return fb;
    var gaps = [];
    for (var i = 1; i < dates.length; i++) {
      var g = diffDays(dates[i - 1], dates[i]);
      if (g >= 18 && g <= 45) gaps.push(g);
    }
    if (!gaps.length) return fb;
    var avg = gaps.reduce(function (s, g) { return s + g; }, 0) / gaps.length;
    return Math.round(avg);
  }

  function buildAnchors(starts, cycleLength, fromISO, toISOValue) {
    var known = dedupeSorted(starts);
    if (!known.length) return [];
    var set = new Set(known);
    var cl = Math.max(15, Math.round(cycleLength || 28));
    var cur = known[known.length - 1];
    for (var i = 0; i < 60; i++) {
      var next = addDays(cur, cl);
      if (!next || next > toISOValue) break;
      set.add(next);
      cur = next;
    }
    cur = known[0];
    for (var k = 0; k < 60; k++) {
      var prev = addDays(cur, -cl);
      if (!prev || prev < fromISO) break;
      set.add(prev);
      cur = prev;
    }
    return Array.from(set).sort();
  }

  function buildModel(input) {
    input = input || {};
    var starts = dedupeSorted(input.starts);
    var fallback = input.cycleLength || 28;
    var cycleLength = input.autoLength === false
      ? fallback
      : computeCycleLength(starts, fallback);
    var periodLength = Math.max(1, Math.round(input.periodLength || 5));
    return { starts: starts, cycleLength: cycleLength, periodLength: periodLength };
  }

  function buildDayMap(model, fromISO, toISOValue) {
    var map = {};
    if (!model || !model.starts || !model.starts.length) return map;
    var periodLength = model.periodLength || 5;
    var anchors = buildAnchors(model.starts, model.cycleLength, fromISO, toISOValue);

    function put(iso, phase) {
      if (!iso || iso < fromISO || iso > toISOValue) return;
      if (!map[iso] || PRIORITY[phase] >= PRIORITY[map[iso]]) map[iso] = phase;
    }

    for (var i = 0; i < anchors.length; i++) {
      var s = anchors[i];
      var next = anchors[i + 1] || addDays(s, model.cycleLength);
      if (!next) continue;
      for (var p = 0; p < periodLength; p++) put(addDays(s, p), 'period');
      var ovulation = addDays(next, -14);
      if (ovulation) {
        for (var o = -1; o <= 1; o++) put(addDays(ovulation, o), 'ovulation');
        var gap = diffDays(ovulation, next);
        for (var l = 2; l < gap; l++) put(addDays(ovulation, l), 'luteal');
      }
    }
    return map;
  }

  function phaseOf(dateISO, dayMap) {
    return (dayMap && dayMap[toISO(dateISO)]) || 'normal';
  }

  // Manual spans override auto-calculated phases. A span without end covers
  // only its start day; later spans win when several overlap.
  function resolvePhase(dateISO, spans, autoMap) {
    var iso = toISO(dateISO);
    if (!iso) return null;
    var result = null;
    (spans || []).forEach(function (s) {
      if (!s || !s.type || !s.start) return;
      var end = s.end || s.start;
      if (iso >= s.start && iso <= end) result = s.type;
    });
    if (result) return result;
    return (autoMap && autoMap[iso]) || null;
  }

  // Overlay manual spans on top of the auto-calculated map. A manual period
  // replaces the predicted period of that cycle entirely, so shortening the
  // marking actually shortens the red block instead of leaving the prediction.
  function buildEffectiveMap(autoMap, spans, periodLength) {
    var map = {};
    var src = autoMap || {};
    Object.keys(src).forEach(function (k) { map[k] = src[k]; });

    var predicted = Math.max(1, Math.round(periodLength || 5));
    (spans || []).forEach(function (s) {
      if (!s || !s.type || !s.start) return;

      if (s.type === 'period') {
        for (var p = 0; p < predicted; p++) {
          var day = addDays(s.start, p);
          if (map[day] === 'period') delete map[day];
        }
      }

      var end = s.end && s.end >= s.start ? s.end : s.start;
      var cur = s.start;
      var guard = 0;
      while (cur <= end && guard < 400) {
        map[cur] = s.type;
        cur = addDays(cur, 1);
        guard++;
      }
    });

    return map;
  }

  function upcoming(model, todayIso) {
    var t = todayIso || todayISO();
    var map = buildDayMap(model, addDays(t, -60), addDays(t, 120));
    var keys = Object.keys(map).sort();
    var nextPeriod = null;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] >= t && map[keys[i]] === 'period') { nextPeriod = keys[i]; break; }
    }
    var ovulation = nextPeriod ? addDays(nextPeriod, -14) : null;
    return {
      nextPeriod: nextPeriod,
      daysToPeriod: nextPeriod ? diffDays(t, nextPeriod) : null,
      ovulation: ovulation,
      daysToOvulation: ovulation ? diffDays(t, ovulation) : null
    };
  }

  return {
    toISO: toISO,
    toDate: toDate,
    addDays: addDays,
    diffDays: diffDays,
    todayISO: todayISO,
    dedupeSorted: dedupeSorted,
    computeCycleLength: computeCycleLength,
    buildModel: buildModel,
    buildDayMap: buildDayMap,
    phaseOf: phaseOf,
    resolvePhase: resolvePhase,
    buildEffectiveMap: buildEffectiveMap,
    upcoming: upcoming
  };
});
