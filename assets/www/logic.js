/* Anotações do Ponto — lógica pura (sem DOM), testável com Node.
   Todas as datas são strings ISO "YYYY-MM-DD" tratadas em UTC para não
   sofrer com fuso horário. */
(function (global) {
  'use strict';

  var TYPES = {
    digital:         { label: 'Esqueci a digital',   color: '#e67e22' },
    atestado:        { label: 'Atestado',            color: '#2980b9' },
    abonada:         { label: 'Abonada',             color: '#27ae60' },
    justificada:     { label: 'Falta justificada',   color: '#8e44ad' },
    hora_extra:      { label: 'Hora extra',          color: '#c0392b' },
    hora_compensada: { label: 'Hora compensada',     color: '#16a085' }
  };
  var TYPE_ORDER = ['digital', 'atestado', 'abonada', 'justificada', 'hora_extra', 'hora_compensada'];
  var MOMENTS = {
    entrada: 'Entrada',
    saida_almoco: 'Saída para o almoço',
    volta_almoco: 'Volta do almoço',
    saida: 'Saída do fim do dia'
  };
  var MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho',
                'agosto','setembro','outubro','novembro','dezembro'];
  var RANGE_TYPES = { atestado: true, abonada: true, justificada: true };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toISO(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function parseISO(iso) {
    var p = String(iso || '').split('-');
    return { y: +p[0], m: +p[1], d: +p[2] };
  }
  function isValidISO(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
    var p = parseISO(iso);
    return p.m >= 1 && p.m <= 12 && p.d >= 1 && p.d <= daysInMonth(p.y, p.m);
  }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function toUTC(iso) { var p = parseISO(iso); return Date.UTC(p.y, p.m - 1, p.d); }
  function fromUTC(ms) {
    var d = new Date(ms);
    return toISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  function addDays(iso, n) { return fromUTC(toUTC(iso) + n * 86400000); }
  function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }

  /* Soma meses com clamp de fim de mês: 31/01 + 2 meses = 31/03;
     31/08 + 2 meses = 31/10; 31/01 + 1 mês = 28/02 (ou 29). */
  function addMonthsClamp(iso, n) {
    var p = parseISO(iso);
    var total = (p.y * 12 + (p.m - 1)) + n;
    var y = Math.floor(total / 12);
    var m = (total % 12) + 1;
    var d = Math.min(p.d, daysInMonth(y, m));
    return toISO(y, m, d);
  }

  /* Fechamento efetivo de um mês: dia configurado com clamp para o
     último dia em meses curtos (fechamento 31 em fevereiro fecha 28/29). */
  function effectiveClosing(year, month, closingDay) {
    return toISO(year, month, Math.min(closingDay, daysInMonth(year, month)));
  }

  function periodFromClosing(year, month, closingDay) {
    var end = effectiveClosing(year, month, closingDay);
    var prev = parseISO(addMonthsClamp(toISO(year, month, 1), -1));
    var prevEnd = effectiveClosing(prev.y, prev.m, closingDay);
    return {
      key: year + '-' + pad(month),
      year: year, month: month,
      start: addDays(prevEnd, 1),
      end: end,
      label: MONTHS[month - 1] + '/' + year
    };
  }

  /* Período (nomeado pelo mês do fechamento) ao qual uma data pertence. */
  function periodForDate(iso, closingDay) {
    var p = parseISO(iso);
    if (iso <= effectiveClosing(p.y, p.m, closingDay)) {
      return periodFromClosing(p.y, p.m, closingDay);
    }
    var next = parseISO(addMonthsClamp(toISO(p.y, p.m, 1), 1));
    return periodFromClosing(next.y, next.m, closingDay);
  }

  function periodByKey(key, closingDay) {
    var p = String(key).split('-');
    return periodFromClosing(+p[0], +p[1], closingDay);
  }
  function shiftPeriodKey(key, delta) {
    var p = String(key).split('-');
    var r = parseISO(addMonthsClamp(toISO(+p[0], +p[1], 1), delta));
    return r.y + '-' + pad(r.m);
  }
  function defaultDateForPeriod(period, todayISO) {
    if (todayISO < period.start) return period.start;
    if (todayISO > period.end) return period.end;
    return todayISO;
  }

  function noteDays(note) {
    if (RANGE_TYPES[note.type] && note.endDate && note.endDate >= note.date) {
      return diffDays(note.date, note.endDate) + 1;
    }
    return 1;
  }

  /* Nota de vários dias pertence ao período da data inicial e conta
     todos os dias nesse período (mesmo que atravesse o fechamento). */
  function notesInPeriod(notes, period, closingDay) {
    return notes.filter(function (n) {
      return periodForDate(n.date, closingDay).key === period.key;
    });
  }

  /* Pendências primeiro; dentro de cada grupo, data mais recente primeiro. */
  function sortNotes(notes) {
    return notes.slice().sort(function (a, b) {
      if (!!a.resolved !== !!b.resolved) return a.resolved ? 1 : -1;
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function baselineFor(settings, kind, year) {
    var b = (settings.baselines && settings.baselines[kind]) || {};
    return +b[year] || 0;
  }

  /* Uso de cota anual: baseline do ano + dias registrados cujos períodos
     fecham naquele ano (período jan/2027 usa a cota de 2027). */
  function quotaUsage(notes, settings, kind, year, closingDay, excludeId) {
    var recorded = 0;
    notes.forEach(function (n) {
      if (n.type !== kind || n.id === excludeId) return;
      if (periodForDate(n.date, closingDay).year === year) recorded += noteDays(n);
    });
    var baseline = baselineFor(settings, kind, year);
    return { baseline: baseline, recorded: recorded, used: baseline + recorded };
  }

  function latestAbonadaDate(notes, excludeId) {
    var latest = null;
    notes.forEach(function (n) {
      if (n.type !== 'abonada' || n.id === excludeId) return;
      var d = (n.endDate && n.endDate > n.date) ? n.endDate : n.date;
      if (!latest || d > latest) latest = d;
    });
    return latest;
  }

  /* Abonada por intervalo (temporários/processo seletivo): 1 a cada N meses
     contados do ÚLTIMO GOZO. Referência = maior entre o campo "último gozo"
     e a abonada mais recente registrada. O direito não acumula além de 1:
     o relógio reinicia a cada gozo. */
  function abonadaIntervalStatus(notes, settings, todayISO, excludeId) {
    var months = Math.max(1, +settings.intervalMonths || 2);
    var fromNotes = latestAbonadaDate(notes, excludeId);
    var fromField = isValidISO(settings.lastTaken) ? settings.lastTaken : null;
    var reference = null;
    if (fromNotes && fromField) reference = fromNotes > fromField ? fromNotes : fromField;
    else reference = fromNotes || fromField;

    if (reference) {
      var next = addMonthsClamp(reference, months);
      return {
        reference: reference, nextRight: next,
        available: todayISO >= next, needsConfig: false, months: months
      };
    }
    if (isValidISO(settings.countStart)) {
      var next2 = addMonthsClamp(settings.countStart, months);
      return {
        reference: null, nextRight: next2,
        available: todayISO >= next2, needsConfig: false, months: months
      };
    }
    return { reference: null, nextRight: null, available: true, needsConfig: true, months: months };
  }

  function timeToMinutes(t) {
    var p = String(t || '').split(':');
    return (+p[0] || 0) * 60 + (+p[1] || 0);
  }
  /* Fim menor que o início = vira a noite (soma 24h). Fim igual = 0. */
  function hoursMinutes(start, end) {
    var s = timeToMinutes(start), e = timeToMinutes(end);
    if (e < s) e += 24 * 60;
    return e - s;
  }
  function crossesMidnight(start, end) { return timeToMinutes(end) < timeToMinutes(start); }
  function formatMinutes(min) {
    var h = Math.floor(min / 60), m = min % 60;
    if (h === 0) return m + 'min';
    return h + 'h' + (m ? pad(m) : '');
  }

  function formatDateBR(iso) {
    if (!isValidISO(iso)) return iso || '';
    var p = parseISO(iso);
    return pad(p.d) + '/' + pad(p.m) + '/' + p.y;
  }
  function formatDateShort(iso) {
    var p = parseISO(iso);
    return pad(p.d) + '/' + pad(p.m);
  }

  function noteLine(n) {
    var base;
    if (n.type === 'digital') {
      base = formatDateBR(n.date) + ' — ' + (MOMENTS[n.moment] || n.moment) +
             (n.time ? ' às ' + n.time : '');
    } else if (RANGE_TYPES[n.type]) {
      base = (n.endDate && n.endDate !== n.date)
        ? formatDateBR(n.date) + ' a ' + formatDateBR(n.endDate) +
          ' (' + noteDays(n) + (noteDays(n) > 1 ? ' dias' : ' dia') + ')'
        : formatDateBR(n.date);
    } else {
      var min = hoursMinutes(n.startTime, n.endTime);
      base = formatDateBR(n.date) + ' — ' + n.startTime + ' às ' + n.endTime +
             (crossesMidnight(n.startTime, n.endTime) ? ' (vira a noite)' : '') +
             ' = ' + formatMinutes(min);
    }
    if (n.note) base += ' — ' + n.note;
    base += n.resolved ? ' [resolvida]' : ' [pendente]';
    return base;
  }

  /* Resumo copiável: cronológico dentro de cada tipo, com saldos. */
  function summaryText(period, periodNotes, allNotes, settings, todayISO) {
    var closingDay = settings.closingDay;
    var lines = [];
    lines.push('Anotações do ponto — ' + period.label);
    lines.push('Período: ' + formatDateBR(period.start) + ' a ' + formatDateBR(period.end) +
               ' (fecha dia ' + formatDateShort(period.end) + ')');
    var pending = periodNotes.filter(function (n) { return !n.resolved; }).length;
    lines.push('Pendências: ' + pending + ' de ' + periodNotes.length + ' anotações');
    lines.push('');

    TYPE_ORDER.forEach(function (type) {
      var items = periodNotes.filter(function (n) { return n.type === type; })
        .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      if (!items.length) return;
      var extra = '';
      if (type === 'hora_extra' || type === 'hora_compensada') {
        var total = items.reduce(function (s, n) {
          return s + hoursMinutes(n.startTime, n.endTime);
        }, 0);
        extra = ' — total ' + formatMinutes(total);
      } else if (RANGE_TYPES[type]) {
        var days = items.reduce(function (s, n) { return s + noteDays(n); }, 0);
        extra = ' — ' + days + (days > 1 ? ' dias' : ' dia');
      }
      lines.push(TYPES[type].label + ' (' + items.length + ')' + extra + ':');
      items.forEach(function (n) { lines.push('  • ' + noteLine(n)); });
      lines.push('');
    });

    lines.push('Saldos:');
    if (settings.abonadaMode === 'intervalo') {
      var st = abonadaIntervalStatus(allNotes, settings, todayISO);
      if (st.needsConfig) {
        lines.push('  Abonada: direito disponível (configure o último gozo nas configurações)');
      } else if (st.available) {
        lines.push('  Abonada: disponível desde ' + formatDateBR(st.nextRight) +
                   (st.reference ? ' (último gozo em ' + formatDateBR(st.reference) + ')' : ''));
      } else {
        lines.push('  Abonada: próxima a partir de ' + formatDateBR(st.nextRight) +
                   ' (último gozo em ' + formatDateBR(st.reference) + ')');
      }
    } else {
      var qa = quotaUsage(allNotes, settings, 'abonada', period.year, closingDay);
      lines.push('  Abonadas ' + period.year + ': restam ' +
                 Math.max(0, settings.abonadaQuota - qa.used) + ' de ' +
                 settings.abonadaQuota + ' (usadas ' + qa.used + ')');
    }
    if (settings.justEnabled) {
      var qj = quotaUsage(allNotes, settings, 'justificada', period.year, closingDay);
      lines.push('  Faltas justificadas ' + period.year + ': restam ' +
                 Math.max(0, settings.justQuota - qj.used) + ' de ' +
                 settings.justQuota + ' (usadas ' + qj.used + ')');
    }
    return lines.join('\n');
  }

  function defaultSettings() {
    return {
      closingDay: 17,
      profile: 'efetivo',
      justEnabled: true,
      justQuota: 6,
      abonadaMode: 'anual',
      abonadaQuota: 6,
      abonadaMaxPerPeriod: 1,
      intervalMonths: 2,
      lastTaken: '',
      countStart: '',
      baselines: {
        abonada: { '2026': 6 },
        justificada: { '2026': 6 }
      }
    };
  }

  function applyPreset(settings, profile) {
    var s = JSON.parse(JSON.stringify(settings));
    s.profile = profile;
    if (profile === 'efetivo') {
      s.justEnabled = true;
      s.abonadaMode = 'anual';
    } else if (profile === 'temporario') {
      s.justEnabled = false;
      s.abonadaMode = 'intervalo';
      if (!s.intervalMonths) s.intervalMonths = 2;
    }
    return s;
  }

  var api = {
    TYPES: TYPES, TYPE_ORDER: TYPE_ORDER, MOMENTS: MOMENTS, MONTHS: MONTHS,
    RANGE_TYPES: RANGE_TYPES,
    pad: pad, toISO: toISO, parseISO: parseISO, isValidISO: isValidISO,
    daysInMonth: daysInMonth, addDays: addDays, diffDays: diffDays,
    addMonthsClamp: addMonthsClamp, effectiveClosing: effectiveClosing,
    periodForDate: periodForDate, periodByKey: periodByKey,
    shiftPeriodKey: shiftPeriodKey, defaultDateForPeriod: defaultDateForPeriod,
    noteDays: noteDays, notesInPeriod: notesInPeriod, sortNotes: sortNotes,
    baselineFor: baselineFor, quotaUsage: quotaUsage,
    latestAbonadaDate: latestAbonadaDate,
    abonadaIntervalStatus: abonadaIntervalStatus,
    hoursMinutes: hoursMinutes, crossesMidnight: crossesMidnight,
    formatMinutes: formatMinutes, formatDateBR: formatDateBR,
    formatDateShort: formatDateShort, noteLine: noteLine,
    summaryText: summaryText, defaultSettings: defaultSettings,
    applyPreset: applyPreset
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PontoLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
