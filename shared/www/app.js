/* Anotações do Ponto — interface compartilhada Android/iOS.
   Dados só no aparelho: a ponte nativa (window.PontoNative no iOS e no
   Android novo; window.AndroidBridge nas versões antigas) grava um JSON
   interno. Sem rede: a CSP da página bloqueia qualquer conexão. */
(function () {
  'use strict';
  var L = window.PontoLogic;
  var Bridge = window.PontoNative || window.AndroidBridge || null;

  var DOCS = [
    { file: 'Autorizacao_Hora_Extra_nova_2026.pdf', name: 'Autorização de hora extra (nova 2026)' },
    { file: 'Requerimento_Compensacao_de_Horas.pdf', name: 'Requerimento de compensação de horas' },
    { file: 'Requerimento_Falta_Justificada.pdf', name: 'Requerimento de falta justificada' }
  ];

  function nativeCall(name) {
    if (!Bridge || typeof Bridge[name] !== 'function') return undefined;
    try {
      return Bridge[name].apply(Bridge, Array.prototype.slice.call(arguments, 1));
    } catch (e) { return undefined; }
  }
  /* Trava anti-rajada: no máximo um toque tátil a cada 200 ms, mesmo se
     algum handler disparar duplicado (bug das "vibradas malucas" na troca
     de tema, v2.0.0). */
  var lastHapticAt = 0;
  function haptic(kind) {
    var now = Date.now();
    if (now - lastHapticAt < 200) return;
    lastHapticAt = now;
    nativeCall('haptic', kind || 'light');
  }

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
  function typeColorVar(type) { return 'var(--type-' + type + ')'; }

  /* ---------------- estado ---------------- */
  function freshState() {
    return { version: 2, onboarded: false, settings: L.defaultSettings(), notes: [] };
  }
  function tryParseState(txt) {
    if (!txt) return null;
    try { return L.sanitizeState(JSON.parse(txt)); } catch (e) { return null; }
  }
  var recoveredFromBackup = false;
  function loadState() {
    var main = null, backup = null;
    if (Bridge) {
      main = nativeCall('loadData');
      if (main === undefined) main = window.__PONTO_INITIAL_DATA__;
    } else {
      try { main = localStorage.getItem('anotacoes-ponto'); } catch (e) { main = null; }
    }
    var parsed = tryParseState(main);
    if (parsed) return parsed;
    /* JSON principal corrompido/ilegível: tenta a cópia .bak antes de
       começar do zero (e nunca sobrescreve nada só por abrir o app). */
    if (Bridge) {
      backup = nativeCall('loadBackupData');
      if (backup === undefined) backup = window.__PONTO_BACKUP_DATA__;
    }
    parsed = tryParseState(backup);
    if (parsed) { recoveredFromBackup = true; return parsed; }
    return freshState();
  }
  var state = loadState();
  function saveState() {
    var txt = JSON.stringify(state);
    if (Bridge) nativeCall('saveData', txt);
    else { try { localStorage.setItem('anotacoes-ponto', txt); } catch (e) {} }
  }

  var viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
  var filterType = 'todos';
  var filterStatus = 'todas';
  var searchQuery = '';

  function settings() { return state.settings; }
  function viewPeriod() { return L.periodByKey(viewPeriodKey, settings().closingDay); }

  /* ---------------- tema ---------------- */
  var darkQuery = window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme(choice) {
    var resolved = L.resolveTheme(choice, darkQuery ? darkQuery.matches : false);
    document.documentElement.dataset.theme = resolved.id;
    document.documentElement.dataset.themeChoice = choice;
    nativeCall('setStatusBar', resolved.statusBar, resolved.darkIcons);
    return resolved;
  }
  if (darkQuery && darkQuery.addEventListener) {
    darkQuery.addEventListener('change', function () {
      if (settings().theme === 'sistema' && !settingsOpen) applyTheme('sistema');
      else if (settingsOpen && draftSettings && draftSettings.theme === 'sistema') {
        applyTheme('sistema');
      }
    });
  }
  applyTheme(settings().theme);

  /* ---------------- toast / desfazer ---------------- */
  var toastTimer = null;
  function toast(msg, actionLabel, actionFn) {
    var t = $('toast');
    t.innerHTML = '';
    var span = document.createElement('span');
    span.textContent = msg;
    t.appendChild(span);
    if (actionLabel && actionFn) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionLabel;
      btn.addEventListener('click', function () {
        hideToast();
        actionFn();
      });
      t.appendChild(btn);
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, actionLabel ? 6000 : 2800);
  }
  function hideToast() { $('toast').hidden = true; clearTimeout(toastTimer); }

  /* ---------------- modal ---------------- */
  var modalOpen = false;
  var lastFocused = null;
  function openModal(title, html, onMount) {
    lastFocused = document.activeElement;
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-backdrop').hidden = false;
    modalOpen = true;
    if (onMount) onMount($('modal-body'));
    var first = $('modal-body').querySelector('input, select, button:not([disabled])');
    if (first) first.focus({ preventScroll: true });
    else $('modal-close').focus({ preventScroll: true });
  }
  function closeModal() {
    $('modal-backdrop').hidden = true;
    $('modal-body').innerHTML = '';
    modalOpen = false;
    if (lastFocused && lastFocused.focus) lastFocused.focus({ preventScroll: true });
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
        '<div class="modal" role="alertdialog" aria-modal="true" aria-label="' + esc(title) + '">' +
        '<div class="modal-head"><h2>' + esc(title) + '</h2></div>' +
        '<div class="modal-body"><p style="white-space:pre-line;line-height:1.55;margin-top:0">' +
        esc(message) + '</p>' +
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
      wrap.querySelector('[data-act="yes"]').focus({ preventScroll: true });
    });
  }
  function confirmOverlayOpen() {
    return !!document.querySelector('[data-confirm-overlay="1"]');
  }

  /* ---------------- tela principal ---------------- */
  function cardHTML(opts) {
    return '<button type="button" class="card' + (opts.span2 ? ' span2' : '') +
      '" data-card="' + opts.id + '" aria-label="' + esc(opts.aria || opts.title) +
      '" style="--card-color:' + opts.color + '">' +
      '<span class="card-title">' + esc(opts.title) + '</span>' +
      '<span class="card-big' + (opts.smallBig ? ' small' : '') + '">' + opts.big + '</span>' +
      '<span class="card-sub">' + opts.sub + '</span></button>';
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
          ' de períodos anteriores. <button type="button" id="goto-older">Ver a mais antiga (' +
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
    function filterAria(t) {
      return 'Filtrar lista por ' + L.TYPES[t].label.toLowerCase();
    }
    var cards = [];
    cards.push(cardHTML({
      id: 'digital', color: typeColorVar('digital'), title: 'Esqueci a digital',
      aria: filterAria('digital'), big: ofType('digital').length,
      sub: ofType('digital').filter(function (n) { return !n.resolved; }).length + ' pendente(s)'
    }));
    cards.push(cardHTML({
      id: 'atestado', color: typeColorVar('atestado'), title: 'Atestado',
      aria: filterAria('atestado'), big: daysOf('atestado'),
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
        sub = (st.reference ? 'Último gozo em ' + L.formatDateBR(st.reference) : 'Contagem desde o início configurado') +
              ' · 1 a cada ' + st.months + ' meses do gozo';
      }
      cards.push(cardHTML({
        id: 'abonada', color: typeColorVar('abonada'), title: 'Abonada',
        aria: filterAria('abonada'),
        big: '<span class="' + (st.available ? 'ok' : 'warn') + '">' + esc(big) + '</span>',
        smallBig: true, sub: esc(sub), span2: true
      }));
    } else {
      var qa = L.quotaUsage(state.notes, s, 'abonada', period.year, s.closingDay);
      var restamA = Math.max(0, s.abonadaQuota - qa.used);
      cards.push(cardHTML({
        id: 'abonada', color: typeColorVar('abonada'), title: 'Abonada',
        aria: filterAria('abonada'), big: daysOf('abonada'),
        sub: 'dia(s) no período · <strong>restam ' + restamA + ' de ' + s.abonadaQuota +
             '</strong> em ' + period.year + ' (usadas ' + qa.used + ')',
        span2: abonadaSpan2
      }));
    }

    if (s.justEnabled) {
      var qj = L.quotaUsage(state.notes, s, 'justificada', period.year, s.closingDay);
      var restamJ = Math.max(0, s.justQuota - qj.used);
      cards.push(cardHTML({
        id: 'justificada', color: typeColorVar('justificada'), title: 'Falta justificada',
        aria: filterAria('justificada'), big: daysOf('justificada'),
        sub: 'dia(s) no período · <strong>restam ' + restamJ + ' de ' + s.justQuota +
             '</strong> em ' + period.year + ' (usadas ' + qj.used + ')'
      }));
    }

    cards.push(cardHTML({
      id: 'hora_extra', color: typeColorVar('hora_extra'), title: 'Hora extra',
      aria: filterAria('hora_extra'),
      big: L.formatMinutes(hoursOf('hora_extra')), smallBig: hoursOf('hora_extra') > 0,
      sub: ofType('hora_extra').length + ' registro(s) no período'
    }));
    cards.push(cardHTML({
      id: 'hora_compensada', color: typeColorVar('hora_compensada'), title: 'Hora compensada',
      aria: filterAria('hora_compensada'),
      big: L.formatMinutes(hoursOf('hora_compensada')), smallBig: hoursOf('hora_compensada') > 0,
      sub: ofType('hora_compensada').length + ' registro(s) no período'
    }));
    cards.push(cardHTML({
      id: 'resumo', color: typeColorVar('resumo'), title: 'Resumo do período',
      aria: 'Ver, copiar ou compartilhar o resumo do período',
      big: pending.length,
      sub: 'pendência(s) · toque para ver, copiar ou compartilhar'
    }));
    cards.push(cardHTML({
      id: 'documentos', color: typeColorVar('documentos'), title: 'Documentos',
      aria: 'Abrir as folhas para imprimir',
      big: DOCS.length, sub: 'folhas para imprimir'
    }));
    $('cards').innerHTML = cards.join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-card]'), function (el) {
      el.addEventListener('click', function () {
        var id = el.dataset.card;
        if (id === 'documentos') openDocs();
        else if (id === 'resumo') openSummary();
        else {
          filterType = filterType === id ? 'todos' : id;
          render();
          $('notes-list').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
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
      return '<button type="button" class="chip" data-ftype="' + c.id +
        '" aria-pressed="' + (filterType === c.id) + '">' + esc(c.label) + '</button>';
    }).join('');
    $('filter-status').innerHTML = [
      { id: 'todas', label: 'Todas' },
      { id: 'pendentes', label: 'Pendentes' },
      { id: 'resolvidas', label: 'Resolvidas' }
    ].map(function (c) {
      return '<button type="button" class="chip" data-fstatus="' + c.id +
        '" aria-pressed="' + (filterStatus === c.id) + '">' + c.label + '</button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-ftype]'), function (el) {
      el.addEventListener('click', function () { filterType = el.dataset.ftype; render(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-fstatus]'), function (el) {
      el.addEventListener('click', function () { filterStatus = el.dataset.fstatus; render(); });
    });

    /* lista (filtros + busca) */
    var visible = periodNotes.filter(function (n) {
      if (filterType !== 'todos' && n.type !== filterType) return false;
      if (filterStatus === 'pendentes' && n.resolved) return false;
      if (filterStatus === 'resolvidas' && !n.resolved) return false;
      return true;
    });
    visible = L.sortNotes(L.searchNotes(visible, searchQuery));
    if (!visible.length) {
      var filtered = periodNotes.length > 0;
      $('notes-list').innerHTML = '<div class="empty">' +
        (filtered
          ? 'Nenhuma anotação encontrada com ' +
            (searchQuery ? 'a busca “' + esc(searchQuery) + '” e ' : '') +
            'esses filtros neste período.<br>' +
            '<button type="button" class="btn secondary" id="empty-clear">Limpar busca e filtros</button>'
          : 'Nenhuma anotação neste período ainda.<br>' +
            '<button type="button" class="btn primary" id="empty-new">+ Nova anotação</button>') +
        '</div>';
      if ($('empty-clear')) $('empty-clear').addEventListener('click', function () {
        filterType = 'todos'; filterStatus = 'todas'; searchQuery = '';
        $('search-input').value = ''; $('search-clear').hidden = true;
        render();
      });
      if ($('empty-new')) $('empty-new').addEventListener('click', function () {
        openNoteForm(null);
      });
    } else {
      $('notes-list').innerHTML = visible.map(function (n) {
        var t = L.TYPES[n.type];
        var label = t.label + ' de ' + L.formatDateBR(n.date);
        return '<article class="note ' + (n.resolved ? 'resolved' : 'pending') +
          '" style="--note-color:' + typeColorVar(n.type) + '">' +
          '<div class="note-head"><span class="note-type">' + esc(t.label) + '</span>' +
          '<span class="pill ' + (n.resolved ? 'resolved' : 'pending') + '">' +
          (n.resolved ? 'Resolvida' : 'Pendente') + '</span></div>' +
          '<div class="note-detail">' + esc(noteDetail(n)) + '</div>' +
          (n.note ? '<div class="note-obs">' + esc(n.note) + '</div>' : '') +
          '<div class="note-actions">' +
          '<button type="button" class="' + (n.resolved ? 'reopen' : 'resolve') +
          '" data-act="toggle" data-id="' + esc(n.id) + '" aria-label="' +
          (n.resolved ? 'Reabrir ' : 'Marcar como resolvida ') + esc(label) + '">' +
          (n.resolved ? 'Reabrir' : 'Marcar resolvida') + '</button>' +
          '<button type="button" data-act="edit" data-id="' + esc(n.id) +
          '" aria-label="Editar ' + esc(label) + '">Editar</button>' +
          '<button type="button" data-act="duplicate" data-id="' + esc(n.id) +
          '" aria-label="Duplicar ' + esc(label) + '">Duplicar</button>' +
          '<button type="button" class="delete" data-act="delete" data-id="' + esc(n.id) +
          '" aria-label="Excluir ' + esc(label) + '">Excluir</button>' +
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
      haptic(note.resolved ? 'success' : 'light');
      toast(note.resolved ? 'Marcada como resolvida ✔' : 'Reaberta como pendente');
    } else if (act === 'edit') {
      openNoteForm(note);
    } else if (act === 'duplicate') {
      var copy = L.duplicateNote(note,
        'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), Date.now());
      state.notes.push(copy);
      saveState(); render(); haptic('light');
      toast('Anotação duplicada como pendente ✔');
    } else if (act === 'delete') {
      var removed = note;
      state.notes = state.notes.filter(function (n) { return n.id !== id; });
      saveState(); render(); haptic('warning');
      toast('Anotação excluída', 'Desfazer', function () {
        state.notes.push(removed);
        saveState(); render();
        toast('Exclusão desfeita ✔');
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
      '<div class="type-grid" id="f-types" role="group" aria-label="Tipo da anotação"></div>' +
      '<div id="f-fields"></div>' +
      '<div class="field"><label for="f-note">Observação (opcional)</label>' +
      '<input id="f-note" type="text" maxlength="500" placeholder="Ex.: entreguei a folha no RH"></div>' +
      '<div class="form-actions"><button type="button" class="btn secondary" id="f-cancel">Cancelar</button>' +
      '<button type="button" class="btn primary" id="f-save">Salvar</button></div>',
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
          '" data-type="' + t + '" aria-pressed="' + (draft.type === t) +
          '" style="--note-color:' + typeColorVar(t) + '">' +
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

    function fieldHTML(id, label, type, extra) {
      return '<div class="field"><label for="' + id + '">' + label + '</label>' +
        '<input id="' + id + '" type="' + type + '"' + (extra || '') +
        ' aria-describedby="err-' + id + '">' +
        '<div class="field-error" id="err-' + id + '" hidden></div></div>';
    }
    function dateShortcutsHTML() {
      return '<div class="date-shortcuts" role="group" aria-label="Atalhos de data">' +
        '<button type="button" data-shortcut="0">Hoje</button>' +
        '<button type="button" data-shortcut="-1">Ontem</button>' +
        '<button type="button" data-shortcut="1">Amanhã</button></div>';
    }

    function renderFields() {
      var html = '';
      if (draft.type === 'digital') {
        html = '<div class="field-row">' +
          fieldHTML('f-date', 'Data', 'date') +
          fieldHTML('f-time', 'Horário esquecido', 'time') + '</div>' +
          dateShortcutsHTML() +
          '<div class="field"><label for="f-moment">Momento</label>' +
          '<select id="f-moment" aria-describedby="err-f-moment">' +
          Object.keys(L.MOMENTS).map(function (k) {
            return '<option value="' + k + '">' + L.MOMENTS[k] + '</option>';
          }).join('') + '</select><div class="field-error" id="err-f-moment" hidden></div></div>';
      } else if (L.RANGE_TYPES[draft.type]) {
        html = '<div class="field-row">' +
          fieldHTML('f-date', 'Data inicial', 'date') +
          fieldHTML('f-enddate', 'Data final', 'date') + '</div>' +
          dateShortcutsHTML() +
          '<div class="hint">Para um dia só, deixe as duas datas iguais. ' +
          'Vários dias contam todos no período da data inicial.</div>' +
          '<div class="total-preview" id="f-days" aria-live="polite"></div>';
      } else {
        html = fieldHTML('f-date', 'Data', 'date') + dateShortcutsHTML() +
          '<div class="field-row">' +
          fieldHTML('f-start', 'Hora inicial', 'time') +
          fieldHTML('f-end', 'Hora final', 'time') + '</div>' +
          '<div class="hint">Se a hora final for menor que a inicial, conta como virada de noite.</div>' +
          '<div class="total-preview" id="f-total" aria-live="polite"></div>';
      }
      $('f-fields').innerHTML = html;
      if ($('f-date')) $('f-date').value = draft.date || '';
      if ($('f-enddate')) $('f-enddate').value = draft.endDate || draft.date || '';
      if ($('f-time')) $('f-time').value = draft.time || '';
      if ($('f-moment')) $('f-moment').value = draft.moment || 'entrada';
      if ($('f-start')) $('f-start').value = draft.startTime || '';
      if ($('f-end')) $('f-end').value = draft.endTime || '';
      ['f-date', 'f-enddate', 'f-start', 'f-end', 'f-time'].forEach(function (id) {
        if ($(id)) $(id).addEventListener('input', function () { clearError(id); updatePreview(); });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-shortcut]'), function (el) {
        el.addEventListener('click', function () {
          var target = L.addDays(todayISO(), +el.dataset.shortcut);
          var oldStart = $('f-date') ? $('f-date').value : '';
          if ($('f-date')) $('f-date').value = target;
          /* num intervalo de um dia só, a data final acompanha o atalho */
          if ($('f-enddate') && $('f-enddate').value === oldStart) {
            $('f-enddate').value = target;
          }
          clearError('f-date'); clearError('f-enddate');
          updatePreview();
        });
      });
      updatePreview();
    }

    function clearError(id) {
      var input = $(id), err = $('err-' + id);
      if (input) input.removeAttribute('aria-invalid');
      if (err) { err.hidden = true; err.textContent = ''; }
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
        if (draft.startTime && draft.endTime && draft.startTime !== draft.endTime) {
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
    draft._showErrors = function (errors) {
      var map = { date: 'f-date', endDate: 'f-enddate', time: 'f-time',
                  moment: 'f-moment', startTime: 'f-start', endTime: 'f-end' };
      var first = null;
      Object.keys(errors).forEach(function (key) {
        var id = map[key];
        if (!id || !$(id)) return;
        $(id).setAttribute('aria-invalid', 'true');
        var err = $('err-' + id);
        if (err) { err.textContent = errors[key]; err.hidden = false; }
        if (!first) first = $(id);
      });
      if (first) first.focus({ preventScroll: false });
    };
  }

  function saveNote(existing, draft) {
    draft._read();
    var s = settings();
    var errors = L.validateNote(draft);
    if (Object.keys(errors).length) {
      draft._showErrors(errors);
      haptic('warning');
      return;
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
    var period = L.periodForDate(note.date, s.closingDay);
    var warnings = L.noteWarnings(state.notes, s, note);

    function commit() {
      if (existing) {
        state.notes = state.notes.map(function (n) { return n.id === note.id ? note : n; });
      } else {
        state.notes.push(note);
      }
      saveState();
      viewPeriodKey = period.key;
      closeModal(); render(); haptic('success');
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
      '<pre class="summary-text">' + esc(text) + '</pre>' +
      '<div class="form-actions">' +
      '<button type="button" class="btn secondary" id="sum-copy">Copiar</button>' +
      '<button type="button" class="btn primary" id="sum-share">Compartilhar</button>' +
      '</div>',
      function (body) {
        body.querySelector('#sum-copy').addEventListener('click', function () {
          if (Bridge) nativeCall('copyText', text);
          else if (navigator.clipboard) navigator.clipboard.writeText(text);
          toast('Resumo copiado ✔');
        });
        body.querySelector('#sum-share').addEventListener('click', function () {
          if (Bridge && typeof Bridge.shareText === 'function') {
            nativeCall('shareText', text, 'Resumo do ponto — ' + period.label);
          } else if (navigator.share) {
            navigator.share({ title: 'Resumo do ponto', text: text }).catch(function () {});
          } else {
            if (navigator.clipboard) navigator.clipboard.writeText(text);
            toast('Compartilhamento indisponível aqui — resumo copiado ✔');
          }
        });
      });
  }

  function openDocs() {
    openModal('Documentos — imprimir folhas',
      '<p style="color:var(--muted);font-size:14px;margin-top:0">Folhas em branco para imprimir e preencher à mão.</p>' +
      DOCS.map(function (d, i) {
        return '<div class="doc"><div class="doc-name">' + esc(d.name) + '</div>' +
          '<div class="doc-sub">PDF em branco</div><div class="doc-actions">' +
          '<button type="button" data-doc="open" data-i="' + i + '">Abrir</button>' +
          '<button type="button" class="alt" data-doc="print" data-i="' + i + '">Imprimir</button>' +
          '<button type="button" class="alt" data-doc="share" data-i="' + i + '">Compartilhar</button>' +
          '<button type="button" class="alt" data-doc="save" data-i="' + i + '">Salvar cópia</button>' +
          '</div></div>';
      }).join(''),
      function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-doc]'), function (el) {
          el.addEventListener('click', function () {
            var doc = DOCS[+el.dataset.i];
            if (!Bridge) { toast('Disponível no app instalado'); return; }
            var act = el.dataset.doc;
            if (act === 'open') nativeCall('openPdf', doc.file, doc.name);
            else if (act === 'print') {
              if (typeof Bridge.printPdf === 'function') nativeCall('printPdf', doc.file, doc.name);
              else nativeCall('openPdf', doc.file, doc.name);
            }
            else if (act === 'share') nativeCall('sharePdf', doc.file, doc.name);
            else nativeCall('savePdf', doc.file);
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
    $('settings-body').scrollTop = 0;
  }
  function closeSettings(revertTheme) {
    $('settings-page').hidden = true;
    settingsOpen = false;
    if (revertTheme) applyTheme(settings().theme);
  }

  function readSettingsForm() {
    var d = draftSettings;
    var el;
    el = $('cfg-closing'); if (el) d.closingDay = Math.min(31, Math.max(1, Math.round(+el.value) || 17));
    el = $('cfg-just-enabled'); if (el) d.justEnabled = el.checked;
    el = $('cfg-just-quota'); if (el) d.justQuota = Math.max(0, Math.round(+el.value) || 0);
    el = $('cfg-ab-quota'); if (el) d.abonadaQuota = Math.max(0, Math.round(+el.value) || 0);
    el = $('cfg-ab-max'); if (el) d.abonadaMaxPerPeriod = Math.max(0, Math.round(+el.value) || 0);
    el = $('cfg-interval-months'); if (el) d.intervalMonths = Math.max(1, Math.round(+el.value) || 2);
    el = $('cfg-last-taken'); if (el) d.lastTaken = el.value || '';
    el = $('cfg-count-start'); if (el) d.countStart = el.value || '';
    el = $('cfg-base-abonada');
    if (el) d.baselines.abonada[baselineYear] = Math.max(0, Math.round(+el.value) || 0);
    el = $('cfg-base-justificada');
    if (el) d.baselines.justificada[baselineYear] = Math.max(0, Math.round(+el.value) || 0);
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
        '6 abonadas e 6 faltas justificadas por ano (2026 já zerado). Ajuste se precisar, ' +
        'escolha um tema e toque em <strong>Começar a usar</strong>. ' +
        'Seus dados ficam só neste aparelho, sem internet.</div>';
    }

    /* temas */
    html += '<section class="settings-section"><h3>Tema</h3>' +
      '<p>Toque para ver na hora — vale para o app inteiro, incluindo os ' +
      'temas <strong>Liquid Glass</strong> de vidro translúcido inspirados no design atual da Apple.</p>' +
      '<div class="theme-grid" role="group" aria-label="Escolher tema">' +
      L.THEMES.map(function (t) {
        return '<button type="button" class="theme-option' + (d.theme === t.id ? ' selected' : '') +
          '" data-theme="' + t.id + '" aria-pressed="' + (d.theme === t.id) + '">' +
          '<span class="theme-swatches" aria-hidden="true">' +
          t.swatches.map(function (c) {
            return '<span style="background:' + c + '"></span>';
          }).join('') + '</span>' +
          '<span class="theme-name">' + esc(t.label) + '</span>' +
          '<span class="theme-desc">' + esc(t.description) + '</span></button>';
      }).join('') + '</div></section>';

    html += '<section class="settings-section"><h3>Perfil do servidor</h3>' +
      '<p>O perfil preenche os controles de falta abaixo; você pode ajustar cada campo depois. ' +
      'Perfil atual: <strong>' + esc(profileLabel) + '</strong>.</p>' +
      '<div class="radio-row">' +
      '<button type="button" class="radio-option' + (d.profile === 'efetivo' ? ' selected' : '') + '" data-profile="efetivo" aria-pressed="' + (d.profile === 'efetivo') + '">' +
      'Efetivo<small>Tem faltas justificadas e abonadas por cota anual</small></button>' +
      '<button type="button" class="radio-option' + (d.profile === 'temporario' ? ' selected' : '') + '" data-profile="temporario" aria-pressed="' + (d.profile === 'temporario') + '">' +
      'Temporário / processo seletivo<small>Sem faltas justificadas; abonada a cada N meses do último gozo</small></button>' +
      '</div></section>';

    html += '<section class="settings-section"><h3>Fechamento do ponto</h3>' +
      '<div class="field"><label for="cfg-closing">Dia do mês em que o ponto fecha (1–31)</label>' +
      '<input id="cfg-closing" type="number" min="1" max="31" inputmode="numeric" value="' + d.closingDay + '">' +
      '<div class="hint">O período vai do dia seguinte ao fechamento anterior até o fechamento do mês. ' +
      'Em meses curtos, fecha no último dia (ex.: fechamento 31 em fevereiro fecha dia 28/29).</div></div></section>';

    html += '<section class="settings-section"><h3>Faltas justificadas</h3>' +
      '<div class="switch-row"><span class="lbl" id="cfg-just-lbl">Tenho direito a faltas justificadas</span>' +
      '<label class="switch"><input type="checkbox" id="cfg-just-enabled" aria-labelledby="cfg-just-lbl"' +
      (d.justEnabled ? ' checked' : '') + '><span class="slider"></span></label></div>' +
      '<p>Só servidores efetivos têm faltas justificadas. Desligado, o card e o tipo somem ' +
      'das novas anotações (as antigas continuam visíveis).</p>' +
      (d.justEnabled
        ? '<div class="field"><label for="cfg-just-quota">Cota de faltas justificadas por ano</label>' +
          '<input id="cfg-just-quota" type="number" min="0" inputmode="numeric" value="' + d.justQuota + '"></div>'
        : '') +
      '</section>';

    html += '<section class="settings-section"><h3>Abonadas</h3>' +
      '<div class="radio-row">' +
      '<button type="button" class="radio-option' + (d.abonadaMode === 'anual' ? ' selected' : '') + '" data-abmode="anual" aria-pressed="' + (d.abonadaMode === 'anual') + '">' +
      'Cota anual<small>Ex.: 6 por ano, no máximo 1 por período</small></button>' +
      '<button type="button" class="radio-option' + (d.abonadaMode === 'intervalo' ? ' selected' : '') + '" data-abmode="intervalo" aria-pressed="' + (d.abonadaMode === 'intervalo') + '">' +
      'Por intervalo<small>1 a cada N meses contados do último gozo</small></button>' +
      '</div>';
    if (d.abonadaMode === 'anual') {
      html += '<div class="field-row">' +
        '<div class="field"><label for="cfg-ab-quota">Abonadas por ano</label>' +
        '<input id="cfg-ab-quota" type="number" min="0" inputmode="numeric" value="' + d.abonadaQuota + '"></div>' +
        '<div class="field"><label for="cfg-ab-max">Máximo por período</label>' +
        '<input id="cfg-ab-max" type="number" min="0" inputmode="numeric" value="' + d.abonadaMaxPerPeriod + '"></div>' +
        '</div><p>O ano da cota é o ano do mês de fechamento do período ' +
        '(o período de janeiro/2027 já usa a cota de 2027). Passar do limite só gera aviso, não bloqueia.</p>';
    } else {
      html += '<div class="field"><label for="cfg-interval-months">Uma abonada a cada quantos meses?</label>' +
        '<input id="cfg-interval-months" type="number" min="1" inputmode="numeric" value="' + d.intervalMonths + '"></div>' +
        '<div class="field"><label for="cfg-last-taken">Data do último gozo de abonada (opcional)</label>' +
        '<input id="cfg-last-taken" type="date" value="' + esc(d.lastTaken || '') + '">' +
        '<div class="hint">A contagem dos meses começa no dia em que você gozou a última abonada. ' +
        'Se você registrar abonadas no app, vale a data mais recente entre este campo e as anotações.</div></div>' +
        '<div class="field"><label for="cfg-count-start">Início da contagem / admissão (opcional)</label>' +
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
      '<div class="field"><label for="cfg-base-year">Ano do ajuste</label>' +
      '<input id="cfg-base-year" type="number" inputmode="numeric" value="' + baselineYear + '"></div>' +
      '<div class="field-row">' +
      '<div class="field"><label for="cfg-base-abonada">Abonadas já usadas em ' + baselineYear + '</label>' +
      '<input id="cfg-base-abonada" type="number" min="0" inputmode="numeric" value="' +
      (d.baselines.abonada[baselineYear] || 0) + '"></div>' +
      '<div class="field"><label for="cfg-base-justificada">Justificadas já usadas em ' + baselineYear + '</label>' +
      '<input id="cfg-base-justificada" type="number" min="0" inputmode="numeric" value="' +
      (d.baselines.justificada[baselineYear] || 0) + '"></div>' +
      '</div></section>';

    html += '<section class="settings-section"><h3>Backup</h3>' +
      '<p>Os dados ficam <strong>só neste aparelho</strong> — o app não usa internet. ' +
      'Exporte um backup de vez em quando e guarde onde quiser; ao trocar de celular ' +
      '(Android ou iPhone), instale o app e importe o arquivo: o formato é o mesmo.</p>' +
      '<div class="settings-actions">' +
      '<button type="button" class="btn secondary" id="cfg-export">Exportar backup</button>' +
      '<button type="button" class="btn secondary" id="cfg-import">Importar backup</button>' +
      '</div></section>';

    html += '<section class="settings-section"><h3>Sobre</h3>' +
      '<p>Anotações do Ponto v2.0.1 — app offline, sem conta e sem internet. ' +
      'As anotações não saem do aparelho, exceto no backup que você exportar.</p></section>';

    html += '<div class="settings-actions">' +
      (firstRun ? '' : '<button type="button" class="btn secondary" id="cfg-cancel">Cancelar</button>') +
      '<button type="button" class="btn primary" id="cfg-save">' +
      (firstRun ? 'Começar a usar' : 'Salvar configurações') + '</button></div>';

    $('settings-body').innerHTML = html;

    /* Seletor escopado nos botões: '[data-theme]' sozinho também casa com
       o <html data-theme="..."> e acumulava um listener de clique nele a
       cada renderSettings() — cada toque num tema disparava todos os
       acumulados (vibração em rajada) e sobrescrevia a escolha pelo tema
       já resolvido. Sem haptic aqui: prévia de tema não vibra. */
    Array.prototype.forEach.call(
      document.querySelectorAll('#settings-body .theme-option[data-theme]'),
      function (el) {
        el.addEventListener('click', function () {
          readSettingsForm();
          draftSettings.theme = el.dataset.theme;
          applyTheme(draftSettings.theme); /* prévia ao vivo */
          renderSettings();
        });
      });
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
      if (Bridge) nativeCall('importBackup');
      else toast('Importação disponível no app instalado');
    });
    if ($('cfg-cancel')) $('cfg-cancel').addEventListener('click', function () {
      closeSettings(true);
    });
    $('cfg-save').addEventListener('click', function () {
      readSettingsForm();
      state.settings = L.sanitizeSettings(draftSettings);
      state.onboarded = true;
      saveState();
      applyTheme(state.settings.theme);
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings(false);
      render(); haptic('success');
      toast(firstRun ? 'Pronto! Bom uso ✔' : 'Configurações salvas ✔');
      firstRun = false;
    });
  }

  function exportBackup() {
    var payload = JSON.stringify({
      app: 'anotacoes-do-ponto', version: 2,
      exportedAt: new Date().toISOString(),
      onboarded: true, settings: state.settings, notes: state.notes
    }, null, 2);
    var name = 'anotacoes-do-ponto-backup-' + todayISO() + '.json';
    if (Bridge) nativeCall('exportBackup', payload, name);
    else {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
      a.download = name;
      a.click();
    }
  }

  /* callbacks da ponte nativa */
  window.__onImport = function (text) {
    var raw = null;
    try { raw = JSON.parse(text); } catch (e) { raw = null; }
    var result = L.validateBackup(raw);
    if (!result.ok) { toast(result.error); haptic('warning'); return; }
    confirmDialog('Importar backup?',
      'Isso substitui TODAS as anotações e configurações atuais pelas do arquivo (' +
      result.state.notes.length + ' anotação(ões)).\n\nContinuar?',
      'Substituir tudo').then(function (ok) {
      if (!ok) return;
      state = result.state;
      saveState();
      applyTheme(state.settings.theme);
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings(false); render(); haptic('success');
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

  /* botão Voltar (Android): fecha confirmação > modal > configurações */
  window.__handleBack = function () {
    if (confirmOverlayOpen()) {
      var noBtn = document.querySelector('[data-confirm-overlay="1"] [data-act="no"]');
      if (noBtn) noBtn.click();
      return true;
    }
    if (modalOpen) { closeModal(); return true; }
    if (settingsOpen && !firstRun) { closeSettings(true); return true; }
    return false;
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') window.__handleBack();
  });

  /* ---------------- navegação e busca ---------------- */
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
  $('settings-back').addEventListener('click', function () { closeSettings(true); });
  $('fab').addEventListener('click', function () { openNoteForm(null); });
  $('search-input').addEventListener('input', function () {
    searchQuery = this.value;
    $('search-clear').hidden = !searchQuery;
    render();
  });
  $('search-clear').addEventListener('click', function () {
    searchQuery = '';
    $('search-input').value = '';
    this.hidden = true;
    render();
    $('search-input').focus();
  });

  render();
  if (!state.onboarded) openSettings(true);
  if (recoveredFromBackup) {
    toast('Recuperei suas anotações da cópia de segurança interna ✔');
  }
})();
