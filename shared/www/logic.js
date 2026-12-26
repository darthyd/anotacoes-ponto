/* Anotações do Ponto — lógica pura (sem DOM), testável com Node.
   Todas as datas são strings ISO "YYYY-MM-DD" tratadas em UTC para não
   sofrer com fuso horário. */
(function (global) {
  'use strict';

  /* icon: nome do desenho SVG (app.js) — o tipo nunca se distingue só
     pela cor (daltonismo, temas preto-e-branco). */
  /* v0.5.0: abonada e justificada deixaram de ser tipos de entrada e
     viraram subtipos da entrada "Faltas" (absenceKind). Anotações
     antigas type=abonada/justificada migram na leitura (sanitizeNote)
     para type=falta com o subtipo certo; as funções de cota aceitam
     os dois formatos. Atestado continua tipo próprio. */
  var TYPES = {
    digital:         { label: 'Registro de Digital', color: '#ff9a4a', icon: 'digital' },
    atestado:        { label: 'Atestado',            color: '#2980b9', icon: 'atestado' },
    falta:           { label: 'Faltas',              color: '#27ae60', icon: 'falta' },
    hora_extra:      { label: 'Hora extra',          color: '#c0392b', icon: 'hora_extra' },
    hora_compensada: { label: 'Hora compensada',     color: '#16a085', icon: 'hora_compensada' }
  };
  var TYPE_ORDER = ['digital', 'atestado', 'falta', 'hora_extra', 'hora_compensada'];
  /* Subtipos de falta. Injustificada NÃO é opção fixa: quem quiser
     controlar lança "outra" e escreve o motivo (absenceReason).
     Licença e outra são só registro, sem cota; folga aniversário é
     um dia por ano-calendário (aviso sem bloquear). */
  var ABSENCE_KINDS = {
    abonada: 'Abonada',
    justificada: 'Justificada',
    folga_aniversario: 'Folga aniversário',
    licenca: 'Licença',
    outra: 'Outra'
  };
  var ABSENCE_KIND_ORDER = ['abonada', 'justificada', 'folga_aniversario',
                            'licenca', 'outra'];
  /* Período do atestado (v0.5.0): dia inteiro (padrão e migração dos
     antigos), manhã/tarde/noite ou faixa de horário (startTime/endTime;
     fim menor que o início = virada de noite, como nas horas). */
  var ATESTADO_PERIODS = {
    dia: 'Dia inteiro', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite',
    faixa: 'Faixa de horário'
  };
  var ATESTADO_PERIOD_ORDER = ['dia', 'manha', 'tarde', 'noite', 'faixa'];
  /* Subtipo de uma anotação, aceitando o formato antigo. */
  function absenceKindOf(note) {
    if (!note) return '';
    if (note.type === 'abonada' || note.type === 'justificada') return note.type;
    if (note.type === 'falta' && ABSENCE_KINDS[note.absenceKind]) {
      return note.absenceKind;
    }
    return '';
  }
  function absenceKindLabel(note) {
    var kind = absenceKindOf(note);
    if (!kind) return '';
    if (kind === 'outra' && note.absenceReason) return note.absenceReason;
    return ABSENCE_KINDS[kind];
  }
  function atestadoPeriodOf(note) {
    return note && ATESTADO_PERIODS[note.atestadoPeriod]
      ? note.atestadoPeriod : 'dia';
  }
  function atestadoPeriodLabel(note) {
    var period = atestadoPeriodOf(note);
    if (period === 'faixa' && note.startTime && note.endTime) {
      return note.startTime + ' às ' + note.endTime +
        (crossesMidnight(note.startTime, note.endTime) ? ' (vira a noite)' : '');
    }
    return ATESTADO_PERIODS[period];
  }
  var MOMENTS = {
    entrada: 'Entrada',
    saida_almoco: 'Saída para o almoço',
    volta_almoco: 'Volta do almoço',
    saida: 'Saída do fim do dia'
  };
  /* Motivo opcional do Registro de Digital (v2.3.0): código guardado na
     anotação; anotações antigas sem o campo migram para ''. */
  var REASONS = {
    esquecimento: 'Esquecimento',
    trabalho_externo: 'Trabalho externo',
    falta_energia: 'Falta de energia',
    outro: 'Outro'
  };
  var REASON_ORDER = ['esquecimento', 'trabalho_externo', 'falta_energia', 'outro'];
  var MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho',
                'agosto','setembro','outubro','novembro','dezembro'];
  var RANGE_TYPES = { atestado: true, falta: true };
  /* Abonada (1 por vigência, v0.5.2) e folga aniversário (1 por
     ano-calendário, v0.6.0) são de um dia só: sem opção "Vários
     dias" no formulário. Os demais subtipos de falta e o atestado
     mantêm intervalo. */
  var SINGLE_DAY_KINDS = { abonada: true, folga_aniversario: true };
  function allowsMultiDay(note) {
    return !!(note && RANGE_TYPES[note.type] &&
      !SINGLE_DAY_KINDS[absenceKindOf(note)]);
  }

  /* Versão do app (seção Sobre dos Ajustes). Bump de versão atualiza
     junto: manifesto Android, build.sh, projeto iOS e estas constantes
     (ver AGENTS.md) — o teste de temas confere que não divergem. */
  var APP_VERSION = '0.6.4';
  var APP_VERSION_CODE = 36;

  /* Contato do desenvolvedor (seção Sobre). O mailto é a única
     navegação externa permitida: Android e iOS interceptam só este
     endereço e abrem o app de e-mail do aparelho. */
  var DEVELOPER_NAME = 'Lucas Oliveira';
  var DEVELOPER_EMAIL = 'lucasoliveira.dev@pm.me';
  var DEVELOPER_MAILTO = 'mailto:' + DEVELOPER_EMAIL +
    '?subject=' + encodeURIComponent('Anotações do Ponto — contato');

  /* Isenção de responsabilidade exibida na seção Sobre. */
  var ABOUT_DISCLAIMER = [
    'Este app é um caderno pessoal de anotações. Ele não é um sistema ' +
    'oficial do empregador e não substitui o registro oficial de ponto, ' +
    'os requerimentos nem os prazos do seu setor.',
    'Os saldos, cotas e datas mostrados são uma referência calculada a ' +
    'partir do que você configurou e registrou aqui. Confira sempre as ' +
    'regras do seu vínculo e os prazos com o setor responsável antes ' +
    'de contar com um direito.',
    'Os dados ficam só neste aparelho, sem conta e sem internet. ' +
    'Guardar um backup fora do celular é responsabilidade sua: sem ' +
    'backup, trocar ou perder o aparelho apaga as anotações.'
  ];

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
  /* Roda seletora de mês (v0.4.1, protótipo aprovado pelo dono):
     começa em janeiro/2027 — "a gente não vai trabalhar com coisas
     passadas" — e vai até 5 anos à frente da vigência mais distante
     entre a atual (a de hoje) e a exibida. Vigência anterior a
     jan/2027 não entra na roda: continua alcançável só pelas setas
     ‹ › do cabeçalho (navegação existente não quebra); se a exibida
     for anterior, a roda abre centrada em jan/2027, o item mais
     próximo. A atual e a exibida vêm marcadas. */
  var MONTH_WHEEL_START = '2027-01';
  function monthWheelOptions(viewedKey, currentKey, closingDay) {
    var start = MONTH_WHEEL_START;
    var far = viewedKey > currentKey ? viewedKey : currentKey;
    if (far < start) far = start;
    var end = shiftPeriodKey(far, 60);
    var opts = [];
    for (var key = start; ; key = shiftPeriodKey(key, 1)) {
      var p = periodByKey(key, closingDay);
      opts.push({
        key: key, year: p.year, month: p.month,
        start: p.start, end: p.end, label: p.label,
        isCurrent: key === currentKey,
        isViewed: key === viewedKey
      });
      if (key === end) break;
    }
    return opts;
  }
  /* Estilo de um item da roda pela distância (em itens, pode ser
     fracionária durante a rolagem) até o centro: selecionado maior e
     forte, vizinhos progressivamente menores e apagados, com leve
     inclinação de roda. Interpolação linear entre âncoras do
     protótipo aprovado; além de 3 itens, mantém o menor tamanho e
     segue apagando até o piso. */
  var WHEEL_ANCHORS = [
    { size: 31, weight: 800, opacity: 1 },
    { size: 23.5, weight: 650, opacity: 0.72 },
    { size: 19, weight: 600, opacity: 0.46 },
    { size: 16, weight: 550, opacity: 0.28 }
  ];
  function wheelItemStyle(distance) {
    var d = Math.abs(+distance || 0);
    var a, b, t;
    if (d >= WHEEL_ANCHORS.length - 1) {
      a = WHEEL_ANCHORS[WHEEL_ANCHORS.length - 1];
      return {
        fontSize: a.size, weight: a.weight,
        opacity: Math.max(0.12, a.opacity - (d - 3) * 0.08),
        tilt: Math.max(-3, Math.min(3, +distance || 0)) * -13 || 0
      };
    }
    var i = Math.floor(d);
    a = WHEEL_ANCHORS[i]; b = WHEEL_ANCHORS[i + 1]; t = d - i;
    return {
      fontSize: a.size + (b.size - a.size) * t,
      weight: Math.round(a.weight + (b.weight - a.weight) * t),
      opacity: a.opacity + (b.opacity - a.opacity) * t,
      tilt: Math.max(-3, Math.min(3, +distance || 0)) * -13 || 0
    };
  }

  /* Resumo dinâmico "Nesta vigência" (v0.4.0): todos os tipos entram
     (temporário sem justificada, salvo anotação antiga com ocorrência
     na vigência, que continua aparecendo), ordenados por prioridade —
     (0) tipo com pendência, (1) tipo com ocorrência, (2) zerado.
     Dentro da prioridade, mais pendências primeiro; empate segue a
     ordem canônica dos tipos. Valor por tipo: minutos nas horas,
     dias nos intervalos, registros na digital. */
  function vigenciaSummary(notes, period, settings) {
    var inPeriod = notesInPeriod(notes, period, settings.closingDay);
    var rows = [];
    TYPE_ORDER.forEach(function (type, idx) {
      var items = inPeriod.filter(function (n) { return n.type === type; });
      /* Temporário: a linha Faltas continua (abonada e demais subtipos
         existem); só o subtipo justificada some das telas. */
      var pending = items.filter(function (n) { return !n.resolved; }).length;
      var days = items.reduce(function (sum, n) { return sum + noteDays(n); }, 0);
      var minutes = items.reduce(function (sum, n) {
        return sum + hoursMinutes(n.startTime, n.endTime);
      }, 0);
      var value;
      if (type === 'hora_extra' || type === 'hora_compensada') {
        value = formatMinutes(minutes);
      } else if (type === 'digital') {
        value = plural(items.length, 'registro', 'registros');
      } else {
        value = plural(days, 'dia', 'dias');
      }
      rows.push({
        type: type, label: TYPES[type].label,
        count: items.length, pending: pending,
        days: days, minutes: minutes, value: value,
        priority: pending > 0 ? 0 : items.length > 0 ? 1 : 2,
        order: idx
      });
    });
    rows.sort(function (a, b) {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.pending !== b.pending) return b.pending - a.pending;
      return a.order - b.order;
    });
    return rows;
  }

  /* Compilado da aba Faltas (v0.5.0): uma linha por subtipo de falta
     + atestado, na vigência, com a mesma priorização do "Nesta
     vigência" (pendência > ocorrência > zerado). Temporário sem
     justificada, salvo anotação antiga com ocorrência. */
  function faltasSummary(notes, period, settings) {
    var inPeriod = notesInPeriod(notes, period, settings.closingDay);
    var rows = [];
    ABSENCE_KIND_ORDER.forEach(function (kind, idx) {
      var items = inPeriod.filter(function (n) {
        return absenceKindOf(n) === kind;
      });
      if (kind === 'justificada' && !settings.justEnabled && !items.length) {
        return;
      }
      var pending = items.filter(function (n) { return !n.resolved; }).length;
      var days = items.reduce(function (sum, n) { return sum + noteDays(n); }, 0);
      rows.push({
        kind: kind, label: ABSENCE_KINDS[kind], count: items.length,
        pending: pending, days: days,
        value: plural(days, 'dia', 'dias'),
        priority: pending > 0 ? 0 : items.length > 0 ? 1 : 2, order: idx
      });
    });
    var atestados = inPeriod.filter(function (n) { return n.type === 'atestado'; });
    var atPending = atestados.filter(function (n) { return !n.resolved; }).length;
    var atDays = atestados.reduce(function (sum, n) {
      return sum + noteDays(n);
    }, 0);
    rows.push({
      kind: 'atestado', label: 'Atestado', count: atestados.length,
      pending: atPending, days: atDays,
      value: plural(atDays, 'dia', 'dias'),
      priority: atPending > 0 ? 0 : atestados.length > 0 ? 1 : 2,
      order: ABSENCE_KIND_ORDER.length
    });
    rows.sort(function (a, b) {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.pending !== b.pending) return b.pending - a.pending;
      return a.order - b.order;
    });
    return rows;
  }

  function defaultDateForPeriod(period, todayISO) {
    if (todayISO < period.start) return period.start;
    if (todayISO > period.end) return period.end;
    return todayISO;
  }

  function noteDays(note) {
    if (SINGLE_DAY_KINDS[absenceKindOf(note)]) return 1;
    if ((RANGE_TYPES[note.type] || absenceKindOf(note)) &&
        note.endDate && note.endDate >= note.date) {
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
    var v = +b[year];
    return isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  /* Uso de cota anual: baseline do ano + dias registrados cujos períodos
     fecham naquele ano (período jan/2027 usa a cota de 2027). */
  function quotaUsage(notes, settings, kind, year, closingDay, excludeId) {
    var recorded = 0;
    notes.forEach(function (n) {
      if (absenceKindOf(n) !== kind || n.id === excludeId) return;
      if (periodForDate(n.date, closingDay).year === year) recorded += noteDays(n);
    });
    var baseline = baselineFor(settings, kind, year);
    return { baseline: baseline, recorded: recorded, used: baseline + recorded };
  }

  function latestAbonadaDate(notes, excludeId) {
    var latest = null;
    notes.forEach(function (n) {
      if (absenceKindOf(n) !== 'abonada' || n.id === excludeId) return;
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
    if (h === 0) return m + ' min';
    return h + 'h' + (m ? pad(m) : '');
  }

  /* Plural correto sem "(s)"/"(ões)": plural(1,'anotação','anotações'). */
  function plural(n, singular, pluralForm) {
    return n + ' ' + (n === 1 ? singular : pluralForm);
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

  /* Dia da semana (exibição na tela; o resumo copiável não muda). */
  var WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var WEEKDAYS_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
                       'quinta-feira', 'sexta-feira', 'sábado'];
  function weekdayIndex(iso) {
    if (!isValidISO(iso)) return -1;
    return new Date(toUTC(iso)).getUTCDay();
  }
  function weekdayShort(iso) {
    var i = weekdayIndex(iso);
    return i < 0 ? '' : WEEKDAYS_SHORT[i];
  }
  function weekdayLong(iso) {
    var i = weekdayIndex(iso);
    return i < 0 ? '' : WEEKDAYS_LONG[i];
  }
  /* "seg, 12/01/2027" */
  function formatDateWeekday(iso) {
    if (!isValidISO(iso)) return iso || '';
    return weekdayShort(iso) + ', ' + formatDateBR(iso);
  }
  /* "seg 12/01 a qua 14/01/2027" */
  function formatRangeWeekday(start, end) {
    return weekdayShort(start) + ' ' + formatDateShort(start) + ' a ' +
      weekdayShort(end) + ' ' + formatDateBR(end);
  }

  function noteLine(n) {
    var base;
    if (n.type === 'digital') {
      base = formatDateBR(n.date) + ' — ' + (MOMENTS[n.moment] || n.moment) +
             (n.time ? ' às ' + n.time : '') +
             (REASONS[n.reason] ? ' — motivo: ' + REASONS[n.reason].toLowerCase() : '');
    } else if (RANGE_TYPES[n.type]) {
      base = (n.endDate && n.endDate !== n.date)
        ? formatDateBR(n.date) + ' a ' + formatDateBR(n.endDate) +
          ' (' + noteDays(n) + (noteDays(n) > 1 ? ' dias' : ' dia') + ')'
        : formatDateBR(n.date);
      if (n.type === 'falta' && absenceKindLabel(n)) {
        base += ' — ' + absenceKindLabel(n).toLowerCase();
      }
      if (n.type === 'atestado' && atestadoPeriodOf(n) !== 'dia') {
        base += ' — ' + atestadoPeriodLabel(n).toLowerCase();
      }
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
    saldoLines(period, allNotes, settings, todayISO).forEach(function (l) {
      lines.push('  ' + l);
    });
    return lines.join('\n');
  }

  /* Linhas de saldo (sem indentação): fonte única do resumo copiável e
     da apresentação visual do resumo na tela. */
  function saldoLines(period, allNotes, settings, todayISO) {
    var closingDay = settings.closingDay;
    var lines = [];
    if (settings.abonadaMode === 'intervalo') {
      var st = abonadaIntervalStatus(allNotes, settings, todayISO);
      if (st.needsConfig) {
        lines.push('Abonada: direito disponível (configure o último gozo em Ajustes)');
      } else if (st.available) {
        lines.push('Abonada: disponível desde ' + formatDateBR(st.nextRight) +
                   (st.reference ? ' (último gozo em ' + formatDateBR(st.reference) + ')' : ''));
      } else {
        lines.push('Abonada: próxima a partir de ' + formatDateBR(st.nextRight) +
                   (st.reference ? ' (último gozo em ' + formatDateBR(st.reference) + ')' :
                    ' (contagem desde a admissão/início configurado)'));
      }
    } else {
      var qa = quotaUsage(allNotes, settings, 'abonada', period.year, closingDay);
      lines.push('Abonadas ' + period.year + ': restam ' +
                 Math.max(0, settings.abonadaQuota - qa.used) + ' de ' +
                 settings.abonadaQuota + ' (usadas ' + qa.used + ')');
    }
    if (settings.justEnabled) {
      var qj = quotaUsage(allNotes, settings, 'justificada', period.year, closingDay);
      lines.push('Faltas justificadas ' + period.year + ': restam ' +
                 Math.max(0, settings.justQuota - qj.used) + ' de ' +
                 settings.justQuota + ' (usadas ' + qj.used + ')');
    }
    return lines;
  }

  /* Saldo de cota anual pronto para o card: restam/usadas/cota e nível
     de alerta (0 = esgotado, 1 = acabando). */
  function quotaBalance(notes, settings, kind, year, closingDay) {
    var quota = kind === 'abonada' ? settings.abonadaQuota : settings.justQuota;
    var usage = quotaUsage(notes, settings, kind, year, closingDay);
    var remaining = Math.max(0, quota - usage.used);
    return {
      quota: quota, used: usage.used, remaining: remaining,
      alert: remaining === 0 ? 'esgotado' : remaining === 1 ? 'acabando' : ''
    };
  }

  /* Descrição do item Faltas na folha "Nova anotação": lista os tipos
     de falta possíveis para o vínculo (temporário sem justificada),
     sem saldo — saldo/disponibilidade é destaque dentro do formulário
     ao escolher o subtipo (v0.5.4, pedido do dono). */
  function absenceKindsDescription(settings) {
    /* Curta de propósito (auditoria v0.6.0, item 6): a lista completa
       quebrava em duas linhas e o item Faltas ficava mais alto que os
       outros da folha. Os subtipos aparecem no formulário. */
    return settings.justEnabled
      ? 'Abonada, justificada e outras faltas'
      : 'Abonada e outras faltas';
  }

  /* Disponibilidade/saldo do subtipo escolhido, em destaque no topo
     do formulário de Falta: situação na vigência de referência (a da
     data escolhida) e saldo do ano da cota dela, juntos. Só informa —
     criar continua permitido, o alerta de cota não bloqueia. Retorna
     null para subtipos sem cota (folga/licença/outra: só registro). */
  function restamText(remaining, quota, year) {
    return (remaining === 1 ? 'resta 1' : 'restam ' + remaining) +
      ' de ' + quota + ' em ' + year;
  }
  function typeAvailabilityDescription(type, notes, settings, today, kind) {
    var period = periodForDate(today, settings.closingDay);
    if (kind === 'justificada' || type === 'justificada') {
      var balJ = quotaBalance(notes, settings, 'justificada', period.year,
        settings.closingDay);
      if (balJ.remaining <= 0) return 'Sem saldo em ' + period.year;
      var txtJ = restamText(balJ.remaining, balJ.quota, period.year);
      return txtJ.charAt(0).toUpperCase() + txtJ.slice(1);
    }
    if (kind !== 'abonada' && type !== 'abonada') return null;
    if (settings.abonadaMode === 'intervalo') {
      var st = abonadaIntervalStatus(notes, settings, today);
      var cada = '1 a cada ' + plural(st.months, 'mês', 'meses');
      if (st.needsConfig) return 'Disponível para tirar agora';
      if (st.available) return 'Disponível para tirar · ' + cada;
      return 'Poderá tirar a partir de ' + formatDateBR(st.nextRight) +
        ' · ' + cada;
    }
    var balA = quotaBalance(notes, settings, 'abonada', period.year,
      settings.closingDay);
    /* Máximo 0 é configurável nos Ajustes: respeitar o 0 (só ausência
       do campo cai no padrão 1) para a disponibilidade não dizer
       "pode tirar" quando o aviso de máximo diz o contrário. */
    var max = settings.abonadaMaxPerPeriod === undefined ||
      settings.abonadaMaxPerPeriod === null
      ? 1 : Math.max(0, settings.abonadaMaxPerPeriod);
    var inPeriod = notesInPeriod(notes, period, settings.closingDay)
      .filter(function (n) { return absenceKindOf(n) === 'abonada'; })
      .reduce(function (sum, n) { return sum + noteDays(n); }, 0);
    /* Efetivo: sempre as duas informações juntas — situação nesta
       vigência E saldo restante do ano, inclusive já tendo usado. */
    var saldo = balA.remaining <= 0
      ? 'sem saldo em ' + period.year
      : restamText(balA.remaining, balA.quota, period.year);
    if (max === 0) {
      return 'Máximo de 0 abonadas por vigência nos Ajustes · ' + saldo;
    }
    if (inPeriod >= max) {
      return (max === 1
        ? 'Já usou a desta vigência'
        : 'Já usou ' + inPeriod + ' de ' + max + ' desta vigência') +
        ' · ' + saldo;
    }
    if (balA.remaining <= 0) {
      return 'Ainda não usou a desta vigência · ' + saldo;
    }
    return 'Pode tirar nesta vigência' +
      (max > 1 && inPeriod > 0
        ? ' (' + inPeriod + ' de ' + max + ' já usadas)' : '') +
      ' · ' + saldo;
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
      theme: 'sistema',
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

  /* Pedido para ligar/desligar a falta justificada nos Ajustes.
     Falta justificada é só de servidor efetivo: com vínculo temporário,
     tentar ligar NÃO aplica nada e devolve needsConfirm — a interface
     pergunta se quer mudar para efetivo; confirmando, aplica-se o preset
     de efetivo inteiro (applyPreset), recusando fica tudo como estava.
     Nos demais vínculos liga/desliga livre, marcando o perfil como
     personalizado (mexeu num controle avulso). */
  function requestJustEnabled(settings, enabled) {
    var s = JSON.parse(JSON.stringify(settings));
    if (enabled && s.profile === 'temporario') {
      s.justEnabled = false;
      return { needsConfirm: true, settings: s };
    }
    s.justEnabled = !!enabled;
    s.profile = 'personalizado';
    return { needsConfirm: false, settings: s };
  }


  /* ---------------- temas ---------------- */
  /* Metadados dos temas (tokens visuais ficam em themes.css). statusBar é a
     cor que a ponte nativa aplica à barra de status; darkIcons = ícones
     escuros sobre fundo claro. */
  var THEMES = [
    { id: 'sistema', label: 'Sistema', scheme: 'auto',
      description: 'Segue o aparelho',
      swatches: ['#eef4f8', '#101f2e', '#3fd0c4'], statusBar: '#101f2e', darkIcons: false },
    { id: 'claro', label: 'Claro', scheme: 'light',
      description: 'Azul-petróleo claro',
      swatches: ['#eef4f8', '#ffffff', '#3fd0c4'], statusBar: '#eef4f8', darkIcons: true },
    { id: 'escuro', label: 'Escuro', scheme: 'dark',
      description: 'Azul-petróleo escuro',
      swatches: ['#233e55', '#1d354a', '#3fd0c4'], statusBar: '#233e55', darkIcons: false },
    { id: 'vidro-claro', label: 'Liquid Glass claro', scheme: 'light',
      description: 'Vidro translúcido claro',
      swatches: ['#a8e0f0', '#f6c9e0', '#ffffff'], statusBar: '#bfe6f2', darkIcons: true },
    { id: 'vidro-escuro', label: 'Liquid Glass escuro', scheme: 'dark',
      description: 'Vidro fumê escuro',
      swatches: ['#16283f', '#3a2a55', '#7fd4e8'], statusBar: '#16283f', darkIcons: false },
    { id: 'amoled', label: 'AMOLED', scheme: 'dark',
      description: 'Preto puro p/ OLED',
      swatches: ['#000000', '#0a0a0a', '#35c4dc'], statusBar: '#000000', darkIcons: false },
    { id: 'alto-contraste', label: 'Alto contraste', scheme: 'light',
      description: 'Bordas fortes',
      swatches: ['#ffffff', '#000000', '#0033cc'], statusBar: '#ffffff', darkIcons: true },
    { id: 'corinthians', label: 'Corinthians', scheme: 'dark',
      description: 'Preto e branco do Timão',
      swatches: ['#0a0a0a', '#ffffff', '#c8102e'], statusBar: '#0a0a0a', darkIcons: false }
  ];
  function themeById(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return THEMES[0];
  }
  /* Tema concreto para barra de status: "sistema" resolve pelo aparelho. */
  function resolveTheme(id, prefersDark) {
    if (id === 'sistema') return themeById(prefersDark ? 'escuro' : 'claro');
    return themeById(id);
  }

  /* Rascunho dos Ajustes difere do salvo? Comparação normalizada:
     baseline de ano ausente vale 0 (o formulário grava o ano exibido
     mesmo sem mexer — isso não é alteração), e profile
     "personalizado" com todos os controles iguais ao salvo também
     não é (ele só aparece ao editar um campo; desfazer a edição de
     volta ao valor salvo limpa o rascunho). É o que decide a barra
     Cancelar/Salvar aparecer e o descarte pedir confirmação. */
  function settingsChanged(saved, draft) {
    if (!saved || !draft) return !!draft !== !!saved;
    function canon(s) {
      var c = JSON.parse(JSON.stringify(s));
      ['abonada', 'justificada'].forEach(function (kind) {
        var years = (c.baselines && c.baselines[kind]) || {};
        Object.keys(years).forEach(function (y) {
          if (!years[y]) delete years[y];
        });
      });
      return c;
    }
    var a = canon(saved), b = canon(draft);
    if (JSON.stringify(a) === JSON.stringify(b)) return false;
    if (b.profile === 'personalizado' && a.profile !== 'personalizado') {
      b.profile = a.profile;
      if (JSON.stringify(a) === JSON.stringify(b)) return false;
    }
    return true;
  }

  /* ---------------- sanitização / migração de estado ---------------- */
  function clampInt(v, min, max, fallback) {
    var n = Math.round(+v);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }
  function sanitizeSettings(raw) {
    var d = defaultSettings();
    if (!raw || typeof raw !== 'object') return d;
    var s = {};
    s.closingDay = clampInt(raw.closingDay, 1, 31, d.closingDay);
    s.profile = ['efetivo', 'temporario', 'personalizado'].indexOf(raw.profile) >= 0
      ? raw.profile : d.profile;
    s.justEnabled = raw.justEnabled === undefined ? d.justEnabled : !!raw.justEnabled;
    /* Normalização v2.3.4: temporário não tem falta justificada. Estado
       antigo no aparelho ou backup importado com essa combinação é
       corrigido aqui (cobre carregamento, importação e salvamento dos
       Ajustes, que passam por esta função) desligando a justificada —
       sem apagar anotações nem o saldo inicial guardado. */
    if (s.profile === 'temporario') s.justEnabled = false;
    s.justQuota = clampInt(raw.justQuota, 0, 366, d.justQuota);
    s.abonadaMode = raw.abonadaMode === 'intervalo' ? 'intervalo' : 'anual';
    s.abonadaQuota = clampInt(raw.abonadaQuota, 0, 366, d.abonadaQuota);
    s.abonadaMaxPerPeriod = clampInt(raw.abonadaMaxPerPeriod, 0, 31, d.abonadaMaxPerPeriod);
    s.intervalMonths = clampInt(raw.intervalMonths, 1, 24, d.intervalMonths);
    s.lastTaken = isValidISO(raw.lastTaken) ? raw.lastTaken : '';
    s.countStart = isValidISO(raw.countStart) ? raw.countStart : '';
    s.theme = themeById(raw.theme).id === raw.theme ? raw.theme : 'sistema';
    s.baselines = { abonada: {}, justificada: {} };
    ['abonada', 'justificada'].forEach(function (kind) {
      var src = raw.baselines && raw.baselines[kind];
      if (src && typeof src === 'object') {
        Object.keys(src).forEach(function (year) {
          var y = +year;
          if (y >= 2000 && y <= 2100) {
            s.baselines[kind][String(y)] = clampInt(src[year], 0, 366, 0);
          }
        });
      }
    });
    /* Migração v1: quem nunca mexeu nos saldos mantém o padrão 2026 zerado
       apenas se o objeto de baselines nem existia. */
    if (!raw.baselines) s.baselines = d.baselines;
    return s;
  }

  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  function sanitizeNote(raw, seenIds) {
    if (!raw || typeof raw !== 'object') return null;
    var legacyKind = (raw.type === 'abonada' || raw.type === 'justificada')
      ? raw.type : '';
    var type = legacyKind ? 'falta' : raw.type;
    if (!TYPES[type] || !isValidISO(raw.date)) return null;
    var id = typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : null;
    if (!id || seenIds[id]) {
      id = 'n' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }
    seenIds[id] = true;
    var endDate = isValidISO(raw.endDate) && raw.endDate >= raw.date ? raw.endDate : raw.date;
    /* Abonada/folga aniversário antiga de vários dias (backup/dado
       anterior à regra de um dia só) colapsa para o dia inicial na
       leitura — não recusa a anotação, só passa a contar o 1 dia
       que a regra permite. */
    var kind = legacyKind || (type === 'falta' && ABSENCE_KINDS[raw.absenceKind]
      ? raw.absenceKind : '');
    if (SINGLE_DAY_KINDS[kind]) endDate = raw.date;
    return {
      id: id,
      type: type,
      date: raw.date,
      endDate: RANGE_TYPES[type] ? endDate : raw.date,
      time: TIME_RE.test(raw.time || '') ? raw.time : '',
      moment: MOMENTS[raw.moment] ? raw.moment : 'entrada',
      reason: type === 'digital' && REASONS[raw.reason] ? raw.reason : '',
      /* Migração v0.5.0: abonada/justificada antigas viram Falta com
         subtipo; falta sem subtipo legível cai em "outra" (tolerante
         no aparelho — a importação valida antes, estrita). */
      absenceKind: type === 'falta'
        ? (legacyKind || (ABSENCE_KINDS[raw.absenceKind]
            ? raw.absenceKind : 'outra'))
        : '',
      absenceReason: type === 'falta' && typeof raw.absenceReason === 'string'
        ? raw.absenceReason.slice(0, 120) : '',
      atestadoPeriod: type === 'atestado' ? atestadoPeriodOf(raw) : '',
      startTime: TIME_RE.test(raw.startTime || '') ? raw.startTime : '',
      endTime: TIME_RE.test(raw.endTime || '') ? raw.endTime : '',
      note: typeof raw.note === 'string' ? raw.note.slice(0, 500) : '',
      resolved: !!raw.resolved,
      createdAt: isFinite(+raw.createdAt) && +raw.createdAt > 0 ? +raw.createdAt : 0
    };
  }

  /* Estado completo a partir de JSON qualquer (dados locais ou backup).
     Retorna null se não parecer um estado do app. Migra v1 -> v2
     preservando anotações e configurações (tema entra como "sistema"). */
  function sanitizeState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var looksLikeState = Array.isArray(raw.notes) ||
      (raw.settings && typeof raw.settings === 'object');
    if (!looksLikeState) return null;
    var seen = {};
    var notes = [];
    if (Array.isArray(raw.notes)) {
      raw.notes.forEach(function (n) {
        var clean = sanitizeNote(n, seen);
        if (clean) notes.push(clean);
      });
    }
    return {
      version: 2,
      onboarded: !!raw.onboarded,
      settings: sanitizeSettings(raw.settings),
      notes: notes,
      /* Metadado só do aparelho: nunca vai no arquivo exportado e
         importar/restaurar não o altera (ver buildBackupPayload). */
      lastBackupAt: isValidDateTime(raw.lastBackupAt) ? raw.lastBackupAt : ''
    };
  }

  function isValidDateTime(v) {
    return typeof v === 'string' && v.length >= 10 &&
      isValidISO(v.slice(0, 10)) && !isNaN(Date.parse(v));
  }

  /* Payload exportado: sem metadados do aparelho (lastBackupAt fica). */
  function buildBackupPayload(state, exportedAt) {
    return {
      app: 'anotacoes-do-ponto', version: 2, exportedAt: exportedAt,
      onboarded: true, settings: state.settings, notes: state.notes
    };
  }

  /* Estado que entra (importação ou restauração) preservando o que é só
     deste aparelho: a data do último backup não muda ao importar. */
  function withDeviceMeta(currentState, nextState) {
    var out = JSON.parse(JSON.stringify(nextState));
    out.lastBackupAt = currentState && isValidDateTime(currentState.lastBackupAt)
      ? currentState.lastBackupAt : '';
    return out;
  }

  /* Cópia dedicada de antes da importação: arquivo próprio na ponte
     nativa, que salvamentos comuns nunca sobrescrevem. */
  function makePreImportSnapshot(state, savedAt) {
    return JSON.stringify({ kind: 'pre-import', savedAt: savedAt, state: state });
  }
  function parsePreImportSnapshot(text) {
    if (!text) return null;
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return null; }
    if (!raw || raw.kind !== 'pre-import' || !raw.state) return null;
    var state = sanitizeState(raw.state);
    if (!state) return null;
    state.onboarded = true;
    return { savedAt: isValidDateTime(raw.savedAt) ? raw.savedAt : '', state: state };
  }

  /* Identificação da anotação na mensagem ao usuário: posição no arquivo,
     tipo e data quando dá para ler — sem id técnico (ciclo 2, R2). */
  function noteRef(raw, index) {
    var details = [];
    if (raw && (raw.type === 'abonada' || raw.type === 'justificada')) {
      details.push(ABSENCE_KINDS[raw.type]);
    } else if (raw && TYPES[raw.type]) {
      details.push(raw.type === 'falta' && ABSENCE_KINDS[raw.absenceKind]
        ? 'Falta — ' + ABSENCE_KINDS[raw.absenceKind]
        : TYPES[raw.type].label);
    }
    if (raw && isValidISO(raw.date)) details.push(formatDateBR(raw.date));
    return 'anotação ' + (index + 1) +
      (details.length ? ' (' + details.join(', ') + ')' : '');
  }

  /* Importação: validação ESTRUTURAL estrita antes de gravar qualquer
     coisa — JSON/estrutura quebrada rejeita o arquivo inteiro dizendo
     qual anotação falhou e por quê. NÃO aplica regras novas de cadastro
     (ex.: digital em data futura antiga continua aceita), migrações e
     campos opcionais legítimos passam. Isto vale só para importar; o
     carregamento dos dados já no aparelho segue com sanitizeState. */
  function validateBackup(raw) {
    function fail(error) { return { ok: false, error: error }; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return fail('O arquivo não é um backup do Anotações do Ponto.');
    }
    if (raw.app !== undefined && raw.app !== 'anotacoes-do-ponto') {
      return fail('Esse backup é de outro aplicativo.');
    }
    if (raw.version !== undefined &&
        (typeof raw.version !== 'number' || !isFinite(raw.version))) {
      return fail('O backup tem uma versão ilegível e não foi importado.');
    }
    if (+raw.version > 2) {
      return fail('Backup de uma versão mais nova do app. Atualize o app antes de importar.');
    }
    if (!Array.isArray(raw.notes)) {
      return fail('O backup não tem a lista de anotações reconhecível.');
    }
    if (!raw.settings || typeof raw.settings !== 'object' || Array.isArray(raw.settings)) {
      return fail('O backup não tem configurações reconhecíveis.');
    }
    var setErr = validateSettingsStructure(raw.settings);
    if (setErr) return fail('Configurações do backup inválidas: ' + setErr);
    var seen = {};
    for (var i = 0; i < raw.notes.length; i++) {
      var err = validateNoteStructure(raw.notes[i], seen);
      if (err) {
        return fail('Não importei nada: a ' + noteRef(raw.notes[i], i) +
          ' tem um problema (' + err + '). Suas anotações atuais não foram ' +
          'alteradas. Corrija o arquivo ou exporte o backup de novo.');
      }
    }
    var state = sanitizeState(raw);
    if (!state) return fail('Não consegui ler esse backup.');
    state.onboarded = true;
    return { ok: true, state: state };
  }

  function isIntIn(v, min, max) {
    return typeof v === 'number' && isFinite(v) &&
      Math.round(v) === v && v >= min && v <= max;
  }
  function validateSettingsStructure(s) {
    if (s.closingDay !== undefined && !isIntIn(s.closingDay, 1, 31)) {
      return 'dia de fechamento fora de 1–31.';
    }
    if (s.profile !== undefined &&
        ['efetivo', 'temporario', 'personalizado'].indexOf(s.profile) < 0) {
      return 'perfil desconhecido.';
    }
    if (s.justEnabled !== undefined && typeof s.justEnabled !== 'boolean') {
      return 'controle de justificadas ilegível.';
    }
    var quotas = [['justQuota', 366, 'cota de justificadas'],
                  ['abonadaQuota', 366, 'cota de abonadas'],
                  ['abonadaMaxPerPeriod', 31, 'máximo de abonadas por vigência'],
                  ['intervalMonths', 24, 'intervalo da abonada']];
    for (var i = 0; i < quotas.length; i++) {
      var key = quotas[i][0];
      if (s[key] !== undefined && !isIntIn(s[key], key === 'intervalMonths' ? 1 : 0, quotas[i][1])) {
        return quotas[i][2] + ' fora da faixa.';
      }
    }
    if (s.abonadaMode !== undefined && ['anual', 'intervalo'].indexOf(s.abonadaMode) < 0) {
      return 'modo de abonada desconhecido.';
    }
    if ((s.lastTaken !== undefined && s.lastTaken !== '' && !isValidISO(s.lastTaken)) ||
        (s.countStart !== undefined && s.countStart !== '' && !isValidISO(s.countStart))) {
      return 'data de gozo/início de contagem inválida.';
    }
    if (s.theme !== undefined && themeById(s.theme).id !== s.theme) {
      return 'tema desconhecido.';
    }
    if (s.baselines !== undefined) {
      if (!s.baselines || typeof s.baselines !== 'object' || Array.isArray(s.baselines)) {
        return 'saldos iniciais ilegíveis.';
      }
      var kinds = ['abonada', 'justificada'];
      for (var k = 0; k < kinds.length; k++) {
        var src = s.baselines[kinds[k]];
        if (src === undefined) continue;
        if (!src || typeof src !== 'object' || Array.isArray(src)) {
          return 'saldo inicial de ' + kinds[k] + ' ilegível.';
        }
        var years = Object.keys(src);
        for (var y = 0; y < years.length; y++) {
          if (!/^\d{4}$/.test(years[y]) || +years[y] < 2000 || +years[y] > 2100 ||
              !isIntIn(src[years[y]], 0, 366)) {
            return 'saldo inicial de ' + kinds[k] + ' fora da faixa.';
          }
        }
      }
    }
    return '';
  }

  /* Estrutura de uma anotação importada. Campos opcionais ausentes são
     legítimos (migração); campo presente com tipo/valor quebrado rejeita.
     Sem regra de cadastro: data futura, cota e perfil não são conferidos. */
  function validateNoteStructure(raw, seenIds) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'formato não reconhecido';
    if (!TYPES[raw.type] && raw.type !== 'abonada' &&
        raw.type !== 'justificada') return 'tipo desconhecido';
    if (raw.type === 'falta' &&
        (typeof raw.absenceKind !== 'string' ||
         !ABSENCE_KINDS[raw.absenceKind])) {
      return 'tipo de falta desconhecido';
    }
    if (raw.absenceKind !== undefined && raw.absenceKind !== null &&
        raw.absenceKind !== '' &&
        (typeof raw.absenceKind !== 'string' ||
         !ABSENCE_KINDS[raw.absenceKind])) {
      return 'tipo de falta ilegível';
    }
    if (raw.absenceReason !== undefined && raw.absenceReason !== null &&
        typeof raw.absenceReason !== 'string') {
      return 'motivo da falta ilegível';
    }
    if (raw.atestadoPeriod !== undefined && raw.atestadoPeriod !== null &&
        raw.atestadoPeriod !== '' &&
        (typeof raw.atestadoPeriod !== 'string' ||
         !ATESTADO_PERIODS[raw.atestadoPeriod])) {
      return 'período do atestado desconhecido';
    }
    if (!isValidISO(raw.date)) return 'data inválida';
    if (raw.endDate !== undefined && raw.endDate !== '' && raw.endDate !== null) {
      if (!isValidISO(raw.endDate)) return 'data final inválida';
      if (raw.endDate < raw.date) return 'data final anterior à inicial';
      if (diffDays(raw.date, raw.endDate) > 365) return 'intervalo maior que um ano';
    }
    if (raw.id !== undefined && raw.id !== null && raw.id !== '') {
      if (typeof raw.id !== 'string') return 'código interno ilegível';
      if (seenIds[raw.id]) return 'código interno duplicado';
      seenIds[raw.id] = true;
    }
    var times = [['time', 'horário inválido'],
                 ['startTime', 'hora inicial inválida'],
                 ['endTime', 'hora final inválida']];
    for (var i = 0; i < times.length; i++) {
      var v = raw[times[i][0]];
      if (v !== undefined && v !== null && v !== '' && !TIME_RE.test(v)) {
        return times[i][1];
      }
    }
    if (raw.moment !== undefined && raw.moment !== null && raw.moment !== '' &&
        !MOMENTS[raw.moment]) return 'momento desconhecido';
    /* Motivo (v2.3.0): ausência é legítima (backup antigo); presente com
       tipo errado ou código desconhecido rejeita nomeando a anotação. */
    if (raw.reason !== undefined && raw.reason !== null && raw.reason !== '' &&
        (typeof raw.reason !== 'string' || !REASONS[raw.reason])) {
      return 'motivo ilegível';
    }
    if (raw.note !== undefined && raw.note !== null && typeof raw.note !== 'string') {
      return 'observação ilegível';
    }
    if (raw.resolved !== undefined && typeof raw.resolved !== 'boolean') {
      return 'status resolvida/pendente ilegível';
    }
    if (raw.createdAt !== undefined && raw.createdAt !== null &&
        (typeof raw.createdAt !== 'number' || !isFinite(raw.createdAt))) {
      return 'data de criação ilegível';
    }
    return '';
  }

  /* ---------------- validação e avisos de anotação ---------------- */
  function validateNote(draft, todayISO) {
    var errors = {};
    if (!TYPES[draft.type]) errors.type = 'Escolha o tipo da anotação.';
    if (!isValidISO(draft.date)) errors.date = 'Informe uma data válida.';
    /* Fato consumado não se registra no futuro: digital e hora extra.
       Atestado, abonada, justificada e hora compensada são planejamento. */
    if (!errors.date && todayISO && draft.date > todayISO &&
        (draft.type === 'digital' || draft.type === 'hora_extra')) {
      errors.date = draft.type === 'digital'
        ? 'Registro de Digital não pode ser em data futura.'
        : 'Hora extra não pode ser em data futura.';
    }
    if (RANGE_TYPES[draft.type]) {
      if (!isValidISO(draft.endDate)) errors.endDate = 'Informe a data final.';
      else if (isValidISO(draft.date) && draft.endDate < draft.date) {
        errors.endDate = 'A data final é anterior à inicial.';
      } else if (isValidISO(draft.date) && diffDays(draft.date, draft.endDate) > 365) {
        errors.endDate = 'Período maior que um ano — confira as datas.';
      }
    }
    if (draft.type === 'digital') {
      if (!TIME_RE.test(draft.time || '')) errors.time = 'Informe o horário esquecido.';
      if (!MOMENTS[draft.moment]) errors.moment = 'Escolha o momento.';
      if (draft.reason && !REASONS[draft.reason]) errors.reason = 'Escolha um motivo válido.';
    }
    if (draft.type === 'falta') {
      if (SINGLE_DAY_KINDS[draft.absenceKind] && isValidISO(draft.date) &&
          isValidISO(draft.endDate) && draft.endDate > draft.date) {
        errors.endDate = draft.absenceKind === 'folga_aniversario'
          ? 'Folga aniversário é de um dia só — só uma por ano-calendário.'
          : 'Abonada é de um dia só — só pode haver 1 por vigência.';
      }
      if (!ABSENCE_KINDS[draft.absenceKind]) {
        errors.absenceKind = 'Escolha o tipo da falta.';
      } else if (draft.absenceKind === 'outra' &&
                 !String(draft.absenceReason || '').trim()) {
        errors.absenceReason = 'Escreva qual é o tipo dessa falta.';
      }
    }
    if (draft.type === 'atestado' && draft.atestadoPeriod &&
        !ATESTADO_PERIODS[draft.atestadoPeriod]) {
      errors.atestadoPeriod = 'Escolha o período do atestado.';
    }
    if (draft.type === 'atestado' && draft.atestadoPeriod === 'faixa') {
      if (!TIME_RE.test(draft.startTime || '')) errors.startTime = 'Informe a hora inicial.';
      if (!TIME_RE.test(draft.endTime || '')) errors.endTime = 'Informe a hora final.';
      if (!errors.startTime && !errors.endTime &&
          draft.startTime === draft.endTime) {
        errors.endTime = 'Hora inicial e final iguais.';
      }
    }
    if (draft.type === 'hora_extra' || draft.type === 'hora_compensada') {
      if (!TIME_RE.test(draft.startTime || '')) errors.startTime = 'Informe a hora inicial.';
      if (!TIME_RE.test(draft.endTime || '')) errors.endTime = 'Informe a hora final.';
      if (!errors.startTime && !errors.endTime && draft.startTime === draft.endTime) {
        errors.endTime = 'Hora inicial e final iguais.';
      }
    }
    return errors;
  }

  /* Avisos que não bloqueiam (cota/intervalo), já excluindo a própria nota
     ao editar. Retorna lista de mensagens. */
  function noteWarnings(notes, settings, note) {
    var warnings = [];
    var period = periodForDate(note.date, settings.closingDay);
    if (absenceKindOf(note) === 'abonada' && settings.abonadaMode === 'anual') {
      var inPeriod = notesInPeriod(notes, period, settings.closingDay)
        .filter(function (n) { return absenceKindOf(n) === 'abonada' && n.id !== note.id; })
        .reduce(function (sum, n) { return sum + noteDays(n); }, 0);
      if (inPeriod + noteDays(note) > settings.abonadaMaxPerPeriod) {
        warnings.push('Isso passa do máximo de ' +
          plural(settings.abonadaMaxPerPeriod, 'abonada', 'abonadas') +
          ' na vigência de ' + period.label + '.');
      }
      var qa = quotaUsage(notes, settings, 'abonada', period.year,
        settings.closingDay, note.id);
      if (qa.used + noteDays(note) > settings.abonadaQuota) {
        warnings.push('A cota de abonadas de ' + period.year + ' (' +
          settings.abonadaQuota + ') já está esgotada ou será excedida.');
      }
    }
    if (absenceKindOf(note) === 'abonada' && settings.abonadaMode === 'intervalo') {
      var st = abonadaIntervalStatus(notes, settings, note.date, note.id);
      if (st.nextRight && note.date < st.nextRight) {
        warnings.push('Essa data é anterior ao próximo direito de abonada, que é a partir de ' +
          formatDateBR(st.nextRight) +
          (st.reference ? ' (' + st.months + ' meses do último gozo em ' +
            formatDateBR(st.reference) + ')' : '') + '.');
      }
    }
    if (absenceKindOf(note) === 'folga_aniversario') {
      /* Só uma por ano-calendário (regra do dono, v0.6.0): avisa se já
         houver outra no mesmo ano da data, sem bloquear. */
      var year = parseISO(note.date).y;
      var outra = notes.filter(function (n) {
        return absenceKindOf(n) === 'folga_aniversario' &&
          n.id !== note.id && parseISO(n.date).y === year;
      })[0];
      if (outra) {
        warnings.push('Já existe uma folga aniversário em ' + year +
          ' (' + formatDateBR(outra.date) + ') — só uma por ano-calendário.');
      }
    }
    if (absenceKindOf(note) === 'justificada') {
      var qj = quotaUsage(notes, settings, 'justificada', period.year,
        settings.closingDay, note.id);
      if (qj.used + noteDays(note) > settings.justQuota) {
        warnings.push('A cota de faltas justificadas de ' + period.year + ' (' +
          settings.justQuota + ') já está esgotada ou será excedida.');
      }
    }
    return warnings;
  }

  /* ---------------- busca e duplicar ---------------- */
  function normalizeText(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function searchNotes(notes, query) {
    var q = normalizeText(query).trim();
    if (!q) return notes.slice();
    return notes.filter(function (n) {
      var hay = normalizeText([
        TYPES[n.type] ? TYPES[n.type].label : n.type,
        n.note || '',
        formatDateBR(n.date), n.date,
        n.endDate ? formatDateBR(n.endDate) : '',
        MOMENTS[n.moment] || '',
        REASONS[n.reason] || '',
        absenceKindLabel(n), n.absenceReason || '',
        n.type === 'atestado' ? atestadoPeriodLabel(n) : '',
        n.resolved ? 'resolvida' : 'pendente'
      ].join(' '));
      return q.split(/\s+/).every(function (term) { return hay.indexOf(term) >= 0; });
    });
  }
  function duplicateNote(note, newId, now) {
    var copy = JSON.parse(JSON.stringify(note));
    copy.id = newId;
    copy.resolved = false;
    copy.createdAt = now;
    return copy;
  }

  var api = {
    APP_VERSION: APP_VERSION, APP_VERSION_CODE: APP_VERSION_CODE,
    ABOUT_DISCLAIMER: ABOUT_DISCLAIMER,
    DEVELOPER_NAME: DEVELOPER_NAME, DEVELOPER_EMAIL: DEVELOPER_EMAIL,
    DEVELOPER_MAILTO: DEVELOPER_MAILTO,
    TYPES: TYPES, TYPE_ORDER: TYPE_ORDER, MOMENTS: MOMENTS, MONTHS: MONTHS,
    REASONS: REASONS, REASON_ORDER: REASON_ORDER,
    ABSENCE_KINDS: ABSENCE_KINDS, ABSENCE_KIND_ORDER: ABSENCE_KIND_ORDER,
    ATESTADO_PERIODS: ATESTADO_PERIODS,
    ATESTADO_PERIOD_ORDER: ATESTADO_PERIOD_ORDER,
    absenceKindOf: absenceKindOf, absenceKindLabel: absenceKindLabel,
    atestadoPeriodOf: atestadoPeriodOf,
    atestadoPeriodLabel: atestadoPeriodLabel,
    faltasSummary: faltasSummary,
    RANGE_TYPES: RANGE_TYPES, allowsMultiDay: allowsMultiDay,
    pad: pad, toISO: toISO, parseISO: parseISO, isValidISO: isValidISO,
    daysInMonth: daysInMonth, addDays: addDays, diffDays: diffDays,
    addMonthsClamp: addMonthsClamp, effectiveClosing: effectiveClosing,
    periodForDate: periodForDate, periodByKey: periodByKey,
    shiftPeriodKey: shiftPeriodKey, defaultDateForPeriod: defaultDateForPeriod,
    monthWheelOptions: monthWheelOptions,
    wheelItemStyle: wheelItemStyle, MONTH_WHEEL_START: MONTH_WHEEL_START, vigenciaSummary: vigenciaSummary,
    noteDays: noteDays, notesInPeriod: notesInPeriod, sortNotes: sortNotes,
    baselineFor: baselineFor, quotaUsage: quotaUsage,
    latestAbonadaDate: latestAbonadaDate,
    abonadaIntervalStatus: abonadaIntervalStatus,
    hoursMinutes: hoursMinutes, crossesMidnight: crossesMidnight,
    formatMinutes: formatMinutes, formatDateBR: formatDateBR,
    formatDateShort: formatDateShort, noteLine: noteLine,
    WEEKDAYS_SHORT: WEEKDAYS_SHORT, WEEKDAYS_LONG: WEEKDAYS_LONG,
    weekdayShort: weekdayShort, weekdayLong: weekdayLong,
    formatDateWeekday: formatDateWeekday, formatRangeWeekday: formatRangeWeekday,
    saldoLines: saldoLines, quotaBalance: quotaBalance,
    typeAvailabilityDescription: typeAvailabilityDescription,
    absenceKindsDescription: absenceKindsDescription,
    summaryText: summaryText, defaultSettings: defaultSettings,
    applyPreset: applyPreset, requestJustEnabled: requestJustEnabled,
    settingsChanged: settingsChanged,
    THEMES: THEMES, themeById: themeById,
    resolveTheme: resolveTheme, sanitizeSettings: sanitizeSettings,
    sanitizeState: sanitizeState, validateBackup: validateBackup, plural: plural,
    buildBackupPayload: buildBackupPayload, withDeviceMeta: withDeviceMeta,
    makePreImportSnapshot: makePreImportSnapshot,
    parsePreImportSnapshot: parsePreImportSnapshot, isValidDateTime: isValidDateTime,
    validateNote: validateNote, noteWarnings: noteWarnings,
    searchNotes: searchNotes, duplicateNote: duplicateNote,
    normalizeText: normalizeText
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PontoLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
