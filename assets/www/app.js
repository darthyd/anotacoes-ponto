/* Anotações do Ponto — interface. Dados só no aparelho (ponte nativa grava
   um JSON interno); sem rede. */
(function () {
  'use strict';
  var L = window.PontoLogic;
  var Bridge = window.AndroidBridge || null;

  var DOCS = [
    { file: 'Autorizacao_Hora_Extra_nova_2026.pdf', name: 'Autorização de hora extra (nova 2026)' },
    { file: 'Requerimento_Compensacao_de_Horas.pdf', name: 'Requerimento de compensação de horas' },
    { file: 'Requerimento_Falta_Justificada.pdf', name: 'Requerimento de falta justificada' }
  ];

  function todayISO() {
    var d = new Date();
    return L.toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(id) { return document.getElementById(id); }

  /* ---------------- estado ---------------- */
  function freshState() {
    return { version: 1, onboarded: false, settings: L.defaultSettings(), notes: [] };
  }
  function sanitizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var s = freshState();
    if (raw.settings && typeof raw.settings === 'object') {
      var d = L.defaultSettings();
      Object.keys(d).forEach(function (k) {
        if (raw.settings[k] !== undefined) s.settings[k] = raw.settings[k];
      });
      if (!s.settings.baselines || typeof s.settings.baselines !== 'object') {
        s.settings.baselines = { abonada: {}, justificada: {} };
      }
      ['abonada', 'justificada'].forEach(function (k) {
        if (!s.settings.baselines[k] || typeof s.settings.baselines[k] !== 'object') {
          s.settings.baselines[k] = {};
        }
      });
      s.settings.closingDay = Math.min(31, Math.max(1, +s.settings.closingDay || 17));
    }
    if (Array.isArray(raw.notes)) {
      s.notes = raw.notes.filter(function (n) {
        return n && L.TYPES[n.type] && L.isValidISO(n.date);
      }).map(function (n) {
        if (!n.id) n.id = 'n' + Math.random().toString(36).slice(2, 10);
        n.resolved = !!n.resolved;
        return n;
      });
    }
    s.onboarded = !!raw.onboarded;
    return s;
  }
  function loadState() {
    try {
      var txt = Bridge ? Bridge.loadData() : localStorage.getItem('anotacoes-ponto');
      if (txt) {
        var parsed = sanitizeState(JSON.parse(txt));
        if (parsed) return parsed;
      }
    } catch (e) { /* começa do zero */ }
    return freshState();
  }
  var state = loadState();
  function saveState() {
    var txt = JSON.stringify(state);
    if (Bridge) Bridge.saveData(txt);
    else localStorage.setItem('anotacoes-ponto', txt);
  }
  if (!state.onboarded && state.notes.length === 0) saveState();

  var viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
  var filterType = 'todos';
  var filterStatus = 'todas';

  function settings() { return state.settings; }
  function viewPeriod() { return L.periodByKey(viewPeriodKey, settings().closingDay); }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  /* ---------------- modal ---------------- */
  var modalOpen = false;
  function openModal(title, html, onMount) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-backdrop').hidden = false;
    modalOpen = true;
    if (onMount) onMount($('modal-body'));
  }
  function closeModal() {
    $('modal-backdrop').hidden = true;
    $('modal-body').innerHTML = '';
    modalOpen = false;
  }
  $('modal-close').addEventListener('click', closeModal);
  $('modal-backdrop').addEventListener('click', function (e) {
    if (e.target === this) closeModal();
  });

  /* Confirmação por cima do modal (não perde o formulário aberto). */
  function confirmDialog(title, message, confirmLabel) {
    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.className = 'backdrop';
      wrap.style.zIndex = '55';
      wrap.innerHTML =
        '<div class="modal"><div class="modal-head"><h2>' + esc(title) + '</h2></div>' +
        '<div class="modal-body"><p style="white-space:pre-line;line-height:1.5">' + esc(message) + '</p>' +
        '<div class="form-actions">' +
        '<button class="btn secondary" data-act="no">Voltar</button>' +
        '<button class="btn primary" data-act="yes">' + esc(confirmLabel || 'Confirmar') + '</button>' +
        '</div></div></div>';
      document.body.appendChild(wrap);
      function done(v) { wrap.remove(); resolve(v); }
      wrap.querySelector('[data-act="yes"]').addEventListener('click', function () { done(true); });
      wrap.querySelector('[data-act="no"]').addEventListener('click', function () { done(false); });
      wrap.addEventListener('click', function (e) { if (e.target === wrap) done(false); });
      wrap.dataset.confirmOverlay = '1';
    });
  }
  function confirmOverlayOpen() {
    return !!document.querySelector('[data-confirm-overlay="1"]');
  }

  /* ---------------- tela principal ---------------- */
  function cardHTML(opts) {
    return '<button class="card' + (opts.span2 ? ' span2' : '') + '" data-card="' + opts.id +
      '" style="border-top-color:' + opts.color + '">' +
      '<div class="card-title" style="color:' + opts.color + '">' + esc(opts.title) + '</div>' +
      '<div class="card-big' + (opts.smallBig ? ' small' : '') + '">' + opts.big + '</div>' +
      '<div class="card-sub">' + opts.sub + '</div></button>';
  }

  function render() {
    var s = settings();
    var period = viewPeriod();
    var today = todayISO();
    var currentKey = L.periodForDate(today, s.closingDay).key;
    var periodNotes = L.notesInPeriod(state.notes, period, s.closingDay);

    $('period-label').textContent = 'Período de ' + period.label +
      (period.key === currentKey ? ' (atual)' : '');
    $('period-range').textContent = L.formatDateBR(period.start) + ' a ' + L.formatDateBR(period.end);
    var daysLeft = L.diffDays(today, period.end);
    $('period-closing').textContent = period.key === currentKey
      ? (daysLeft === 0 ? 'Fecha hoje!' :
         daysLeft === 1 ? 'Fecha amanhã (' + L.formatDateShort(period.end) + ')' :
         'Fecha em ' + daysLeft + ' dias (' + L.formatDateShort(period.end) + ')')
      : 'Fechamento em ' + L.formatDateBR(period.end);
    $('btn-current').hidden = period.key === currentKey;

    /* faixa de pendências */
    var pending = periodNotes.filter(function (n) { return !n.resolved; });
    var olderPending = state.notes.filter(function (n) {
      return !n.resolved && L.periodForDate(n.date, s.closingDay).key < currentKey;
    });
    var strip = $('pending-strip');
    if (pending.length || olderPending.length) {
      var html = pending.length
        ? '⏳ <strong>' + pending.length + (pending.length > 1 ? ' pendências' : ' pendência') +
          '</strong> neste período para justificar/entregar.'
        : '✅ Nenhuma pendência neste período.';
      if (olderPending.length && period.key === currentKey) {
        var oldest = olderPending.slice().sort(function (a, b) {
          return a.date < b.date ? -1 : 1;
        })[0];
        var oldestPeriod = L.periodForDate(oldest.date, s.closingDay);
        html += '<span class="older">E ' + olderPending.length +
          ' de períodos anteriores. <button id="goto-older">Ver a mais antiga (' +
          esc(oldestPeriod.label) + ')</button></span>';
      }
      strip.innerHTML = html;
      strip.hidden = false;
      var gotoBtn = $('goto-older');
      if (gotoBtn) gotoBtn.addEventListener('click', function () {
        viewPeriodKey = L.periodForDate(
          olderPending.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0].date,
          s.closingDay).key;
        render();
      });
    } else {
      strip.hidden = true;
    }

    /* cards */
    function ofType(t) { return periodNotes.filter(function (n) { return n.type === t; }); }
    function daysOf(t) {
      return ofType(t).reduce(function (sum, n) { return sum + L.noteDays(n); }, 0);
    }
    function hoursOf(t) {
      return ofType(t).reduce(function (sum, n) {
        return sum + L.hoursMinutes(n.startTime, n.endTime);
      }, 0);
    }
    var cards = [];
    cards.push(cardHTML({
      id: 'digital', color: L.TYPES.digital.color, title: 'Esqueci a digital',
      big: ofType('digital').length,
      sub: ofType('digital').filter(function (n) { return !n.resolved; }).length + ' pendente(s)'
    }));
    cards.push(cardHTML({
      id: 'atestado', color: L.TYPES.atestado.color, title: 'Atestado',
      big: daysOf('atestado'),
      sub: (daysOf('atestado') === 1 ? 'dia' : 'dias') + ' · ' + ofType('atestado').length + ' anotação(ões)'
    }));

    var abonadaSpan2 = !s.justEnabled || s.abonadaMode === 'intervalo';
    if (s.abonadaMode === 'intervalo') {
      var st = L.abonadaIntervalStatus(state.notes, s, today);
      var big, sub;
      if (st.needsConfig) {
        big = 'Disponível agora';
        sub = 'Configure o último gozo nas ⚙ configurações · ' + daysOf('abonada') + ' dia(s) neste período';
      } else if (st.available) {
        big = 'Disponível desde ' + L.formatDateBR(st.nextRight);
        sub = (st.reference ? 'Último gozo em ' + L.formatDateBR(st.reference) + ' · ' : '') +
              daysOf('abonada') + ' dia(s) neste período';
      } else {
        big = 'Próxima a partir de ' + L.formatDateBR(st.nextRight);
        sub = 'Último gozo em ' + L.formatDateBR(st.reference) +
              ' · 1 a cada ' + st.months + ' meses do gozo';
      }
      cards.push(cardHTML({
        id: 'abonada', color: L.TYPES.abonada.color, title: 'Abonada',
        big: '<span class="' + (st.available ? 'ok' : 'warn') + '">' + esc(big) + '</span>',
        smallBig: true, sub: esc(sub), span2: true
      }));
    } else {
      var qa = L.quotaUsage(state.notes, s, 'abonada', period.year, s.closingDay);
      var restamA = Math.max(0, s.abonadaQuota - qa.used);
      cards.push(cardHTML({
        id: 'abonada', color: L.TYPES.abonada.color, title: 'Abonada',
        big: daysOf('abonada'),
        sub: 'dia(s) no período · <strong>restam ' + restamA + ' de ' + s.abonadaQuota +
             '</strong> em ' + period.year + ' (usadas ' + qa.used + ')',
        span2: abonadaSpan2
      }));
    }

    if (s.justEnabled) {
      var qj = L.quotaUsage(state.notes, s, 'justificada', period.year, s.closingDay);
      var restamJ = Math.max(0, s.justQuota - qj.used);
      cards.push(cardHTML({
        id: 'justificada', color: L.TYPES.justificada.color, title: 'Falta justificada',
        big: daysOf('justificada'),
        sub: 'dia(s) no período · <strong>restam ' + restamJ + ' de ' + s.justQuota +
             '</strong> em ' + period.year + ' (usadas ' + qj.used + ')'
      }));
    }

    cards.push(cardHTML({
      id: 'hora_extra', color: L.TYPES.hora_extra.color, title: 'Hora extra',
      big: L.formatMinutes(hoursOf('hora_extra')), smallBig: hoursOf('hora_extra') > 0,
      sub: ofType('hora_extra').length + ' registro(s) no período'
    }));
    cards.push(cardHTML({
      id: 'hora_compensada', color: L.TYPES.hora_compensada.color, title: 'Hora compensada',
      big: L.formatMinutes(hoursOf('hora_compensada')), smallBig: hoursOf('hora_compensada') > 0,
      sub: ofType('hora_compensada').length + ' registro(s) no período'
    }));
    cards.push(cardHTML({
      id: 'resumo', color: '#0d4d5c', title: 'Resumo do período',
      big: pending.length,
      sub: 'pendência(s) · toque para ver e copiar'
    }));
    cards.push(cardHTML({
      id: 'documentos', color: '#5d6d7e', title: 'Documentos',
      big: DOCS.length, sub: 'folhas para imprimir'
    }));
    $('cards').innerHTML = cards.join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-card]'), function (el) {
      el.addEventListener('click', function () {
        var id = el.dataset.card;
        if (id === 'documentos') openDocs();
        else if (id === 'resumo') openSummary();
        else { filterType = filterType === id ? 'todos' : id; render(); }
      });
    });

    /* filtros */
    var typeChips = [{ id: 'todos', label: 'Todas' }];
    L.TYPE_ORDER.forEach(function (t) {
      if (t === 'justificada' && !s.justEnabled &&
          !state.notes.some(function (n) { return n.type === 'justificada'; })) return;
      typeChips.push({ id: t, label: L.TYPES[t].label });
    });
    $('filter-types').innerHTML = typeChips.map(function (c) {
      return '<button class="chip' + (filterType === c.id ? ' active' : '') +
        '" data-ftype="' + c.id + '">' + esc(c.label) + '</button>';
    }).join('');
    $('filter-status').innerHTML = [
      { id: 'todas', label: 'Todas' },
      { id: 'pendentes', label: 'Pendentes' },
      { id: 'resolvidas', label: 'Resolvidas' }
    ].map(function (c) {
      return '<button class="chip' + (filterStatus === c.id ? ' active' : '') +
        '" data-fstatus="' + c.id + '">' + c.label + '</button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-ftype]'), function (el) {
      el.addEventListener('click', function () { filterType = el.dataset.ftype; render(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-fstatus]'), function (el) {
      el.addEventListener('click', function () { filterStatus = el.dataset.fstatus; render(); });
    });

    /* lista */
    var visible = periodNotes.filter(function (n) {
      if (filterType !== 'todos' && n.type !== filterType) return false;
      if (filterStatus === 'pendentes' && n.resolved) return false;
      if (filterStatus === 'resolvidas' && !n.resolved) return false;
      return true;
    });
    visible = L.sortNotes(visible);
    if (!visible.length) {
      $('notes-list').innerHTML = '<div class="empty">' +
        (periodNotes.length
          ? 'Nenhuma anotação com esses filtros neste período.'
          : 'Nenhuma anotação neste período ainda.<br>Toque em <strong>+ Nova anotação</strong> para registrar.') +
        '</div>';
    } else {
      $('notes-list').innerHTML = visible.map(function (n) {
        var t = L.TYPES[n.type];
        return '<article class="note ' + (n.resolved ? 'resolved' : 'pending') +
          '" style="border-left-color:' + t.color + '">' +
          '<div class="note-head"><span class="note-type" style="color:' + t.color + '">' +
          esc(t.label) + '</span>' +
          '<span class="pill ' + (n.resolved ? 'resolved' : 'pending') + '">' +
          (n.resolved ? 'Resolvida' : 'Pendente') + '</span></div>' +
          '<div class="note-detail">' + esc(noteDetail(n)) + '</div>' +
          (n.note ? '<div class="note-obs">' + esc(n.note) + '</div>' : '') +
          '<div class="note-actions">' +
          '<button class="' + (n.resolved ? 'reopen' : 'resolve') + '" data-act="toggle" data-id="' + n.id + '">' +
          (n.resolved ? 'Reabrir' : 'Marcar resolvida') + '</button>' +
          '<button data-act="edit" data-id="' + n.id + '">Editar</button>' +
          '<button class="delete" data-act="delete" data-id="' + n.id + '">Excluir</button>' +
          '</div></article>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#notes-list [data-act]'), function (el) {
        el.addEventListener('click', function () { noteAction(el.dataset.act, el.dataset.id); });
      });
    }
  }

  function noteDetail(n) {
    if (n.type === 'digital') {
      return L.formatDateBR(n.date) + ' · ' + (L.MOMENTS[n.moment] || '') +
        (n.time ? ' às ' + n.time : '');
    }
    if (L.RANGE_TYPES[n.type]) {
      if (n.endDate && n.endDate !== n.date) {
        return L.formatDateBR(n.date) + ' a ' + L.formatDateBR(n.endDate) +
          ' · ' + L.noteDays(n) + ' dias';
      }
      return L.formatDateBR(n.date);
    }
    return L.formatDateBR(n.date) + ' · ' + n.startTime + ' às ' + n.endTime +
      (L.crossesMidnight(n.startTime, n.endTime) ? ' (vira a noite)' : '') +
      ' · ' + L.formatMinutes(L.hoursMinutes(n.startTime, n.endTime));
  }

  function noteAction(act, id) {
    var note = state.notes.filter(function (n) { return n.id === id; })[0];
    if (!note) return;
    if (act === 'toggle') {
      note.resolved = !note.resolved;
      saveState(); render();
      toast(note.resolved ? 'Marcada como resolvida ✔' : 'Reaberta como pendente');
    } else if (act === 'edit') {
      openNoteForm(note);
    } else if (act === 'delete') {
      confirmDialog('Excluir anotação?',
        L.TYPES[note.type].label + ' — ' + noteDetail(note) + '\n\nEssa exclusão não tem volta.',
        'Excluir').then(function (ok) {
        if (!ok) return;
        state.notes = state.notes.filter(function (n) { return n.id !== id; });
        saveState(); render(); toast('Anotação excluída');
      });
    }
  }

  /* ---------------- formulário de anotação ---------------- */
  function availableTypes(editingNote) {
    return L.TYPE_ORDER.filter(function (t) {
      if (t === 'justificada' && !settings().justEnabled) {
        return editingNote && editingNote.type === 'justificada';
      }
      return true;
    });
  }

  function openNoteForm(existing) {
    var period = viewPeriod();
    var draft = existing ? JSON.parse(JSON.stringify(existing)) : {
      id: null, type: 'digital',
      date: L.defaultDateForPeriod(period, todayISO()),
      endDate: '', time: '', moment: 'entrada',
      startTime: '', endTime: '', note: '', resolved: false
    };
    if (!draft.endDate) draft.endDate = draft.date;

    openModal(existing ? 'Editar anotação' : 'Nova anotação',
      '<div class="type-grid" id="f-types"></div><div id="f-fields"></div>' +
      '<div class="field"><label for="f-note">Observação (opcional)</label>' +
      '<input id="f-note" type="text" placeholder="Ex.: entreguei a folha no RH"></div>' +
      '<div class="form-actions"><button class="btn secondary" id="f-cancel">Cancelar</button>' +
      '<button class="btn primary" id="f-save">Salvar</button></div>',
      function (body) {
        body.querySelector('#f-note').value = draft.note || '';
        renderTypeGrid();
        renderFields();
        body.querySelector('#f-cancel').addEventListener('click', closeModal);
        body.querySelector('#f-save').addEventListener('click', function () { saveNote(existing, draft); });
      });

    function renderTypeGrid() {
      $('f-types').innerHTML = availableTypes(existing).map(function (t) {
        return '<button type="button" class="type-option' + (draft.type === t ? ' selected' : '') +
          '" data-type="' + t + '" style="border-top-color:' + L.TYPES[t].color + '">' +
          esc(L.TYPES[t].label) + '</button>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#f-types [data-type]'), function (el) {
        el.addEventListener('click', function () {
          readFields();
          draft.type = el.dataset.type;
          renderTypeGrid(); renderFields();
        });
      });
    }

    function renderFields() {
      var html = '';
      if (draft.type === 'digital') {
        html = '<div class="field-row">' +
          '<div class="field"><label>Data</label><input id="f-date" type="date"></div>' +
          '<div class="field"><label>Horário esquecido</label><input id="f-time" type="time"></div></div>' +
          '<div class="field"><label>Momento</label><select id="f-moment">' +
          Object.keys(L.MOMENTS).map(function (k) {
            return '<option value="' + k + '">' + L.MOMENTS[k] + '</option>';
          }).join('') + '</select></div>';
      } else if (L.RANGE_TYPES[draft.type]) {
        html = '<div class="field-row">' +
          '<div class="field"><label>Data inicial</label><input id="f-date" type="date"></div>' +
          '<div class="field"><label>Data final</label><input id="f-enddate" type="date"></div></div>' +
          '<div class="hint">Para um dia só, deixe as duas datas iguais. ' +
          'Vários dias contam todos no período da data inicial.</div>' +
          '<div class="total-preview" id="f-days"></div>';
      } else {
        html = '<div class="field"><label>Data</label><input id="f-date" type="date"></div>' +
          '<div class="field-row">' +
          '<div class="field"><label>Hora inicial</label><input id="f-start" type="time"></div>' +
          '<div class="field"><label>Hora final</label><input id="f-end" type="time"></div></div>' +
          '<div class="hint">Se a hora final for menor que a inicial, conta como virada de noite.</div>' +
          '<div class="total-preview" id="f-total"></div>';
      }
      $('f-fields').innerHTML = html;
      if ($('f-date')) $('f-date').value = draft.date || '';
      if ($('f-enddate')) $('f-enddate').value = draft.endDate || draft.date || '';
      if ($('f-time')) $('f-time').value = draft.time || '';
      if ($('f-moment')) $('f-moment').value = draft.moment || 'entrada';
      if ($('f-start')) $('f-start').value = draft.startTime || '';
      if ($('f-end')) $('f-end').value = draft.endTime || '';
      ['f-date', 'f-enddate', 'f-start', 'f-end'].forEach(function (id) {
        if ($(id)) $(id).addEventListener('input', updatePreview);
      });
      updatePreview();
    }

    function updatePreview() {
      readFields();
      if ($('f-days')) {
        if (L.isValidISO(draft.date) && L.isValidISO(draft.endDate) && draft.endDate >= draft.date) {
          var d = L.noteDays(draft);
          $('f-days').textContent = 'Total: ' + d + (d > 1 ? ' dias' : ' dia');
        } else $('f-days').textContent = '';
      }
      if ($('f-total')) {
        if (draft.startTime && draft.endTime) {
          $('f-total').textContent = 'Total: ' +
            L.formatMinutes(L.hoursMinutes(draft.startTime, draft.endTime)) +
            (L.crossesMidnight(draft.startTime, draft.endTime) ? ' (vira a noite)' : '');
        } else $('f-total').textContent = '';
      }
    }

    function readFields() {
      if ($('f-date')) draft.date = $('f-date').value;
      if ($('f-enddate')) draft.endDate = $('f-enddate').value;
      if ($('f-time')) draft.time = $('f-time').value;
      if ($('f-moment')) draft.moment = $('f-moment').value;
      if ($('f-start')) draft.startTime = $('f-start').value;
      if ($('f-end')) draft.endTime = $('f-end').value;
      if ($('f-note')) draft.note = $('f-note').value.trim();
    }
    draft._read = readFields;
  }

  function saveNote(existing, draft) {
    draft._read();
    var s = settings();
    if (!L.isValidISO(draft.date)) { toast('Informe uma data válida'); return; }
    if (L.RANGE_TYPES[draft.type]) {
      if (!L.isValidISO(draft.endDate)) draft.endDate = draft.date;
      if (draft.endDate < draft.date) { toast('Data final antes da inicial'); return; }
    }
    if (draft.type === 'digital' && !draft.time) { toast('Informe o horário esquecido'); return; }
    if ((draft.type === 'hora_extra' || draft.type === 'hora_compensada')) {
      if (!draft.startTime || !draft.endTime) { toast('Informe hora inicial e final'); return; }
      if (draft.startTime === draft.endTime) { toast('Hora inicial e final iguais'); return; }
    }

    var note = {
      id: existing ? existing.id : 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      type: draft.type, date: draft.date,
      endDate: L.RANGE_TYPES[draft.type] ? draft.endDate : draft.date,
      time: draft.type === 'digital' ? draft.time : '',
      moment: draft.type === 'digital' ? draft.moment : '',
      startTime: draft.startTime || '', endTime: draft.endTime || '',
      note: draft.note || '',
      resolved: existing ? !!existing.resolved : false,
      createdAt: existing ? existing.createdAt : Date.now()
    };

    /* avisos sem bloquear */
    var warnings = [];
    var period = L.periodForDate(note.date, s.closingDay);
    if (note.type === 'abonada' && s.abonadaMode === 'anual') {
      var inPeriod = L.notesInPeriod(state.notes, period, s.closingDay)
        .filter(function (n) { return n.type === 'abonada' && n.id !== note.id; })
        .reduce(function (sum, n) { return sum + L.noteDays(n); }, 0);
      if (inPeriod + L.noteDays(note) > s.abonadaMaxPerPeriod) {
        warnings.push('Isso passa do máximo de ' + s.abonadaMaxPerPeriod +
          ' abonada(s) no período de ' + period.label + '.');
      }
      var qa = L.quotaUsage(state.notes, s, 'abonada', period.year, s.closingDay, note.id);
      if (qa.used + L.noteDays(note) > s.abonadaQuota) {
        warnings.push('A cota de abonadas de ' + period.year + ' (' + s.abonadaQuota +
          ') já está esgotada ou será excedida.');
      }
    }
    if (note.type === 'abonada' && s.abonadaMode === 'intervalo') {
      var st = L.abonadaIntervalStatus(state.notes, s, note.date, note.id);
      if (st.nextRight && note.date < st.nextRight) {
        warnings.push('Essa data é anterior ao próximo direito de abonada, que é a partir de ' +
          L.formatDateBR(st.nextRight) +
          (st.reference ? ' (' + st.months + ' meses do último gozo em ' +
            L.formatDateBR(st.reference) + ')' : '') + '.');
      }
    }
    if (note.type === 'justificada') {
      var qj = L.quotaUsage(state.notes, s, 'justificada', period.year, s.closingDay, note.id);
      if (qj.used + L.noteDays(note) > s.justQuota) {
        warnings.push('A cota de faltas justificadas de ' + period.year + ' (' + s.justQuota +
          ') já está esgotada ou será excedida.');
      }
    }

    function commit() {
      if (existing) {
        state.notes = state.notes.map(function (n) { return n.id === note.id ? note : n; });
      } else {
        state.notes.push(note);
      }
      saveState();
      viewPeriodKey = period.key;
      closeModal(); render();
      toast(existing ? 'Anotação atualizada ✔' : 'Anotação registrada ✔');
    }
    if (warnings.length) {
      confirmDialog('Atenção', warnings.join('\n\n') + '\n\nRegistrar mesmo assim?',
        'Registrar mesmo assim').then(function (ok) { if (ok) commit(); });
    } else commit();
  }

  /* ---------------- resumo e documentos ---------------- */
  function openSummary() {
    var s = settings();
    var period = viewPeriod();
    var periodNotes = L.notesInPeriod(state.notes, period, s.closingDay);
    var text = L.summaryText(period, periodNotes, state.notes, s, todayISO());
    openModal('Resumo do período',
      '<pre style="white-space:pre-wrap;font-family:inherit;font-size:14.5px;line-height:1.5;margin:0">' +
      esc(text) + '</pre>' +
      '<div class="form-actions"><button class="btn secondary" id="sum-close">Fechar</button>' +
      '<button class="btn primary" id="sum-copy">Copiar resumo</button></div>',
      function (body) {
        body.querySelector('#sum-close').addEventListener('click', closeModal);
        body.querySelector('#sum-copy').addEventListener('click', function () {
          if (Bridge) Bridge.copyText(text);
          else if (navigator.clipboard) navigator.clipboard.writeText(text);
          toast('Resumo copiado ✔');
        });
      });
  }

  function openDocs() {
    openModal('Documentos — imprimir folhas',
      '<p style="color:#5b6d76;font-size:14px;margin-top:0">Folhas em branco para imprimir e preencher à mão.</p>' +
      DOCS.map(function (d, i) {
        return '<div class="doc"><div class="doc-name">' + esc(d.name) + '</div>' +
          '<div class="doc-sub">PDF em branco</div><div class="doc-actions">' +
          '<button data-doc="open" data-i="' + i + '">Abrir</button>' +
          '<button class="alt" data-doc="share" data-i="' + i + '">Compartilhar</button>' +
          '<button class="alt" data-doc="save" data-i="' + i + '">Salvar cópia</button>' +
          '</div></div>';
      }).join(''),
      function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-doc]'), function (el) {
          el.addEventListener('click', function () {
            var doc = DOCS[+el.dataset.i];
            if (!Bridge) { toast('Disponível no app instalado'); return; }
            if (el.dataset.doc === 'open') Bridge.openPdf(doc.file, doc.name);
            else if (el.dataset.doc === 'share') Bridge.sharePdf(doc.file, doc.name);
            else Bridge.savePdf(doc.file);
          });
        });
      });
  }

  /* ---------------- configurações ---------------- */
  var settingsOpen = false;
  var draftSettings = null;
  var baselineYear = null;
  var firstRun = false;

  function openSettings(isFirstRun) {
    firstRun = !!isFirstRun;
    draftSettings = JSON.parse(JSON.stringify(settings()));
    baselineYear = L.periodForDate(todayISO(), draftSettings.closingDay).year;
    $('settings-page').hidden = false;
    settingsOpen = true;
    $('settings-back').style.visibility = firstRun ? 'hidden' : 'visible';
    renderSettings();
  }
  function closeSettings() {
    $('settings-page').hidden = true;
    settingsOpen = false;
  }

  function readSettingsForm() {
    var d = draftSettings;
    var el;
    el = $('cfg-closing'); if (el) d.closingDay = Math.min(31, Math.max(1, +el.value || 17));
    el = $('cfg-just-enabled'); if (el) d.justEnabled = el.checked;
    el = $('cfg-just-quota'); if (el) d.justQuota = Math.max(0, +el.value || 0);
    el = $('cfg-ab-quota'); if (el) d.abonadaQuota = Math.max(0, +el.value || 0);
    el = $('cfg-ab-max'); if (el) d.abonadaMaxPerPeriod = Math.max(0, +el.value || 0);
    el = $('cfg-interval-months'); if (el) d.intervalMonths = Math.max(1, +el.value || 2);
    el = $('cfg-last-taken'); if (el) d.lastTaken = el.value || '';
    el = $('cfg-count-start'); if (el) d.countStart = el.value || '';
    el = $('cfg-base-abonada');
    if (el) d.baselines.abonada[baselineYear] = Math.max(0, +el.value || 0);
    el = $('cfg-base-justificada');
    if (el) d.baselines.justificada[baselineYear] = Math.max(0, +el.value || 0);
    return d;
  }

  function renderSettings() {
    var d = draftSettings;
    var profileLabel = { efetivo: 'Efetivo', temporario: 'Temporário / processo seletivo',
                         personalizado: 'Personalizado' }[d.profile] || 'Personalizado';
    var html = '';

    if (firstRun) {
      html += '<div class="welcome"><strong>Bem-vindo ao Anotações do Ponto!</strong><br>' +
        'Confira as configurações abaixo — já vêm com o fechamento dia 17, perfil efetivo, ' +
        '6 abonadas e 6 faltas justificadas por ano (2026 já zerado). Ajuste se precisar e ' +
        'toque em <strong>Começar a usar</strong>. Seus dados ficam só neste aparelho, sem internet.</div>';
    }

    html += '<section class="settings-section"><h3>Perfil do servidor</h3>' +
      '<p>O perfil preenche os controles de falta abaixo; você pode ajustar cada campo depois. ' +
      'Perfil atual: <strong>' + esc(profileLabel) + '</strong>.</p>' +
      '<div class="radio-row">' +
      '<button class="radio-option' + (d.profile === 'efetivo' ? ' selected' : '') + '" data-profile="efetivo">' +
      'Efetivo<small>Tem faltas justificadas e abonadas por cota anual</small></button>' +
      '<button class="radio-option' + (d.profile === 'temporario' ? ' selected' : '') + '" data-profile="temporario">' +
      'Temporário / processo seletivo<small>Sem faltas justificadas; abonada a cada N meses do último gozo</small></button>' +
      '</div></section>';

    html += '<section class="settings-section"><h3>Fechamento do ponto</h3>' +
      '<div class="field"><label>Dia do mês em que o ponto fecha (1–31)</label>' +
      '<input id="cfg-closing" type="number" min="1" max="31" inputmode="numeric" value="' + d.closingDay + '">' +
      '<div class="hint">O período vai do dia seguinte ao fechamento anterior até o fechamento do mês. ' +
      'Em meses curtos, fecha no último dia (ex.: fechamento 31 em fevereiro fecha dia 28/29).</div></div></section>';

    html += '<section class="settings-section"><h3>Faltas justificadas</h3>' +
      '<div class="switch-row"><span class="lbl">Tenho direito a faltas justificadas</span>' +
      '<label class="switch"><input type="checkbox" id="cfg-just-enabled"' +
      (d.justEnabled ? ' checked' : '') + '><span class="slider"></span></label></div>' +
      '<p>Só servidores efetivos têm faltas justificadas. Desligado, o card e o tipo somem ' +
      'das novas anotações (as antigas continuam visíveis).</p>' +
      (d.justEnabled
        ? '<div class="field"><label>Cota de faltas justificadas por ano</label>' +
          '<input id="cfg-just-quota" type="number" min="0" inputmode="numeric" value="' + d.justQuota + '"></div>'
        : '') +
      '</section>';

    html += '<section class="settings-section"><h3>Abonadas</h3>' +
      '<div class="radio-row">' +
      '<button class="radio-option' + (d.abonadaMode === 'anual' ? ' selected' : '') + '" data-abmode="anual">' +
      'Cota anual<small>Ex.: 6 por ano, no máximo 1 por período</small></button>' +
      '<button class="radio-option' + (d.abonadaMode === 'intervalo' ? ' selected' : '') + '" data-abmode="intervalo">' +
      'Por intervalo<small>1 a cada N meses contados do último gozo</small></button>' +
      '</div>';
    if (d.abonadaMode === 'anual') {
      html += '<div class="field-row">' +
        '<div class="field"><label>Abonadas por ano</label>' +
        '<input id="cfg-ab-quota" type="number" min="0" inputmode="numeric" value="' + d.abonadaQuota + '"></div>' +
        '<div class="field"><label>Máximo por período</label>' +
        '<input id="cfg-ab-max" type="number" min="0" inputmode="numeric" value="' + d.abonadaMaxPerPeriod + '"></div>' +
        '</div><p>O ano da cota é o ano do mês de fechamento do período ' +
        '(o período de janeiro/2027 já usa a cota de 2027). Passar do limite só gera aviso, não bloqueia.</p>';
    } else {
      html += '<div class="field"><label>Uma abonada a cada quantos meses?</label>' +
        '<input id="cfg-interval-months" type="number" min="1" inputmode="numeric" value="' + d.intervalMonths + '"></div>' +
        '<div class="field"><label>Data do último gozo de abonada (opcional)</label>' +
        '<input id="cfg-last-taken" type="date" value="' + esc(d.lastTaken || '') + '">' +
        '<div class="hint">A contagem dos meses começa no dia em que você gozou a última abonada. ' +
        'Se você registrar abonadas no app, vale a data mais recente entre este campo e as anotações.</div></div>' +
        '<div class="field"><label>Início da contagem / admissão (opcional)</label>' +
        '<input id="cfg-count-start" type="date" value="' + esc(d.countStart || '') + '">' +
        '<div class="hint">Usado só se ainda não houve gozo: o primeiro direito vem N meses depois desta data. ' +
        'Sem nenhuma das duas datas, o app considera o direito disponível agora.</div></div>' +
        '<p><strong>Como funciona:</strong> temporários e processo seletivo têm direito a 1 abonada ' +
        'a cada ' + d.intervalMonths + ' meses, contados <strong>a partir da data do último gozo</strong>. ' +
        'O direito não acumula: se demorar para gozar, o relógio só reinicia no dia do gozo. ' +
        'Registrar antes do direito gera aviso e pede confirmação, sem bloquear.</p>';
    }
    html += '</section>';

    html += '<section class="settings-section"><h3>Já usadas fora do app (saldo inicial)</h3>' +
      '<p>Quantidade já usada antes de começar a anotar aqui, para o saldo do ano ficar certo.</p>' +
      '<div class="field"><label>Ano do ajuste</label>' +
      '<input id="cfg-base-year" type="number" inputmode="numeric" value="' + baselineYear + '"></div>' +
      '<div class="field-row">' +
      '<div class="field"><label>Abonadas já usadas em <span class="base-year-lbl">' + baselineYear + '</span></label>' +
      '<input id="cfg-base-abonada" type="number" min="0" inputmode="numeric" value="' +
      (d.baselines.abonada[baselineYear] || 0) + '"></div>' +
      '<div class="field"><label>Justificadas já usadas em <span class="base-year-lbl">' + baselineYear + '</span></label>' +
      '<input id="cfg-base-justificada" type="number" min="0" inputmode="numeric" value="' +
      (d.baselines.justificada[baselineYear] || 0) + '"></div>' +
      '</div></section>';

    html += '<section class="settings-section"><h3>Backup</h3>' +
      '<p>Os dados ficam <strong>só neste aparelho</strong> — o app não usa internet. ' +
      'Exporte um backup de vez em quando e guarde onde quiser; ao trocar de celular, ' +
      'instale o app e importe o arquivo.</p>' +
      '<div class="settings-actions">' +
      '<button class="btn secondary" id="cfg-export">Exportar backup</button>' +
      '<button class="btn secondary" id="cfg-import">Importar backup</button>' +
      '</div></section>';

    html += '<div class="settings-actions">' +
      (firstRun ? '' : '<button class="btn secondary" id="cfg-cancel">Cancelar</button>') +
      '<button class="btn primary" id="cfg-save">' +
      (firstRun ? 'Começar a usar' : 'Salvar configurações') + '</button></div>';

    $('settings-body').innerHTML = html;

    Array.prototype.forEach.call(document.querySelectorAll('[data-profile]'), function (el) {
      el.addEventListener('click', function () {
        readSettingsForm();
        draftSettings = L.applyPreset(draftSettings, el.dataset.profile);
        renderSettings();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-abmode]'), function (el) {
      el.addEventListener('click', function () {
        readSettingsForm();
        draftSettings.abonadaMode = el.dataset.abmode;
        draftSettings.profile = 'personalizado';
        renderSettings();
      });
    });
    var justToggle = $('cfg-just-enabled');
    if (justToggle) justToggle.addEventListener('change', function () {
      readSettingsForm();
      draftSettings.profile = 'personalizado';
      renderSettings();
    });
    ['cfg-just-quota', 'cfg-ab-quota', 'cfg-ab-max', 'cfg-interval-months',
     'cfg-last-taken', 'cfg-count-start'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', function () {
        if (draftSettings.profile !== 'personalizado') {
          draftSettings.profile = 'personalizado';
          readSettingsForm();
          renderSettings();
        }
      });
    });
    var yearInput = $('cfg-base-year');
    yearInput.addEventListener('change', function () {
      readSettingsForm();
      var y = +yearInput.value;
      if (y >= 2000 && y <= 2100) baselineYear = y;
      renderSettings();
    });

    $('cfg-export').addEventListener('click', exportBackup);
    $('cfg-import').addEventListener('click', function () {
      if (Bridge) Bridge.importBackup();
      else toast('Importação disponível no app instalado');
    });
    if ($('cfg-cancel')) $('cfg-cancel').addEventListener('click', closeSettings);
    $('cfg-save').addEventListener('click', function () {
      readSettingsForm();
      state.settings = draftSettings;
      state.onboarded = true;
      saveState();
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings();
      render();
      toast(firstRun ? 'Pronto! Bom uso ✔' : 'Configurações salvas ✔');
      firstRun = false;
    });
  }

  function exportBackup() {
    var payload = JSON.stringify({
      app: 'anotacoes-do-ponto', version: 1,
      exportedAt: new Date().toISOString(),
      onboarded: true, settings: state.settings, notes: state.notes
    }, null, 2);
    var name = 'anotacoes-do-ponto-backup-' + todayISO() + '.json';
    if (Bridge) Bridge.exportBackup(payload, name);
    else {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
      a.download = name;
      a.click();
    }
  }

  /* callbacks da ponte nativa */
  window.__onImport = function (text) {
    var parsed;
    try { parsed = sanitizeState(JSON.parse(text)); } catch (e) { parsed = null; }
    if (!parsed) { toast('Arquivo de backup inválido'); return; }
    confirmDialog('Importar backup?',
      'Isso substitui TODAS as anotações e configurações atuais pelas do arquivo (' +
      parsed.notes.length + ' anotação(ões)).\n\nContinuar?',
      'Substituir tudo').then(function (ok) {
      if (!ok) return;
      state = parsed;
      state.onboarded = true;
      saveState();
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings(); render();
      toast('Backup importado ✔');
    });
  };
  window.__onImportError = function (msg) { toast(msg || 'Não consegui ler o arquivo'); };
  window.__onExportDone = function (ok) {
    toast(ok ? 'Backup exportado ✔' : 'Exportação cancelada');
  };
  window.__onPdfSaved = function (ok) {
    toast(ok ? 'Cópia salva ✔' : 'Salvar cancelado');
  };

  /* botão Voltar do Android: fecha confirmação > modal > configurações */
  window.__handleBack = function () {
    if (confirmOverlayOpen()) {
      var noBtn = document.querySelector('[data-confirm-overlay="1"] [data-act="no"]');
      if (noBtn) noBtn.click();
      return true;
    }
    if (modalOpen) { closeModal(); return true; }
    if (settingsOpen && !firstRun) { closeSettings(); return true; }
    return false;
  };

  /* ---------------- navegação ---------------- */
  $('btn-prev').addEventListener('click', function () {
    viewPeriodKey = L.shiftPeriodKey(viewPeriodKey, -1); render();
  });
  $('btn-next').addEventListener('click', function () {
    viewPeriodKey = L.shiftPeriodKey(viewPeriodKey, 1); render();
  });
  $('btn-current').addEventListener('click', function () {
    viewPeriodKey = L.periodForDate(todayISO(), settings().closingDay).key; render();
  });
  $('btn-settings').addEventListener('click', function () { openSettings(false); });
  $('settings-back').addEventListener('click', closeSettings);
  $('fab').addEventListener('click', function () { openNoteForm(null); });

  render();
  if (!state.onboarded) openSettings(true);
})();
