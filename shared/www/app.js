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

  /* Ícones por tipo (desenho próprio em SVG, traço currentColor — nunca
     emoji de sistema): o tipo se reconhece sem depender da cor. */
  var ICON_PATHS = {
    digital: '<path d="M12 11a3 3 0 0 1 3 3c0 2.5-.5 5-1.5 7"/><path d="M9.2 12.6c.3 3-.3 6-1.7 8.4"/><path d="M5.6 10.5A7 7 0 0 1 19 12c0 2-.2 4-.6 5.6"/><path d="M12 5a7 7 0 0 0-6.9 6.6c.3 3-.2 5.4-1.1 7.4"/><path d="M12 14v3c0 1.7-.2 3.4-.6 5"/>',
    atestado: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M12.5 11v6M9.5 14h6"/>',
    falta: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/><path d="m9.5 15.5 2 2 3.5-4"/>',
    hora_extra: '<circle cx="11" cy="13" r="7.5"/><path d="M11 9.5V13l2.5 1.8"/><path d="M18.5 3.5v5M16 6h5"/>',
    hora_compensada: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4l2.8 2"/><path d="M18.8 5.2A9.5 9.5 0 0 0 5.5 4.6M5.2 18.8a9.5 9.5 0 0 0 13.3.6"/>',
    resumo: '<path d="M8.5 6h11M8.5 12h11M8.5 18h11"/><circle cx="4.8" cy="6" r="1.1" fill="currentColor"/><circle cx="4.8" cy="12" r="1.1" fill="currentColor"/><circle cx="4.8" cy="18" r="1.1" fill="currentColor"/>',
    documentos: '<path d="M8 3h8l4 4v13a1 1 0 0 1-1 1H8z"/><path d="M16 3v4h4"/><path d="M4 7v13a1 1 0 0 0 1 1h2"/>',
    editar: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 6.5 3 3"/>',
    duplicar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" transform="translate(2 2)"/>',
    excluir: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
    filtro: '<path d="M4 5h16l-6.2 7.2V19l-3.6 2v-8.8z"/>'
  };
  function iconHTML(name) {
    return '<span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
      (ICON_PATHS[name] || '') + '</svg></span>';
  }

  /* ---------------- estado ---------------- */
  function freshState() {
    return { version: 2, onboarded: false, settings: L.defaultSettings(), notes: [], lastBackupAt: '' };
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
  var currentView = 'inicio';
  var vigenciaZerosOpen = false;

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
    /* Mensagem longa (ex.: importação recusada) fica tempo de ler inteira. */
    toastTimer = setTimeout(hideToast, actionLabel ? 6000
      : Math.min(10000, Math.max(2800, msg.length * 55)));
  }
  function hideToast() { $('toast').hidden = true; clearTimeout(toastTimer); }

  /* ---------------- modal ---------------- */
  var modalOpen = false;
  var lastFocused = null;
  /* Guarda de fechamento do modal (formulário alterado pede confirmação
     em Cancelar, ✕, toque fora e voltar). Retorna Promise<boolean>. */
  var modalCloseGuard = null;
  function requestCloseModal() {
    if (!modalCloseGuard) { closeModal(); return; }
    modalCloseGuard().then(function (ok) { if (ok) closeModal(); });
  }
  /* footHTML (opcional): barra de ações fixa no rodapé do modal —
     Salvar/Copiar sempre visíveis, sem rolar e acima do teclado. */
  function openModal(title, html, onMount, footHTML) {
    lastFocused = document.activeElement;
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-body').scrollTop = 0;
    var foot = $('modal-foot');
    foot.innerHTML = footHTML || '';
    foot.hidden = !footHTML;
    $('modal-backdrop').hidden = false;
    modalOpen = true;
    if (onMount) onMount($('modal-body'), foot);
    /* Se o onMount já focou algo dentro do modal (ex.: a roda de
       meses), não rouba o foco para o primeiro botão/X. */
    if (!$('modal').contains(document.activeElement)) {
      var first = $('modal-body').querySelector('input, select, button:not([disabled])');
      if (first) first.focus({ preventScroll: true });
      else $('modal-close').focus({ preventScroll: true });
    }
  }
  function closeModal() {
    modalCloseGuard = null;
    $('modal-backdrop').hidden = true;
    $('modal-body').innerHTML = '';
    $('modal-foot').innerHTML = '';
    $('modal-foot').hidden = true;
    modalOpen = false;
    if (lastFocused && lastFocused.focus) lastFocused.focus({ preventScroll: true });
  }
  /* Teclado aberto: a barra fixa sobe com a área visível e o campo focado
     (ex.: observação) rola para ficar inteiro acima dela — o respiro de
     scroll-margin/scroll-padding no CSS garante a folga. */
  function keepFocusedVisible() {
    var a = document.activeElement;
    if (a && a.scrollIntoView && $('modal-body').contains(a)) {
      a.scrollIntoView({ block: 'nearest' });
    }
  }
  $('modal-body').addEventListener('focusin', function () {
    setTimeout(keepFocusedVisible, 80);
  });
  if (window.visualViewport) {
    var syncViewport = function () {
      $('modal-backdrop').style.height = window.visualViewport.height + 'px';
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(keepFocusedVisible);
      }
    };
    window.visualViewport.addEventListener('resize', syncViewport);
    syncViewport();
  }
  $('modal-close').addEventListener('click', requestCloseModal);
  $('modal-backdrop').addEventListener('click', function (e) {
    if (e.target === this) requestCloseModal();
  });

  /* Contenção de foco: Tab circula dentro do modal/confirmação aberto. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var overlay = document.querySelector('[data-confirm-overlay="1"] .modal') ||
      (modalOpen ? $('modal') : null);
    if (!overlay) return;
    var focusables = overlay.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
      'textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
    var visible = Array.prototype.filter.call(focusables, function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
    if (!visible.length) return;
    var first = visible[0], last = visible[visible.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  });

  /* Confirmação por cima do modal (não perde o formulário aberto). */
  function confirmDialog(title, message, confirmLabel, cancelLabel, danger) {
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
        '<button class="btn secondary" data-act="no">' + esc(cancelLabel || 'Voltar') + '</button>' +
        '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="yes">' + esc(confirmLabel || 'Confirmar') + '</button>' +
        '</div></div></div>';
      document.body.appendChild(wrap);
      function done(v) { wrap.remove(); resolve(v); }
      wrap.querySelector('[data-act="yes"]').addEventListener('click', function () { done(true); });
      wrap.querySelector('[data-act="no"]').addEventListener('click', function () { done(false); });
      wrap.addEventListener('click', function (e) { if (e.target === wrap) done(false); });
      wrap.dataset.confirmOverlay = '1';
      wrap.querySelector(cancelLabel ? '[data-act="no"]' : '[data-act="yes"]')
        .focus({ preventScroll: true });
    });
  }
  function confirmOverlayOpen() {
    return !!document.querySelector('[data-confirm-overlay="1"]');
  }

  /* ---------------- tela principal ---------------- */
  /* Pontinhos da cota (preenchidos = usadas); cota grande vira barrinha. */
  function quotaMarkersHTML(balance) {
    if (balance.quota <= 0) return '';
    if (balance.quota > 12) {
      var pct = Math.min(100, Math.round(balance.used / balance.quota * 100));
      return '<span class="quota-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>';
    }
    var dots = '';
    for (var i = 0; i < balance.quota; i++) {
      dots += '<i class="' + (i < balance.used ? 'used' : '') + '"></i>';
    }
    return '<span class="quota-dots" aria-hidden="true">' + dots + '</span>';
  }

  /* Respiro no fim das telas medido pela altura REAL da barra inferior
     (com fonte grande os rótulos quebram e a barra cresce) mais a
     protrusão do botão central saltado (19px acima da barra + anel de
     6px + 10px de folga = 35px): nenhuma ação do último card fica
     encoberta ao rolar até o fim, e o toast nasce acima do botão. */
  function syncNavSpace() {
    var nav = $('bottom-nav');
    if (!nav) return;
    var h = nav.offsetHeight || 68;
    document.documentElement.style.setProperty('--nav-height', h + 'px');
    document.documentElement.style.setProperty('--nav-space', (h + 35) + 'px');
  }
  window.addEventListener('resize', syncNavSpace);

  function showView(name) {
    closeFilterMenu(false);
    currentView = name;
    ['inicio', 'anotacoes', 'faltas'].forEach(function (v) {
      $('view-' + v).hidden = v !== name;
    });
    Array.prototype.forEach.call(
      document.querySelectorAll('#bottom-nav [data-nav]'), function (el) {
        if (el.dataset.nav === name) el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      });
    window.scrollTo(0, 0);
    syncNavSpace();
  }

  function capitalize(txt) {
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  }
  function profileLabel() {
    return { efetivo: 'Efetivo', temporario: 'Temporário / contratado',
             personalizado: 'Personalizado' }[settings().profile] || 'Personalizado';
  }

  function render() {
    var s = settings();
    var period = viewPeriod();
    var today = todayISO();
    var currentKey = L.periodForDate(today, s.closingDay).key;
    var periodNotes = L.notesInPeriod(state.notes, period, s.closingDay);
    var isCurrent = period.key === currentKey;

    function ofType(t) { return periodNotes.filter(function (n) { return n.type === t; }); }
    function daysOf(t) {
      return ofType(t).reduce(function (sum, n) { return sum + L.noteDays(n); }, 0);
    }
    function daysOfKind(kind) {
      return periodNotes.filter(function (n) {
        return L.absenceKindOf(n) === kind;
      }).reduce(function (sum, n) { return sum + L.noteDays(n); }, 0);
    }
    function hoursOf(t) {
      return ofType(t).reduce(function (sum, n) {
        return sum + L.hoursMinutes(n.startTime, n.endTime);
      }, 0);
    }

    /* ----- cabeçalhos: subtítulo de vigência idêntico nas três abas
       (Início, Anotações, Faltas), tocável para abrir a roda ----- */
    var periodSubtitle = capitalize(period.label) + ' · ' +
      L.formatDateShort(period.start) + ' a ' + L.formatDateBR(period.end);
    $('period-label').textContent = periodSubtitle;
    $('list-period-label').textContent = periodSubtitle;
    $('faltas-period-label').textContent = periodSubtitle;
    $('btn-current').hidden = isCurrent;

    /* ----- progresso da vigência ----- */
    var totalDays = L.diffDays(period.start, period.end) + 1;
    var progTitle, progSub, progPct;
    if (isCurrent) {
      var dayN = L.diffDays(period.start, today) + 1;
      var daysLeft = L.diffDays(today, period.end);
      progTitle = daysLeft === 0 ? 'Fecha hoje' :
        daysLeft === 1 ? 'Fecha amanhã' : 'Fecha em ' + daysLeft + ' dias';
      progSub = 'Dia ' + dayN + ' de ' + totalDays +
        ' · fecha ' + L.formatDateBR(period.end);
      progPct = Math.round(dayN / totalDays * 100);
    } else if (today < period.start) {
      var startsIn = L.diffDays(today, period.start);
      progTitle = startsIn === 1 ? 'Começa amanhã' :
        'Começa em ' + startsIn + ' dias';
      progSub = 'Vigência futura · ' + totalDays + ' dias, de ' +
        L.formatDateBR(period.start) + ' a ' + L.formatDateBR(period.end);
      progPct = 0;
    } else {
      progTitle = 'Vigência encerrada';
      progSub = 'Fechou em ' + L.formatDateBR(period.end) +
        ' · ' + totalDays + ' dias';
      progPct = 100;
    }
    $('home-progress').innerHTML =
      '<div class="panel"><div class="progress-title">' + esc(progTitle) + '</div>' +
      '<div class="progress-track" role="progressbar" aria-label="Progresso da vigência" ' +
      'aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progPct + '">' +
      '<div class="progress-fill" style="width:' + progPct + '%"></div></div>' +
      '<div class="muted">' + esc(progSub) + '</div></div>';

    /* ----- pendência em destaque ----- */
    var pending = L.sortNotes(periodNotes.filter(function (n) { return !n.resolved; }));
    var olderPending = state.notes.filter(function (n) {
      return !n.resolved && L.periodForDate(n.date, s.closingDay).key < currentKey;
    }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var olderHTML = '';
    if (olderPending.length && isCurrent) {
      var oldestPeriod = L.periodForDate(olderPending[0].date, s.closingDay);
      olderHTML = '<span class="older">E ' +
        L.plural(olderPending.length, 'pendência', 'pendências') +
        ' de vigências anteriores. <button type="button" id="goto-older">' +
        'Ver a mais antiga (' + esc(oldestPeriod.label) + ')</button></span>';
    }
    if (pending.length) {
      var first = pending[0];
      $('pending-highlight').innerHTML =
        '<div class="panel pending-card">' +
        '<span class="pending-title">' + esc(L.TYPES[first.type].label) +
        ' · Pendente</span>' +
        '<div class="pending-detail">' + esc(noteDetail(first)) +
        (first.note ? '<br><span class="muted">' + esc(first.note) + '</span>' : '') +
        '</div><div class="home-actions">' +
        '<button type="button" class="btn secondary alert-border" id="hl-resolve">' +
        'Marcar resolvida</button>' +
        (pending.length > 1
          ? '<button type="button" class="btn secondary" id="hl-all">' +
            'Pendências (' + pending.length + ')</button>'
          : '') +
        '</div>' + olderHTML + '</div>';
      $('hl-resolve').addEventListener('click', function () {
        noteAction('toggle', first.id);
      });
      if ($('hl-all')) $('hl-all').addEventListener('click', function () {
        filterStatus = 'pendentes'; filterType = 'todos';
        render(); showView('anotacoes');
      });
    } else {
      $('pending-highlight').innerHTML =
        '<div class="panel"><strong>' +
        (isCurrent ? 'Tudo resolvido nesta vigência' :
          'Nenhuma pendência nesta vigência') + '</strong>' +
        '<div class="muted">' +
        (periodNotes.length
          ? L.plural(periodNotes.length, 'anotação registrada', 'anotações registradas') +
            ', nenhuma pendente.'
          : 'Nenhuma anotação registrada ainda.') +
        '</div>' + olderHTML + '</div>';
    }
    if ($('goto-older')) $('goto-older').addEventListener('click', function () {
      viewPeriodKey = L.periodForDate(olderPending[0].date, s.closingDay).key;
      filterStatus = 'pendentes';
      render(); showView('anotacoes');
    });

    /* ----- saldos no Início ----- */
    $('home-saldos').innerHTML = '<div class="saldo-row">' +
      saldoCardsHTML(period, daysOf, true) + '</div>';
    bindSaldoCards();

    /* ----- nesta vigência (dinâmico, v0.4.0) -----
       Sai a vitrine fixa extra/compensada/atestado: todos os tipos
       entram ordenados por prioridade (pendência > ocorrência >
       zerado); zerados ficam recolhidos atrás de um toque para o
       card não empurrar Documentos/Resumo sem necessidade. */
    var summary = L.vigenciaSummary(state.notes, period, s);
    var active = summary.filter(function (r) { return r.priority < 2; });
    var zeroed = summary.filter(function (r) { return r.priority === 2; });
    function vigenciaRow(r) {
      return '<button type="button" class="vigencia-row' +
        (r.priority === 2 ? ' zero' : '') + '" data-vig="' + r.type +
        '" data-vig-pending="' + r.pending +
        '" style="--note-color:' + typeColorVar(r.type) + '" aria-label="' +
        'Ver anotações de ' + esc(L.TYPES[r.type].label.toLowerCase()) +
        ' nesta vigência: ' + esc(r.value) +
        (r.pending ? ', ' + L.plural(r.pending, 'pendente', 'pendentes') : '') +
        '">' +
        '<span class="v-label">' + iconHTML(r.type) +
        esc(r.label || L.TYPES[r.type].label) + '</span>' +
        (r.pending
          ? '<span class="v-pending">' +
            L.plural(r.pending, 'pendente', 'pendentes') + '</span>'
          : '') +
        '<span class="v-value">' + esc(r.value) + '</span></button>';
    }
    var vigHTML = '<div class="panel"><h2>Nesta vigência</h2>';
    if (!active.length) {
      vigHTML += '<p class="vigencia-empty">Nenhuma ocorrência nesta ' +
        'vigência ainda.</p>';
    } else {
      vigHTML += active.map(vigenciaRow).join('');
    }
    if (zeroed.length) {
      vigHTML += '<button type="button" class="vigencia-toggle" ' +
        'id="vigencia-toggle" aria-expanded="' + vigenciaZerosOpen + '">' +
        (vigenciaZerosOpen ? 'Ocultar' : 'Mostrar') + ' tipos zerados (' +
        zeroed.length + ')' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false"><path d="' +
        (vigenciaZerosOpen ? 'm5.5 14.5 6.5-6.5 6.5 6.5' : 'm5.5 9.5 6.5 6.5 6.5-6.5') +
        '"/></svg></button>';
      if (vigenciaZerosOpen) vigHTML += zeroed.map(vigenciaRow).join('');
    }
    $('home-vigencia').innerHTML = vigHTML + '</div>';
    if ($('vigencia-toggle')) {
      $('vigencia-toggle').addEventListener('click', function () {
        vigenciaZerosOpen = !vigenciaZerosOpen;
        render();
        var t = $('vigencia-toggle');
        if (t) t.focus({ preventScroll: true });
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-vig]'), function (el) {
      el.addEventListener('click', function () {
        filterType = el.dataset.vig;
        /* Tipo com pendência abre já filtrado nas pendentes. */
        filterStatus = Number(el.dataset.vigPending) > 0 ? 'pendentes' : 'todas';
        render(); showView('anotacoes');
      });
    });

    renderFaltas(period, daysOf, hoursOf);
    renderList(period, periodNotes);
    syncNavSpace();
  }

  /* Cards de saldo (Início e Saldos): cota anual ou intervalo. */
  function saldoCardsHTML(period, daysOf, asButtons) {
    var s = settings();
    var today = todayISO();
    function wrap(inner, aria) {
      return asButtons
        ? '<button type="button" class="panel saldo-card" data-saldo-card ' +
          'aria-label="' + esc(aria) + '">' + inner + '</button>'
        : '<div class="panel saldo-card">' + inner + '</div>';
    }
    var html = '';
    if (s.abonadaMode === 'intervalo') {
      var st = L.abonadaIntervalStatus(state.notes, s, today);
      var big = st.needsConfig ? 'Disponível agora' :
        st.available ? 'Disponível' : L.formatDateBR(st.nextRight);
      var sub = st.needsConfig
        ? 'Configure o último gozo em Ajustes'
        : (st.available ? 'desde ' + L.formatDateBR(st.nextRight) :
            'próxima abonada') +
          ' · 1 a cada ' + st.months + ' meses' +
          (st.reference ? ' · último gozo em ' + L.formatDateBR(st.reference) : '');
      html += wrap(
        '<span class="saldo-label">Abonada</span>' +
        '<span class="saldo-big small">' + esc(big) + '</span>' +
        '<span class="saldo-sub">' + esc(sub) + '</span>',
        'Abonada: ' + big + '. ' + sub + '. Abrir Faltas');
    } else {
      var balA = L.quotaBalance(state.notes, s, 'abonada', period.year, s.closingDay);
      html += wrap(
        '<span class="saldo-label">Abonadas</span>' +
        '<span class="saldo-big' +
        (balA.alert === 'esgotado' ? ' alert-zero' :
         balA.alert === 'acabando' ? ' alert-low' : '') + '">' +
        balA.remaining + '</span>' +
        '<span class="saldo-sub">de ' + balA.quota + ' em ' + period.year +
        '</span>' +
        quotaMarkersHTML(balA),
        'Abonadas: restam ' + balA.remaining + ' de ' + balA.quota + ' em ' +
        period.year + '. Abrir Faltas');
    }
    if (s.justEnabled) {
      var balJ = L.quotaBalance(state.notes, s, 'justificada', period.year, s.closingDay);
      html += wrap(
        '<span class="saldo-label">Justificadas</span>' +
        '<span class="saldo-big' +
        (balJ.alert === 'esgotado' ? ' alert-zero' :
         balJ.alert === 'acabando' ? ' alert-low' : '') + '">' +
        balJ.remaining + '</span>' +
        '<span class="saldo-sub">de ' + balJ.quota + ' em ' + period.year +
        '</span>' +
        quotaMarkersHTML(balJ),
        'Faltas justificadas: restam ' + balJ.remaining + ' de ' + balJ.quota +
        ' em ' + period.year + '. Abrir Faltas');
    }
    /* Sem justificadas no vínculo (temporário): nenhum card — o de
       abonada ocupa a linha inteira sozinho (flex). */
    return html;
  }
  function bindSaldoCards() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-saldo-card]'), function (el) {
      el.addEventListener('click', function () { showView('faltas'); });
    });
  }

  /* Aba Faltas (v0.5.0, antiga Saldos): compila todas as faltas —
     abonada, justificada, folga aniversário, licença, outra e
     atestado — com saldos/cotas e priorização. */
  function renderFaltas(period, daysOf, hoursOf) {
    var s = settings();
    var today = todayISO();
    var periodNotes = L.notesInPeriod(state.notes, period, s.closingDay);
    function daysOfKind(kind) {
      return periodNotes.filter(function (n) {
        return L.absenceKindOf(n) === kind;
      }).reduce(function (sum, n) { return sum + L.noteDays(n); }, 0);
    }
    /* Cabeçalho é o .app-head estático do index.html (igual ao das
       outras abas); o vínculo, que antes ia no subtítulo, aparece na
       primeira linha do painel de detalhe abaixo. */
    var html = '<div class="saldo-row">' + saldoCardsHTML(period, daysOf, false) + '</div>';
    var vinculoRow = '<div class="kv-row"><span>Vínculo</span>' +
      '<span class="kv-value">' + esc(profileLabel()) + '</span></div>';

    if (s.abonadaMode === 'intervalo') {
      var st = L.abonadaIntervalStatus(state.notes, s, today);
      html += '<div class="panel"><h2>Próxima abonada</h2>' +
        '<p><strong>' + (st.needsConfig
          ? 'Direito disponível agora'
          : (st.available ? 'Disponível desde ' : 'A partir de ') +
            L.formatDateBR(st.nextRight)) + '</strong></p>' +
        '<p class="muted">1 a cada ' + L.plural(st.months, 'mês', 'meses') +
        ' contados do último gozo; o direito não acumula.</p>' +
        vinculoRow +
        '<div class="kv-row"><span>Último gozo</span><span class="kv-value">' +
        (st.reference ? L.formatDateBR(st.reference) : 'não configurado') +
        '</span></div>' +
        (s.justEnabled
          ? '<div class="kv-row"><span>Faltas justificadas</span>' +
            '<span class="kv-value">restam ' +
            L.quotaBalance(state.notes, s, 'justificada', period.year, s.closingDay).remaining +
            ' de ' + s.justQuota + ' em ' + period.year + '</span></div>'
          : '') + '</div>';
    } else {
      html += '<div class="panel"><h2>Abonadas</h2>' + vinculoRow +
        '<div class="kv-row"><span>Máximo por vigência</span>' +
        '<span class="kv-value">' +
        L.plural(s.abonadaMaxPerPeriod, 'abonada', 'abonadas') + '</span></div>' +
        '<div class="kv-row"><span>Abonada nesta vigência</span>' +
        '<span class="kv-value">' +
        L.plural(daysOfKind('abonada'), 'dia', 'dias') + '</span></div>' +
        (s.justEnabled
          ? '<div class="kv-row"><span>Justificada nesta vigência</span>' +
            '<span class="kv-value">' +
            L.plural(daysOfKind('justificada'), 'dia', 'dias') +
            '</span></div>'
          : '') +
        '<p class="muted"><strong>Ano da cota:</strong> o do fechamento da ' +
        'vigência (jan/2027 já usa 2027). Passar do limite só avisa.</p></div>';
    }

    /* Compilado por tipo de falta + atestado, mesma priorização do
       "Nesta vigência": pendência > ocorrência > zerado discreto. */
    var summary = L.faltasSummary(state.notes, period, s);
    var activeRows = summary.filter(function (r) { return r.priority < 2; });
    var zeroRows = summary.filter(function (r) { return r.priority === 2; });
    html += '<div class="panel"><h2>Nesta vigência</h2>' +
      (activeRows.length
        ? activeRows.map(function (r) {
            return '<div class="kv-row faltas-row"><span class="v-label">' +
              esc(r.label) + '</span>' +
              (r.pending
                ? '<span class="v-pending">' +
                  L.plural(r.pending, 'pendente', 'pendentes') + '</span>'
                : '') +
              '<span class="kv-value">' + esc(r.value) +
              '</span></div>';
          }).join('')
        : '<p class="vigencia-empty">Nenhuma falta nesta vigência ainda.</p>') +
      (zeroRows.length
        ? '<p class="muted">Zerados: ' + zeroRows.map(function (r) {
            return esc(r.label.toLowerCase());
          }).join(', ') + '.</p>'
        : '') +
      '</div>';
    $('faltas-body').innerHTML = html;
  }

  /* Filtros Status/Tipo como seletores lado a lado com menu ancorado
     (protótipo aprovado pelo dono): sem fileiras de chips rolando de
     lado. openFilterMenu: null | 'status' | 'type'. */
  var openFilterMenu = null;
  function filterOptions(kind) {
    if (kind === 'status') {
      return [
        { id: 'todas', label: 'Todas' },
        { id: 'pendentes', label: 'Pendentes' },
        { id: 'resolvidas', label: 'Resolvidas' }
      ];
    }
    var opts = [{ id: 'todos', label: 'Todos os tipos' }];
    L.TYPE_ORDER.forEach(function (t) {
      opts.push({ id: t, label: L.TYPES[t].label });
    });
    return opts;
  }
  function closeFilterMenu(refocus) {
    if (!openFilterMenu) return;
    var kind = openFilterMenu;
    openFilterMenu = null;
    var menu = $('filter-menu');
    if (menu) { menu.hidden = true; menu.innerHTML = ''; }
    ['status', 'type'].forEach(function (k) {
      var btn = $('filter-' + k + '-btn');
      if (btn) {
        btn.setAttribute('aria-expanded', 'false');
        btn.classList.remove('open');
      }
    });
    if (refocus) {
      var btn = $('filter-' + kind + '-btn');
      if (btn) btn.focus({ preventScroll: true });
    }
  }
  function renderFilters() {
    var statusOpts = filterOptions('status');
    var typeOpts = filterOptions('type');
    function labelOf(opts, id) {
      var found = opts.filter(function (o) { return o.id === id; })[0];
      return found ? found.label : opts[0].label;
    }
    $('filter-status-value').textContent = labelOf(statusOpts, filterStatus);
    $('filter-type-value').textContent = labelOf(typeOpts, filterType);
    ['status', 'type'].forEach(function (kind) {
      var btn = $('filter-' + kind + '-btn');
      btn.setAttribute('aria-expanded', String(openFilterMenu === kind));
      btn.classList.toggle('open', openFilterMenu === kind);
      btn.onclick = function () {
        if (openFilterMenu === kind) { closeFilterMenu(true); return; }
        openFilterMenu = kind;
        render();
        var sel = document.querySelector(
          '#filter-menu [aria-selected="true"]') ||
          document.querySelector('#filter-menu .filter-option');
        if (sel) sel.focus({ preventScroll: true });
      };
    });
    var menu = $('filter-menu');
    if (!openFilterMenu) {
      menu.hidden = true;
      menu.innerHTML = '';
      return;
    }
    var kind = openFilterMenu;
    var opts = kind === 'status' ? statusOpts : typeOpts;
    var current = kind === 'status' ? filterStatus : filterType;
    menu.className = 'filter-menu filter-menu-' + kind;
    menu.setAttribute('aria-labelledby', 'filter-' +
      (kind === 'status' ? 'status' : 'types') + '-label');
    menu.innerHTML = opts.map(function (o) {
      var isType = kind === 'type' && o.id !== 'todos';
      var selected = o.id === current;
      return '<button type="button" class="filter-option' +
        (selected ? ' selected' : '') + '" role="option" data-fopt="' +
        esc(o.id) + '" aria-selected="' + selected + '"' +
        (isType ? ' style="--chip-color:' + typeColorVar(o.id) + '"' : '') + '>' +
        (kind === 'type' ? iconHTML(isType ? o.id : 'filtro') : '') +
        '<span class="filter-option-label">' + esc(o.label) + '</span>' +
        (selected
          ? '<svg class="filter-check" viewBox="0 0 24 24" fill="none" ' +
            'stroke="currentColor" stroke-width="2.6" stroke-linecap="round" ' +
            'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
            '<path d="m4.5 12.5 5 5 10-11"/></svg>'
          : '') +
        '</button>';
    }).join('');
    menu.hidden = false;
    Array.prototype.forEach.call(menu.querySelectorAll('[data-fopt]'),
      function (el) {
        el.addEventListener('click', function () {
          if (kind === 'status') filterStatus = el.dataset.fopt;
          else filterType = el.dataset.fopt;
          openFilterMenu = null;
          render();
          var btn = $('filter-' + kind + '-btn');
          if (btn) btn.focus({ preventScroll: true });
        });
      });
    /* Teclado no menu: setas/Home/End movem, Tab circula contido,
       Escape fecha e devolve o foco ao seletor. */
    menu.onkeydown = function (e) {
      var options = Array.prototype.slice.call(
        menu.querySelectorAll('.filter-option'));
      var idx = options.indexOf(document.activeElement);
      function go(i) {
        e.preventDefault();
        options[(i + options.length) % options.length]
          .focus({ preventScroll: true });
      }
      if (e.key === 'ArrowDown') go(idx + 1);
      else if (e.key === 'ArrowUp') go(idx - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(options.length - 1);
      else if (e.key === 'Tab') go(idx + (e.shiftKey ? -1 : 1));
      else if (e.key === 'Escape') { e.preventDefault(); closeFilterMenu(true); }
    };
  }

  function renderList(period, periodNotes) {
    renderFilters();

    var visible = periodNotes.filter(function (n) {
      if (filterType !== 'todos' && n.type !== filterType) return false;
      if (filterStatus === 'pendentes' && n.resolved) return false;
      if (filterStatus === 'resolvidas' && !n.resolved) return false;
      return true;
    });
    visible = L.sortNotes(L.searchNotes(visible, searchQuery));
    var filtersActive = filterType !== 'todos' || filterStatus !== 'todas' ||
      !!searchQuery.trim();
    $('list-count').hidden = !filtersActive;
    if (filtersActive) {
      $('list-count-text').textContent = visible.length + ' de ' + periodNotes.length +
        (periodNotes.length === 1 ? ' anotação' : ' anotações');
    }
    if (!visible.length) {
      var typeOnly = filterType !== 'todos' && filterStatus === 'todas' &&
        !searchQuery.trim();
      if (typeOnly) {
        $('notes-list').innerHTML = '<div class="empty">' +
          '<strong>Nenhum registro de ' +
          esc(L.TYPES[filterType].label.toLowerCase()) + ' nesta vigência</strong>' +
          'Troque o filtro ou registre um agora.<br>' +
          '<button type="button" class="btn primary" id="empty-new-type">' +
          'Registrar ' + esc(L.TYPES[filterType].label.toLowerCase()) + '</button></div>';
        $('empty-new-type').addEventListener('click', function () {
          openNoteForm(null, filterType);
        });
      } else if (periodNotes.length) {
        $('notes-list').innerHTML = '<div class="empty">' +
          '<strong>Nenhuma anotação encontrada</strong>' +
          'Nada com ' + (searchQuery ? 'a busca “' + esc(searchQuery) + '” e ' : '') +
          'esses filtros nesta vigência.<br>' +
          '<button type="button" class="btn secondary" id="empty-clear">' +
          'Limpar busca e filtros</button></div>';
        $('empty-clear').addEventListener('click', clearFilters);
      } else {
        $('notes-list').innerHTML = '<div class="empty">' +
          '<strong>Nenhuma anotação nesta vigência</strong>' +
          'Registre a primeira tocando no botão + da barra inferior.<br>' +
          '<button type="button" class="btn primary" id="empty-new">' +
          '+ Nova anotação</button></div>';
        $('empty-new').addEventListener('click', function () { openTypeChooser(); });
      }
    } else {
      $('notes-list').innerHTML = visible.map(function (n) {
        var t = L.TYPES[n.type];
        var label = t.label + ' de ' + L.formatDateBR(n.date);
        return '<article class="note ' + (n.resolved ? 'resolved' : 'pending') +
          '" style="--note-color:' + typeColorVar(n.type) + '">' +
          '<button type="button" class="note-main" data-act="detail" data-id="' +
          esc(n.id) + '" aria-label="Ver detalhe de ' + esc(label) + '">' +
          '<span class="note-head"><span class="note-type">' + iconHTML(n.type) +
          esc(t.label) + '</span>' +
          '<span class="pill ' + (n.resolved ? 'resolved' : 'pending') + '">' +
          (n.resolved ? 'Resolvida' : 'Pendente') + '</span></span>' +
          '<span class="note-detail">' + esc(noteDetail(n)) + '</span>' +
          (n.note ? '<span class="note-obs">' + esc(n.note) + '</span>' : '') +
          '</button>' +
          '<div class="note-actions">' +
          '<button type="button" class="btn secondary' +
          (n.resolved ? '' : ' alert-border') + '" data-act="toggle" data-id="' +
          esc(n.id) + '" aria-label="' +
          (n.resolved ? 'Reabrir ' : 'Marcar como resolvida ') + esc(label) + '">' +
          (n.resolved ? 'Reabrir' : 'Marcar resolvida') + '</button>' +
          '<button type="button" class="btn secondary more" data-act="menu" data-id="' +
          esc(n.id) + '" aria-haspopup="dialog" aria-label="Mais ações para ' +
          esc(label) + '">⋯</button>' +
          '</div></article>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#notes-list [data-act]'), function (el) {
        el.addEventListener('click', function () { noteAction(el.dataset.act, el.dataset.id); });
      });
    }
  }
  function clearFilters() {
    openFilterMenu = null;
    filterType = 'todos'; filterStatus = 'todas'; searchQuery = '';
    $('search-input').value = ''; $('search-clear').hidden = true;
    render();
  }

  function noteDetail(n) {
    if (n.type === 'digital') {
      return L.formatDateWeekday(n.date) + ' · ' + (L.MOMENTS[n.moment] || '') +
        (n.time ? ' às ' + n.time : '') +
        (L.REASONS[n.reason] ? ' · ' + L.REASONS[n.reason] : '');
    }
    if (L.RANGE_TYPES[n.type]) {
      var base = (n.endDate && n.endDate !== n.date)
        ? L.formatRangeWeekday(n.date, n.endDate) +
          ' · ' + L.noteDays(n) + ' dias'
        : L.formatDateWeekday(n.date);
      if (n.type === 'falta' && L.absenceKindLabel(n)) {
        base += ' · ' + L.absenceKindLabel(n);
      }
      if (n.type === 'atestado' && L.atestadoPeriodOf(n) !== 'dia') {
        base += ' · ' + L.atestadoPeriodLabel(n);
      }
      return base;
    }
    return L.formatDateWeekday(n.date) + ' · ' + n.startTime + ' às ' + n.endTime +
      (L.crossesMidnight(n.startTime, n.endTime) ? ' (vira a noite)' : '') +
      ' · ' + L.formatMinutes(L.hoursMinutes(n.startTime, n.endTime));
  }

  function openNoteDetail(note) {
    var period = L.periodForDate(note.date, settings().closingDay);
    openModal('Detalhe da anotação',
      '<div class="detail-title">' + esc(note.type === 'falta'
        ? 'Falta — ' + L.absenceKindLabel(note)
        : L.TYPES[note.type].label) +
      '<span class="pill ' + (note.resolved ? 'resolved' : 'pending') + '">' +
      (note.resolved ? 'Resolvida' : 'Pendente') + '</span></div>' +
      '<div class="detail-line">' + esc(noteDetail(note)) + '</div>' +
      '<div class="detail-kv"><span class="k">Competência</span>' +
      '<span class="v">' + esc(period.label) + '</span></div>' +
      (L.REASONS[note.reason]
        ? '<div class="detail-kv"><span class="k">Motivo</span>' +
          '<span class="v">' + esc(L.REASONS[note.reason]) + '</span></div>'
        : '') +
      (note.type === 'atestado'
        ? '<div class="detail-kv"><span class="k">Período</span>' +
          '<span class="v">' + esc(L.atestadoPeriodLabel(note)) + '</span></div>'
        : '') +
      '<div class="detail-kv"><span class="k">Observação</span>' +
      '<span class="v">' + esc(note.note || 'Sem observação.') + '</span></div>' +
      '<div class="detail-actions">' +
      '<button type="button" class="btn primary" data-detail="toggle">' +
      (note.resolved ? 'Reabrir como pendente' : 'Marcar resolvida') + '</button>' +
      '<div class="detail-actions-pair">' +
      '<button type="button" class="btn secondary" data-detail="edit">Editar</button>' +
      '<button type="button" class="btn danger" data-detail="delete">Excluir</button>' +
      '</div></div>',
      function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-detail]'), function (el) {
          el.addEventListener('click', function () {
            var act = el.dataset.detail;
            if (act === 'edit') { openNoteForm(note); return; }
            closeModal();
            noteAction(act, note.id);
          });
        });
      });
  }

  /* Ações secundárias recolhidas: Editar/Duplicar e Excluir separado. */
  function openNoteMenu(note) {
    var label = L.TYPES[note.type].label + ' de ' + L.formatDateWeekday(note.date);
    openModal(label,
      '<div class="menu-list" role="menu">' +
      '<button type="button" class="menu-item" data-menu="edit" role="menuitem">' +
      iconHTML('editar') + 'Editar</button>' +
      '<button type="button" class="menu-item" data-menu="duplicate" role="menuitem">' +
      iconHTML('duplicar') + 'Duplicar</button>' +
      '<button type="button" class="menu-item danger" data-menu="delete" role="menuitem">' +
      iconHTML('excluir') + 'Excluir</button>' +
      '</div>',
      function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-menu]'), function (el) {
          el.addEventListener('click', function () {
            var act = el.dataset.menu;
            if (act === 'edit') { openNoteForm(note); return; }
            closeModal();
            noteAction(act, note.id);
          });
        });
      });
  }

  function noteAction(act, id) {
    var note = state.notes.filter(function (n) { return n.id === id; })[0];
    if (!note) return;
    if (act === 'detail') {
      openNoteDetail(note);
    } else if (act === 'menu') {
      openNoteMenu(note);
    } else if (act === 'toggle') {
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
      confirmDialog('Excluir este registro?',
        L.TYPES[note.type].label + ', ' + noteDetail(note) + '.',
        'Excluir', 'Manter', true).then(function (ok) {
        if (!ok) return;
        var removed = note;
        state.notes = state.notes.filter(function (n) { return n.id !== id; });
        saveState(); render(); haptic('warning');
        toast('Anotação excluída', 'Desfazer', function () {
          state.notes.push(removed);
          saveState(); render();
          toast('Exclusão desfeita ✔');
        });
      });
    }
  }

  /* ---------------- formulário de anotação ---------------- */
  function availableTypes(editingNote) {
    return L.TYPE_ORDER.slice();
  }
  /* Subtipos de falta do formulário: temporário sem justificada
     (editar uma justificada antiga mantém a opção). */
  function availableAbsenceKinds(editingNote) {
    return L.ABSENCE_KIND_ORDER.filter(function (k) {
      if (k === 'justificada' && !settings().justEnabled) {
        return editingNote && L.absenceKindOf(editingNote) === 'justificada';
      }
      return true;
    });
  }

  var TYPE_DESCRIPTIONS = {
    digital: 'Esquecimento, trabalho externo, falta de energia…',
    atestado: 'Dia inteiro, período ou faixa de horário',
    hora_extra: 'Início e fim — registre o que já foi feito',
    hora_compensada: 'Início e fim — folga feita ou planejada'
  };
  var MOMENT_SHORT = {
    entrada: 'Entrada',
    saida_almoco: 'Saída p/ intervalo',
    volta_almoco: 'Volta do intervalo',
    saida: 'Saída'
  };

  /* Nova anotação: primeiro a escolha do tipo em lista com descrição. */
  function openTypeChooser() {
    openModal('Nova anotação',
      '<p class="modal-subtitle">O que você quer registrar?</p>' +
      '<div class="type-list">' +
      availableTypes(null).map(function (t) {
        return '<button type="button" class="type-row" data-choose="' + t +
          '" style="--note-color:' + typeColorVar(t) + '">' +
          '<span class="type-name">' + iconHTML(t) +
          esc(L.TYPES[t].label) + '</span>' +
          /* Faltas lista os tipos possíveis (sem saldo): o saldo é
             destaque dentro do formulário, ao escolher o subtipo. */
          '<span class="type-desc">' + esc(t === 'falta'
            ? L.absenceKindsDescription(settings())
            : TYPE_DESCRIPTIONS[t]) + '</span>' +
          '</button>';
      }).join('') + '</div>',
      function (body, foot) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-choose]'), function (el) {
          el.addEventListener('click', function () {
            openNoteForm(null, el.dataset.choose);
          });
        });
        foot.querySelector('#choose-cancel').addEventListener('click', closeModal);
      },
      '<button type="button" class="btn secondary" id="choose-cancel">Cancelar</button>');
  }

  function openNoteForm(existing, presetType) {
    var period = viewPeriod();
    var draft = existing ? JSON.parse(JSON.stringify(existing)) : {
      id: null, type: presetType || 'digital',
      date: L.defaultDateForPeriod(period, todayISO()),
      endDate: '', time: '', moment: 'entrada', reason: '',
      absenceKind: 'abonada', absenceReason: '', atestadoPeriod: 'dia',
      startTime: '', endTime: '', note: '', resolved: false
    };
    if (!draft.endDate) draft.endDate = draft.date;
    if (!draft.reason) draft.reason = '';
    if (!draft.absenceKind) draft.absenceKind = 'abonada';
    if (!draft.absenceReason) draft.absenceReason = '';
    if (!draft.atestadoPeriod) draft.atestadoPeriod = 'dia';
    /* Um dia por padrão: intervalo só quando "Vários dias" está ligado.
       Editar anotação de vários dias já abre com o controle ligado. */
    draft.multiDay = !!(existing && L.allowsMultiDay(draft) &&
      draft.endDate && draft.endDate > draft.date);
    if (!L.allowsMultiDay(draft) && L.RANGE_TYPES[draft.type]) {
      draft.endDate = draft.date;
    }
    /* Declarado ANTES do openModal: o onMount grava o snapshot inicial
       aqui, e um `var initialSnapshot = null` depois do openModal rodava
       em seguida e apagava o snapshot — a confirmação de descarte nunca
       disparava (ciclo 2, R11). */
    var initialSnapshot = null;

    openModal(existing ? 'Editar registro' : L.TYPES[draft.type].label,
      '<p class="modal-subtitle" id="f-competence"></p>' +
      /* Trocar o tipo continua possível ao editar; numa anotação nova o
         tipo já veio da lista de escolha. */
      (existing
        ? '<div class="type-grid" id="f-types" role="group" aria-label="Tipo da anotação"></div>'
        : '') +
      '<div id="f-fields"></div>' +
      '<div class="quota-warnings" id="f-warnings" role="alert" hidden></div>' +
      '<div class="field"><label for="f-note">Observação (opcional)</label>' +
      '<input id="f-note" type="text" maxlength="500" placeholder="Ex.: entreguei a folha no RH"></div>',
      function (body, foot) {
        body.querySelector('#f-note').value = draft.note || '';
        if (existing) renderTypeGrid();
        renderFields();
        initialSnapshot = draftSnapshot();
        foot.querySelector('#f-cancel').addEventListener('click', requestCloseModal);
        foot.querySelector('#f-save').addEventListener('click', function () { saveNote(existing, draft); });
      },
      '<button type="button" class="btn secondary" id="f-cancel">Cancelar</button>' +
      '<button type="button" class="btn primary" id="f-save">' +
      (existing ? 'Salvar alterações' : 'Salvar') + '</button>');

    /* Formulário alterado pede confirmação ao descartar (Cancelar, ✕,
       toque fora, voltar); limpo fecha direto. */
    function draftSnapshot() {
      readFields();
      return JSON.stringify({
        type: draft.type, date: draft.date, endDate: draft.endDate,
        multiDay: !!draft.multiDay, time: draft.time, moment: draft.moment,
        reason: draft.reason || '',
        absenceKind: draft.absenceKind || '',
        absenceReason: draft.absenceReason || '',
        atestadoPeriod: draft.atestadoPeriod || '',
        startTime: draft.startTime, endTime: draft.endTime, note: draft.note
      });
    }
    modalCloseGuard = function () {
      if (initialSnapshot === null || draftSnapshot() === initialSnapshot) {
        return Promise.resolve(true);
      }
      return confirmDialog('Descartar anotação?',
        'Você alterou o formulário e ainda não salvou. Descartar as alterações?',
        'Descartar', 'Continuar editando');
    };

    function renderTypeGrid() {
      $('f-types').innerHTML = availableTypes(existing).map(function (t) {
        return '<button type="button" class="type-option' + (draft.type === t ? ' selected' : '') +
          '" data-type="' + t + '" aria-pressed="' + (draft.type === t) +
          '" style="--note-color:' + typeColorVar(t) + '">' +
          iconHTML(t) + '<span>' + esc(L.TYPES[t].label) + '</span>' +
          '<span class="check" aria-hidden="true">✓</span></button>';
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
        (type === 'date'
          ? '<div class="field-weekday" id="wd-' + id + '" aria-live="polite"></div>' : '') +
        '<div class="field-error" id="err-' + id + '" hidden></div></div>';
    }
    function multiDaySwitchHTML() {
      return '<div class="switch-row"><span class="lbl" id="f-multiday-lbl">Vários dias</span>' +
        '<label class="switch"><input type="checkbox" id="f-multiday" ' +
        'aria-labelledby="f-multiday-lbl"' + (draft.multiDay ? ' checked' : '') +
        '><span class="slider"></span></label></div>';
    }
    function dateShortcutsHTML() {
      /* Digital e hora extra são fato consumado: sem atalho "Amanhã". */
      var noFuture = draft.type === 'digital' || draft.type === 'hora_extra';
      return '<div class="date-shortcuts" role="group" aria-label="Atalhos de data">' +
        '<button type="button" data-shortcut="0">Hoje</button>' +
        '<button type="button" data-shortcut="-1">Ontem</button>' +
        (noFuture ? '' : '<button type="button" data-shortcut="1">Amanhã</button>') +
        '</div>';
    }
    function choiceChipsHTML(id, label, options, current) {
      return '<div class="choice-label" id="' + id + '-lbl">' + label + '</div>' +
        '<div class="choice-grid" role="group" aria-labelledby="' + id + '-lbl">' +
        options.map(function (o) {
          return '<button type="button" class="chip" data-choice="' + id +
            '" data-value="' + o.value + '" aria-pressed="' +
            (current === o.value) + '"' +
            (o.aria ? ' aria-label="' + esc(o.aria) + '"' : '') + '>' +
            esc(o.label) + '</button>';
        }).join('') + '</div>' +
        '<div class="field-error" id="err-' + id + '" hidden></div>';
    }

    function renderFields() {
      var html = '';
      if (draft.type === 'digital') {
        html = '<div class="field-row">' +
          fieldHTML('f-date', 'Data', 'date') +
          fieldHTML('f-time', 'Horário', 'time') + '</div>' +
          dateShortcutsHTML() +
          choiceChipsHTML('f-moment', 'Momento',
            Object.keys(L.MOMENTS).map(function (k) {
              return { value: k, label: MOMENT_SHORT[k], aria: L.MOMENTS[k] };
            }), draft.moment) +
          choiceChipsHTML('f-reason', 'Motivo (opcional)',
            L.REASON_ORDER.map(function (k) {
              return { value: k, label: L.REASONS[k] };
            }), draft.reason) +
          '<div class="hint">Toque de novo no motivo para desmarcar.</div>';
      } else if (L.RANGE_TYPES[draft.type]) {
        var head = '';
        if (draft.type === 'falta') {
          head = choiceChipsHTML('f-absence-kind', 'Tipo da falta',
            availableAbsenceKinds(existing).map(function (k) {
              return { value: k, label: L.ABSENCE_KINDS[k] };
            }), draft.absenceKind) +
            /* Saldo/disponibilidade em destaque no topo, óbvio na hora
               de anotar (v0.5.4): texto vem do updatePreview. */
            '<div class="balance-highlight" id="f-balance" aria-live="polite"></div>' +
            (draft.absenceKind === 'outra'
              ? '<div class="field"><label for="f-absence-reason">' +
                'Qual é o tipo dessa falta?</label>' +
                '<input id="f-absence-reason" type="text" maxlength="120" ' +
                'placeholder="Ex.: injustificada, doação de sangue…" ' +
                'aria-describedby="err-f-absence-reason">' +
                '<div class="field-error" id="err-f-absence-reason" hidden></div></div>'
              : '');
        } else if (draft.type === 'atestado') {
          head = choiceChipsHTML('f-atestado-period', 'Período',
            L.ATESTADO_PERIOD_ORDER.map(function (k) {
              return { value: k, label: L.ATESTADO_PERIODS[k] };
            }), draft.atestadoPeriod) +
            (draft.atestadoPeriod === 'faixa'
              ? '<div class="field-row">' +
                fieldHTML('f-start', 'Início', 'time') +
                fieldHTML('f-end', 'Fim', 'time') + '</div>' +
                '<div class="hint">Fim menor que o início conta como ' +
                'virada de noite (atestado noturno).</div>' +
                '<div class="total-preview" id="f-total" aria-live="polite"></div>'
              : '');
        }
        var canMulti = L.allowsMultiDay(draft);
        if (!canMulti) { draft.multiDay = false; draft.endDate = draft.date; }
        html = head + (draft.multiDay
          ? '<div class="field-row">' +
            fieldHTML('f-date', 'De', 'date') +
            fieldHTML('f-enddate', 'Até', 'date') + '</div>'
          : fieldHTML('f-date', 'Data', 'date')) +
          (canMulti ? multiDaySwitchHTML() :
            '<div class="hint">' + (draft.absenceKind === 'folga_aniversario'
              ? 'Folga aniversário é de um dia só — só uma por ano-calendário.'
              : 'Abonada é de um dia só — só pode haver 1 por vigência.') +
            '</div>') +
          dateShortcutsHTML() +
          (draft.multiDay
            ? '<div class="hint">Vários dias contam todos na vigência da data inicial.</div>' +
              '<div class="total-preview" id="f-days" aria-live="polite"></div>'
            : '');
      } else {
        html = fieldHTML('f-date', 'Data', 'date') + dateShortcutsHTML() +
          '<div class="field-row">' +
          fieldHTML('f-start', 'Início', 'time') +
          fieldHTML('f-end', 'Fim', 'time') + '</div>' +
          '<div class="hint">' + (draft.type === 'hora_extra'
            ? 'Registre o que já foi feito. '
            : 'Folga feita ou planejada. ') +
          'Fim menor que o início conta como virada de noite.</div>' +
          '<div class="total-preview" id="f-total" aria-live="polite"></div>';
      }
      if (draft.type !== 'falta') {
        html += '<div class="hint" id="f-balance" aria-live="polite"></div>';
      }
      $('f-fields').innerHTML = html;
      if ($('f-date')) $('f-date').value = draft.date || '';
      if ($('f-enddate')) $('f-enddate').value = draft.endDate || draft.date || '';
      if ($('f-time')) $('f-time').value = draft.time || '';
      if ($('f-absence-reason')) {
        $('f-absence-reason').value = draft.absenceReason || '';
        $('f-absence-reason').addEventListener('input', function () {
          clearError('f-absence-reason');
        });
      }
      if ($('f-start')) $('f-start').value = draft.startTime || '';
      if ($('f-end')) $('f-end').value = draft.endTime || '';
      ['f-date', 'f-enddate', 'f-start', 'f-end', 'f-time'].forEach(function (id) {
        if ($(id)) $(id).addEventListener('input', function () { clearError(id); updatePreview(); });
      });
      Array.prototype.forEach.call(
        document.querySelectorAll('#f-fields [data-choice]'), function (el) {
          el.addEventListener('click', function () {
            readFields();
            if (el.dataset.choice === 'f-moment') {
              draft.moment = el.dataset.value;
              clearError('f-moment');
            } else if (el.dataset.choice === 'f-absence-kind') {
              draft.absenceKind = el.dataset.value;
              clearError('f-absence-kind');
            } else if (el.dataset.choice === 'f-atestado-period') {
              draft.atestadoPeriod = el.dataset.value;
              clearError('f-atestado-period');
            } else {
              /* Motivo é opcional: tocar no escolhido desmarca. */
              draft.reason = draft.reason === el.dataset.value ? '' : el.dataset.value;
              clearError('f-reason');
            }
            renderFields();
          });
        });
      if ($('f-multiday')) $('f-multiday').addEventListener('change', function () {
        readFields();
        draft.multiDay = this.checked;
        if (draft.multiDay && (!draft.endDate || draft.endDate < draft.date)) {
          draft.endDate = draft.date;
        }
        if (!draft.multiDay) draft.endDate = draft.date;
        renderFields();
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
      var comp = $('f-competence');
      if (comp) {
        comp.textContent = L.isValidISO(draft.date)
          ? 'Competência ' +
            L.periodForDate(draft.date, settings().closingDay).label
          : '';
      }
      [['f-date', draft.date], ['f-enddate', draft.endDate]].forEach(function (pair) {
        var el = $('wd-' + pair[0]);
        if (el) {
          el.textContent = L.isValidISO(pair[1])
            ? L.weekdayLong(pair[1]) + ', ' + L.formatDateBR(pair[1]) : '';
        }
      });
      if ($('f-days')) {
        if (L.isValidISO(draft.date) && L.isValidISO(draft.endDate) && draft.endDate >= draft.date) {
          var d = L.noteDays(draft);
          $('f-days').textContent = 'Duração: ' + d + (d > 1 ? ' dias' : ' dia');
        } else $('f-days').textContent = '';
      }
      if ($('f-total')) {
        if (draft.startTime && draft.endTime && draft.startTime !== draft.endTime) {
          $('f-total').textContent = 'Duração: ' +
            L.formatMinutes(L.hoursMinutes(draft.startTime, draft.endTime)) +
            (L.crossesMidnight(draft.startTime, draft.endTime) ? ' (vira a noite)' : '');
        } else $('f-total').textContent = '';
      }
      /* Saldo/disponibilidade do subtipo em destaque no topo do
         formulário de Falta (logo abaixo do seletor de tipo), sem
         bloquear: situação na vigência da data escolhida + saldo do
         ano da cota. A própria anotação em edição não conta contra si.
         Folga/licença/outra: sem saldo, só registro. */
      var balance = $('f-balance');
      if (balance) {
        var s = settings();
        var kind = L.absenceKindOf(draft);
        if (draft.type === 'falta' &&
            (kind === 'abonada' || kind === 'justificada')) {
          var refNotes = state.notes.filter(function (n) {
            return !existing || n.id !== existing.id;
          });
          var refDate = (kind === 'abonada' && s.abonadaMode === 'intervalo')
            ? todayISO()
            : (L.isValidISO(draft.date) ? draft.date : todayISO());
          balance.textContent = L.typeAvailabilityDescription(
            'falta', refNotes, s, refDate, kind) || '';
        } else if (draft.type === 'falta' && kind === 'folga_aniversario') {
          balance.textContent = 'Um dia por ano-calendário.';
        } else if (draft.type === 'falta') {
          balance.textContent = 'Sem cota: é só registro no seu caderno.';
        } else if (draft.type === 'atestado') {
          balance.textContent = 'Não pedimos diagnóstico nem CID.';
        } else {
          balance.textContent = '';
        }
      }
      /* Alerta de cota ao escolher data/tipo/data final: avisa sem
         impedir salvar (a confirmação ao salvar continua). */
      var warnBox = $('f-warnings');
      var warnings = [];
      if (warnBox) {
        if (L.isValidISO(draft.date) && draft.type === 'falta') {
          warnings = L.noteWarnings(state.notes, settings(), {
            id: existing ? existing.id : null, type: draft.type,
            absenceKind: draft.absenceKind,
            date: draft.date,
            endDate: L.RANGE_TYPES[draft.type] ? draft.endDate : draft.date
          });
        }
        warnBox.hidden = !warnings.length;
        warnBox.innerHTML = warnings.map(function (w) {
          return '<p>⚠ ' + esc(w) + ' Você ainda pode salvar.</p>';
        }).join('');
      }
      var saveBtn = $('f-save');
      if (saveBtn) {
        saveBtn.textContent = warnings.length && !existing
          ? 'Salvar mesmo assim'
          : existing ? 'Salvar alterações' : 'Salvar';
      }
    }

    function readFields() {
      if ($('f-date')) draft.date = $('f-date').value;
      if ($('f-enddate')) draft.endDate = $('f-enddate').value;
      else if (L.RANGE_TYPES[draft.type] && !draft.multiDay) draft.endDate = draft.date;
      if ($('f-time')) draft.time = $('f-time').value;
      if ($('f-start')) draft.startTime = $('f-start').value;
      if ($('f-end')) draft.endTime = $('f-end').value;
      if ($('f-absence-reason')) {
        draft.absenceReason = $('f-absence-reason').value.trim();
      }
      if ($('f-note')) draft.note = $('f-note').value.trim();
    }
    draft._read = readFields;
    draft._showErrors = function (errors) {
      var map = { date: 'f-date', endDate: 'f-enddate', time: 'f-time',
                  moment: 'f-moment', reason: 'f-reason',
                  absenceKind: 'f-absence-kind',
                  absenceReason: 'f-absence-reason',
                  atestadoPeriod: 'f-atestado-period',
                  startTime: 'f-start', endTime: 'f-end' };
      var first = null;
      Object.keys(errors).forEach(function (key) {
        var id = map[key];
        if (!id || !$(id) && !$('err-' + id)) return;
        if ($(id)) $(id).setAttribute('aria-invalid', 'true');
        var err = $('err-' + id);
        if (err) { err.textContent = errors[key]; err.hidden = false; }
        if (!first) first = $(id) ||
          document.querySelector('[data-choice="' + id + '"]');
      });
      if (first) first.focus({ preventScroll: false });
    };
  }

  function saveNote(existing, draft) {
    draft._read();
    var s = settings();
    var errors = L.validateNote(draft, todayISO());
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
      reason: draft.type === 'digital' ? (draft.reason || '') : '',
      absenceKind: draft.type === 'falta' ? draft.absenceKind : '',
      absenceReason: draft.type === 'falta' && draft.absenceKind === 'outra'
        ? (draft.absenceReason || '') : '',
      atestadoPeriod: draft.type === 'atestado'
        ? (draft.atestadoPeriod || 'dia') : '',
      startTime: (draft.type === 'hora_extra' ||
                  draft.type === 'hora_compensada' ||
                  (draft.type === 'atestado' &&
                   draft.atestadoPeriod === 'faixa'))
        ? (draft.startTime || '') : '',
      endTime: (draft.type === 'hora_extra' ||
                draft.type === 'hora_compensada' ||
                (draft.type === 'atestado' &&
                 draft.atestadoPeriod === 'faixa'))
        ? (draft.endTime || '') : '',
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
      closeModal(); render(); showView('anotacoes'); haptic('success');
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
    /* O texto copiado/compartilhado é exatamente o de sempre; só a
       apresentação na tela ganha hierarquia (R12). */
    var text = L.summaryText(period, periodNotes, state.notes, s, todayISO());
    var pending = periodNotes.filter(function (n) { return !n.resolved; }).length;

    var html = '<div class="summary-head"><strong>Resumo da vigência — ' +
      esc(period.label) + '</strong><br>' + L.formatDateBR(period.start) +
      ' a ' + L.formatDateBR(period.end) + ' (fecha dia ' +
      L.formatDateShort(period.end) + ')<br>Pendentes: ' + pending + ' de ' +
      periodNotes.length + ' anotações</div>';
    var anySection = false;
    L.TYPE_ORDER.forEach(function (type) {
      var items = periodNotes.filter(function (n) { return n.type === type; })
        .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      if (!items.length) return;
      anySection = true;
      var extra = '';
      if (type === 'hora_extra' || type === 'hora_compensada') {
        extra = ' — total ' + L.formatMinutes(items.reduce(function (sum, n) {
          return sum + L.hoursMinutes(n.startTime, n.endTime);
        }, 0));
      } else if (L.RANGE_TYPES[type]) {
        var days = items.reduce(function (sum, n) { return sum + L.noteDays(n); }, 0);
        extra = ' — ' + days + (days > 1 ? ' dias' : ' dia');
      }
      html += '<section class="summary-section" style="--note-color:' +
        typeColorVar(type) + '"><h3>' + iconHTML(type) +
        esc(L.TYPES[type].label) + ' (' + items.length + ')' + esc(extra) + '</h3>' +
        items.map(function (n) {
          return '<div class="summary-line"><span>' + esc(noteDetail(n)) + '</span>' +
            (n.note ? '<span class="obs">' + esc(n.note) + '</span>' : '') +
            '<span class="pill ' + (n.resolved ? 'resolved' : 'pending') + '">' +
            (n.resolved ? 'Resolvida' : 'Pendente') + '</span></div>';
        }).join('') + '</section>';
    });
    if (!anySection) {
      html += '<p class="summary-empty">Nenhuma anotação nesta vigência ainda.</p>';
    }
    html += '<section class="summary-saldos"><h3>Saldos</h3>' +
      L.saldoLines(period, state.notes, s, todayISO()).map(function (l) {
        return '<p>' + esc(l) + '</p>';
      }).join('') + '</section>';

    openModal('Resumo da vigência', html,
      function (body, foot) {
        foot.querySelector('#sum-copy').addEventListener('click', function () {
          if (Bridge) nativeCall('copyText', text);
          else if (navigator.clipboard) navigator.clipboard.writeText(text);
          toast('Resumo copiado ✔');
        });
        foot.querySelector('#sum-share').addEventListener('click', function () {
          if (Bridge && typeof Bridge.shareText === 'function') {
            nativeCall('shareText', text, 'Resumo do ponto — ' + period.label);
          } else if (navigator.share) {
            navigator.share({ title: 'Resumo do ponto', text: text }).catch(function () {});
          } else {
            if (navigator.clipboard) navigator.clipboard.writeText(text);
            toast('Compartilhamento indisponível aqui — resumo copiado ✔');
          }
        });
      },
      '<button type="button" class="btn secondary" id="sum-copy">Copiar texto</button>' +
      '<button type="button" class="btn primary" id="sum-share">Compartilhar</button>');
  }

  function openDocs() {
    openModal('Documentos',
      '<p class="modal-subtitle">Para imprimir e preencher à mão</p>' +
      DOCS.map(function (d, i) {
        return '<div class="doc"><div class="doc-name">' + esc(d.name) + '</div>' +
          '<div class="doc-sub">PDF em branco</div><div class="doc-actions">' +
          '<button type="button" data-doc="open" data-i="' + i + '">Abrir</button>' +
          '<button type="button" class="alt doc-more" data-doc="menu" data-i="' + i +
          '" aria-haspopup="dialog" aria-label="Mais ações para ' +
          esc(d.name) + '">⋯</button>' +
          '</div></div>';
      }).join(''),
      function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-doc]'), function (el) {
          el.addEventListener('click', function () {
            var doc = DOCS[+el.dataset.i];
            if (!Bridge) { toast('Disponível no app instalado'); return; }
            var act = el.dataset.doc;
            if (act === 'menu') { openDocMenu(doc); return; }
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

  /* Ações secundárias do documento recolhidas (auditoria v0.6.0,
     item 9): mesmo padrão do menu ⋯ do card de anotação. */
  function openDocMenu(doc) {
    openModal(doc.name,
      '<div class="menu-list" role="menu">' +
      '<button type="button" class="menu-item" data-docmenu="print" role="menuitem">Imprimir</button>' +
      '<button type="button" class="menu-item" data-docmenu="share" role="menuitem">Compartilhar</button>' +
      '<button type="button" class="menu-item" data-docmenu="save" role="menuitem">Salvar cópia</button>' +
      '</div>',
      function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('[data-docmenu]'), function (el) {
          el.addEventListener('click', function () {
            closeModal();
            if (!Bridge) { toast('Disponível no app instalado'); return; }
            var act = el.dataset.docmenu;
            if (act === 'print') {
              if (typeof Bridge.printPdf === 'function') nativeCall('printPdf', doc.file, doc.name);
              else nativeCall('openPdf', doc.file, doc.name);
            }
            else if (act === 'share') nativeCall('sharePdf', doc.file, doc.name);
            else nativeCall('savePdf', doc.file);
          });
        });
      });
  }

  /* ---------------- ajustes (página única com seções) ---------------- */
  var settingsOpen = false;
  var draftSettings = null;
  var draftSnapshot = '';
  var baselineYear = null;
  var firstRun = false;

  function openSettings(isFirstRun) {
    firstRun = !!isFirstRun;
    draftSettings = JSON.parse(JSON.stringify(settings()));
    draftSnapshot = JSON.stringify(draftSettings);
    baselineYear = L.periodForDate(todayISO(), draftSettings.closingDay).year;
    $('settings-page').hidden = false;
    settingsOpen = true;
    settingsFootVisible = false;
    document.body.classList.toggle('first-run', firstRun);
    document.body.classList.toggle('settings-open', !firstRun);
    $('settings-title').textContent = firstRun ? 'Vamos ajustar seu ponto' : 'Ajustes';
    $('settings-back').style.visibility = firstRun ? 'hidden' : 'visible';
    Array.prototype.forEach.call(
      document.querySelectorAll('#bottom-nav [data-nav]'), function (el) {
        if (el.dataset.nav === 'ajustes') el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      });
    syncNavSpace();
    renderSettings();
    $('settings-body').scrollTop = 0;
  }
  function closeSettings(revertTheme) {
    $('settings-page').hidden = true;
    settingsOpen = false;
    settingsFootVisible = false;
    document.body.classList.remove('first-run');
    document.body.classList.remove('settings-open');
    document.body.classList.remove('settings-dirty');
    if (revertTheme) applyTheme(settings().theme);
    showView(currentView);
  }
  function settingsDirty() {
    if (!draftSettings) return false;
    readSettingsForm();
    return L.settingsChanged(JSON.parse(draftSnapshot), draftSettings);
  }
  /* Barra Cancelar/Salvar só com alteração de verdade: sem mexer (ou
     desfazendo de volta ao salvo) ela some e o conteúdo usa o
     espaço; primeiro acesso sempre mostra o "Começar" (não há estado
     salvo). A fusão com a navegação (body.settings-dirty) só vale
     com a barra presente. */
  var settingsFootVisible = false;
  function syncSettingsFoot() {
    var foot = $('settings-foot');
    if (!foot || !settingsOpen) return;
    var show = firstRun || settingsDirty();
    document.body.classList.toggle('settings-dirty', show && !firstRun);
    if (show === settingsFootVisible) { foot.hidden = !show; return; }
    settingsFootVisible = show;
    foot.hidden = !show;
    if (show) {
      foot.classList.remove('foot-enter');
      void foot.offsetWidth; /* reinicia a animação de entrada */
      foot.classList.add('foot-enter');
    }
  }
  function requestCloseSettings(onClosed) {
    if (firstRun) return;
    if (!settingsDirty()) {
      closeSettings(true);
      if (onClosed) onClosed();
      return;
    }
    confirmDialog('Descartar alterações?',
      'Você alterou os ajustes e ainda não salvou. ' +
      'Se sair agora, as alterações (incluindo o tema em prévia) serão descartadas.',
      'Descartar', 'Continuar editando').then(function (discard) {
      if (discard) {
        closeSettings(true);
        if (onClosed) onClosed();
      }
    });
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
      html += '<div class="welcome">' +
        'Você pode mudar depois em Ajustes. Já vem com fechamento dia 17 ' +
        '(ciclo de 18 a 17), vínculo efetivo, 6 abonadas e 6 faltas ' +
        'justificadas por ano (2026 já zerado). Ajuste se precisar, escolha ' +
        'um tema e toque em <strong>Começar</strong>. ' +
        'Seus dados ficam só neste aparelho, sem internet.</div>';
    }

    html += '<section class="settings-section"><h3>Vínculo</h3>' +
      '<p>O perfil preenche os controles de falta abaixo; você pode ajustar cada campo depois. ' +
      'Vínculo atual: <strong>' + esc(profileLabel) + '</strong>.</p>' +
      '<div class="radio-row">' +
      '<button type="button" class="radio-option' + (d.profile === 'efetivo' ? ' selected' : '') + '" data-profile="efetivo" aria-pressed="' + (d.profile === 'efetivo') + '">' +
      'Efetivo<small>Justificadas + abonada anual</small></button>' +
      '<button type="button" class="radio-option' + (d.profile === 'temporario' ? ' selected' : '') + '" data-profile="temporario" aria-pressed="' + (d.profile === 'temporario') + '">' +
      'Temporário / processo seletivo<small>Sem justificadas; abonada por intervalo</small></button>' +
      '</div></section>';

    html += '<section class="settings-section"><h3>Vigência do ponto</h3>' +
      '<div class="field field-short"><label for="cfg-closing">Dia do mês em que o ponto fecha (1–31)</label>' +
      '<input id="cfg-closing" type="number" min="1" max="31" inputmode="numeric" value="' + d.closingDay + '">' +
      '<div class="hint">A vigência vai do dia seguinte ao fechamento anterior até o fechamento do mês. ' +
      'Em meses curtos, fecha no último dia (ex.: fechamento 31 em fevereiro fecha dia 28/29).</div></div></section>';

    html += '<section class="settings-section"><h3>Faltas justificadas</h3>' +
      '<div class="switch-row"><span class="lbl" id="cfg-just-lbl">Tenho direito a faltas justificadas</span>' +
      '<label class="switch"><input type="checkbox" id="cfg-just-enabled" aria-labelledby="cfg-just-lbl"' +
      (d.justEnabled ? ' checked' : '') + '><span class="slider"></span></label></div>' +
      '<p>Só servidores efetivos têm faltas justificadas. Desligado, o card e o tipo somem ' +
      'das novas anotações (as antigas continuam visíveis).</p>' +
      (d.justEnabled
        ? '<div class="field field-short"><label for="cfg-just-quota">Cota de faltas justificadas por ano</label>' +
          '<input id="cfg-just-quota" type="number" min="0" inputmode="numeric" value="' + d.justQuota + '"></div>'
        : '') +
      '</section>';

    html += '<section class="settings-section"><h3>Abonadas</h3>' +
      '<div class="radio-row">' +
      '<button type="button" class="radio-option' + (d.abonadaMode === 'anual' ? ' selected' : '') + '" data-abmode="anual" aria-pressed="' + (d.abonadaMode === 'anual') + '">' +
      'Cota anual<small>Ex.: 6/ano, máx. 1/vigência</small></button>' +
      '<button type="button" class="radio-option' + (d.abonadaMode === 'intervalo' ? ' selected' : '') + '" data-abmode="intervalo" aria-pressed="' + (d.abonadaMode === 'intervalo') + '">' +
      'Por intervalo<small>1 a cada N meses do gozo</small></button>' +
      '</div>';
    if (d.abonadaMode === 'anual') {
      html += '<div class="field-row">' +
        '<div class="field"><label for="cfg-ab-quota">Abonadas por ano</label>' +
        '<input id="cfg-ab-quota" type="number" min="0" inputmode="numeric" value="' + d.abonadaQuota + '"></div>' +
        '<div class="field"><label for="cfg-ab-max">Máximo por vigência</label>' +
        '<input id="cfg-ab-max" type="number" min="0" inputmode="numeric" value="' + d.abonadaMaxPerPeriod + '"></div>' +
        '</div><p>O ano da cota é o ano do mês de fechamento da vigência ' +
        '(a vigência de janeiro/2027 já usa a cota de 2027). Passar do limite só gera aviso, não bloqueia.</p>';
    } else {
      html += '<div class="field field-short"><label for="cfg-interval-months">Uma abonada a cada quantos meses?</label>' +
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

    html += '<section class="settings-section"><h3>Cotas e saldo inicial</h3>' +
      '<p>Quantidade já usada antes de começar a anotar aqui, para o saldo do ano ficar certo.</p>' +
      '<div class="field field-short"><label for="cfg-base-year">Ano do ajuste</label>' +
      '<input id="cfg-base-year" type="number" inputmode="numeric" value="' + baselineYear + '"></div>' +
      '<div class="field-row">' +
      '<div class="field"><label for="cfg-base-abonada">Abonadas já usadas em ' + baselineYear + '</label>' +
      '<input id="cfg-base-abonada" type="number" min="0" inputmode="numeric" value="' +
      (d.baselines.abonada[baselineYear] || 0) + '"></div>' +
      (d.justEnabled
        ? '<div class="field"><label for="cfg-base-justificada">Justificadas já usadas em ' + baselineYear + '</label>' +
          '<input id="cfg-base-justificada" type="number" min="0" inputmode="numeric" value="' +
          (d.baselines.justificada[baselineYear] || 0) + '"></div>'
        : '') +
      '</div></section>';

    /* Tema depois do essencial (perfil/fechamento/faltas/abonadas). */
    html += '<section class="settings-section"><h3>Tema</h3>' +
      '<p>Toque num tema para ver a <strong>prévia</strong> na hora, no app inteiro. ' +
      'É só prévia: o tema só fica de vez ao tocar em <strong>' +
      (firstRun ? 'Começar' : 'Salvar ajustes') +
      '</strong>; se cancelar ou voltar sem salvar, o tema anterior volta. ' +
      'Inclui os temas <strong>Liquid Glass</strong> de vidro translúcido ' +
      'inspirados no design atual da Apple.</p>' +
      '<div class="theme-grid" role="group" aria-label="Escolher tema">' +
      L.THEMES.map(function (t) {
        return '<button type="button" class="theme-option' + (d.theme === t.id ? ' selected' : '') +
          '" data-theme="' + t.id + '" aria-pressed="' + (d.theme === t.id) + '">' +
          '<span class="theme-swatches" aria-hidden="true">' +
          t.swatches.map(function (c) {
            return '<span style="background:' + c + '"></span>';
          }).join('') + '</span>' +
          '<span class="check" aria-hidden="true">✓</span>' +
          '<span class="theme-name">' + esc(t.label) + '</span>' +
          '<span class="theme-desc">' + esc(t.description) + '</span></button>';
      }).join('') + '</div></section>';


    var preImport = loadPreImportSnapshot();
    html += '<section class="settings-section"><h3>Backup</h3>' +
      '<p><strong>Os dados ficam só neste aparelho</strong> — o app não usa internet. ' +
      'Guarde o arquivo fora do celular; ao trocar de aparelho ' +
      '(Android ou iPhone), instale o app e importe o arquivo: o formato é o mesmo.</p>' +
      '<p><strong>Último backup:</strong> ' +
      (state.lastBackupAt ? esc(formatDateTimeBR(state.lastBackupAt)) : 'nunca') + '</p>' +
      '<div class="settings-actions">' +
      '<button type="button" class="btn secondary" id="cfg-export">Exportar</button>' +
      '<button type="button" class="btn secondary" id="cfg-import">Importar</button>' +
      (preImport
        ? '<button type="button" class="btn secondary" id="cfg-restore">' +
          'Restaurar cópia de antes da última importação' +
          (preImport.savedAt ? ' (' + esc(formatDateTimeBR(preImport.savedAt)) + ')' : '') +
          '</button>'
        : '') +
      '</div>' +
      (preImport
        ? '<p>A cópia de antes da importação fica guardada separada e não é ' +
          'sobrescrita pelos salvamentos do dia a dia.</p>'
        : '<p>Cópia de antes da importação: aparece aqui depois de importar, ' +
          'para restaurar.</p>') +
      '</section>';

    /* Sobre: só leitura, fora do rascunho (nada aqui é editável, então
       salvar/cancelar/sair não mudam). Não aparece no primeiro acesso
       para não alongar o fluxo até o "Começar". */
    if (!firstRun) {
      html += '<section class="settings-section about"><h3>Sobre</h3>' +
        '<div class="about-id">' +
        '<img src="splash.png" alt="Ícone do Anotações do Ponto: relógio com órbita turquesa e marca de confirmação laranja" width="64" height="64">' +
        '<div><p class="about-name">Anotações do Ponto</p>' +
        '<p class="about-tagline">Caderno pessoal offline para anotações do ponto eletrônico.</p>' +
        '<p class="about-version">Versão ' + esc(L.APP_VERSION) +
        ' (build ' + esc(L.APP_VERSION_CODE) + ')</p></div></div>' +
        '<div class="about-contact">' +
        '<p class="about-dev">Desenvolvido por <strong>' +
        esc(L.DEVELOPER_NAME) + '</strong></p>' +
        '<a class="about-email" href="' + esc(L.DEVELOPER_MAILTO) + '"' +
        ' aria-label="Enviar e-mail para ' + esc(L.DEVELOPER_NAME) +
        ' em ' + esc(L.DEVELOPER_EMAIL) + '">' +
        esc(L.DEVELOPER_EMAIL) + '</a></div>' +
        L.ABOUT_DISCLAIMER.map(function (txt) {
          return '<p>' + esc(txt) + '</p>';
        }).join('') +
        '</section>';
    }

    $('settings-body').innerHTML = html;
    $('settings-foot').innerHTML =
      (firstRun ? '' : '<button type="button" class="btn secondary" id="cfg-cancel">Cancelar</button>') +
      '<button type="button" class="btn primary" id="cfg-save">' +
      (firstRun ? 'Começar' : 'Salvar ajustes') + '</button>';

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
      var wantEnabled = justToggle.checked;
      readSettingsForm();
      var res = L.requestJustEnabled(draftSettings, wantEnabled);
      draftSettings = res.settings;
      renderSettings();
      if (!res.needsConfirm) return;
      /* Temporário tentando ligar a justificada: nada foi aplicado.
         Pergunta se quer mudar para efetivo; confirmando, muda tudo
         como se tivesse selecionado o vínculo efetivo. */
      confirmDialog('Mudar para servidor efetivo?',
        'Falta justificada é só para servidores efetivos — no vínculo ' +
        'temporário / processo seletivo ela não existe.\n\n' +
        'Quer mudar o vínculo para efetivo? A falta justificada é ' +
        'ativada junto e a abonada volta a ser por cota anual, como ao ' +
        'selecionar "Efetivo" acima. Se manter temporário, nada muda.',
        'Mudar para efetivo', 'Manter temporário').then(function (ok) {
        if (!ok) return;
        draftSettings = L.applyPreset(draftSettings, 'efetivo');
        renderSettings();
      });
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
      function proceed() {
        if (Bridge) nativeCall('importBackup');
        else toast('Importação disponível no app instalado');
      }
      /* Rascunho sujo: importar substitui tudo, então confirma antes. */
      if (!firstRun && settingsDirty()) {
        confirmDialog('Importar com alterações não salvas?',
          'Você alterou os ajustes e ainda não salvou. Se importar um ' +
          'backup, as anotações e ajustes atuais serão substituídas e ' +
          'este rascunho será descartado.',
          'Continuar para importar', 'Voltar').then(function (ok) {
          if (ok) proceed();
        });
      } else proceed();
    });
    if ($('cfg-restore')) $('cfg-restore').addEventListener('click', restorePreImport);
    if ($('cfg-cancel')) $('cfg-cancel').addEventListener('click', requestCloseSettings);
    $('cfg-save').addEventListener('click', function () {
      readSettingsForm();
      state.settings = L.sanitizeSettings(draftSettings);
      draftSnapshot = JSON.stringify(draftSettings);
      state.onboarded = true;
      saveState();
      applyTheme(state.settings.theme);
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings(false);
      render(); haptic('success');
      toast(firstRun ? 'Pronto! Bom uso ✔' : 'Ajustes salvos ✔');
      firstRun = false;
    });

    /* Digitar/mexer em qualquer campo revela (ou esconde, ao desfazer)
       a barra na hora. oninput/onchange como propriedade: substituem
       a cada render, sem acumular listener no corpo persistente. */
    $('settings-body').oninput = syncSettingsFoot;
    $('settings-body').onchange = syncSettingsFoot;
    syncSettingsFoot();
  }

  function formatDateTimeBR(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso || '';
    return L.pad(d.getDate()) + '/' + L.pad(d.getMonth() + 1) + '/' +
      d.getFullYear() + ' às ' + L.pad(d.getHours()) + ':' + L.pad(d.getMinutes());
  }

  /* Cópia dedicada de antes da importação (arquivo próprio na ponte
     nativa; salvamentos comuns nunca a sobrescrevem). */
  function loadPreImportSnapshot() {
    var text = null;
    if (Bridge && typeof Bridge.loadPreImportSnapshot === 'function') {
      text = nativeCall('loadPreImportSnapshot');
    } else {
      try { text = localStorage.getItem('anotacoes-ponto-pre-import'); } catch (e) {}
    }
    return L.parsePreImportSnapshot(text);
  }
  function savePreImportSnapshot() {
    var text = L.makePreImportSnapshot(state, new Date().toISOString());
    if (Bridge && typeof Bridge.savePreImportSnapshot === 'function') {
      return nativeCall('savePreImportSnapshot', text) === true;
    }
    if (Bridge) return false; /* ponte antiga sem a cópia dedicada: não importa */
    try {
      localStorage.setItem('anotacoes-ponto-pre-import', text);
      return true;
    } catch (e) { return false; }
  }
  function restorePreImport() {
    var snapshot = loadPreImportSnapshot();
    if (!snapshot) { toast('Não há cópia de antes de importação neste aparelho'); return; }
    confirmDialog('Restaurar cópia anterior?',
      'Isso substitui as anotações e ajustes atuais pela cópia guardada ' +
      'antes da última importação' +
      (snapshot.savedAt ? ' (' + formatDateTimeBR(snapshot.savedAt) + ')' : '') +
      ' (' + L.plural(snapshot.state.notes.length, 'anotação', 'anotações') + ').',
      'Restaurar').then(function (ok) {
      if (!ok) return;
      /* Último backup é do aparelho: restaurar não o reverte. */
      state = L.withDeviceMeta(state, snapshot.state);
      saveState();
      applyTheme(state.settings.theme);
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings(false); render(); haptic('success');
      toast('Cópia anterior restaurada ✔');
    });
  }

  function exportBackup() {
    /* lastBackupAt fica só no aparelho, fora do arquivo exportado. */
    var payload = JSON.stringify(
      L.buildBackupPayload(state, new Date().toISOString()), null, 2);
    var name = 'anotacoes-do-ponto-backup-' + todayISO() + '.json';
    if (Bridge) nativeCall('exportBackup', payload, name);
    else {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
      a.download = name;
      a.click();
      window.__onExportDone(true);
    }
  }

  /* callbacks da ponte nativa */
  window.__onImport = function (text) {
    var raw = null;
    try { raw = JSON.parse(text); } catch (e) { raw = null; }
    var result = L.validateBackup(raw);
    if (!result.ok) {
      haptic('warning');
      openModal('Importar backup',
        '<div class="panel pending-card"><strong>Arquivo não importado</strong>' +
        '<p>' + esc(result.error) + '</p></div>',
        function (body, foot) {
          foot.querySelector('#imp-again').addEventListener('click', function () {
            closeModal();
            if (Bridge) nativeCall('importBackup');
            else toast('Importação disponível no app instalado');
          });
          foot.querySelector('#imp-back').addEventListener('click', closeModal);
        },
        '<button type="button" class="btn secondary" id="imp-back">Voltar</button>' +
        '<button type="button" class="btn primary" id="imp-again">Escolher outro arquivo</button>');
      return;
    }
    var exported = raw && L.isValidDateTime(raw.exportedAt)
      ? formatDateTimeBR(raw.exportedAt) : '';
    openModal('Importar backup',
      '<div class="panel"><strong>Arquivo válido</strong>' +
      '<p>' + L.plural(result.state.notes.length, 'anotação', 'anotações') +
      (exported ? '<br>Exportado em ' + esc(exported) : '') + '</p></div>' +
      '<div class="panel pending-card" style="margin-top:var(--gap)">' +
      '<strong>Os dados atuais serão substituídos</strong>' +
      '<p>Antes disso, o app guarda uma cópia separada do estado atual, ' +
      'restaurável em Ajustes → Backup.</p></div>',
      function (body, foot) {
        foot.querySelector('#imp-cancel').addEventListener('click', closeModal);
        foot.querySelector('#imp-confirm').addEventListener('click', function () {
          /* Se a cópia dedicada falhar, não importa nada. */
          if (!savePreImportSnapshot()) {
            closeModal();
            toast('Não consegui guardar a cópia de segurança. Nada foi importado.');
            haptic('warning');
            return;
          }
          /* Importar não altera a data do último backup deste aparelho. */
          state = L.withDeviceMeta(state, result.state);
          saveState();
          applyTheme(state.settings.theme);
          viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
          closeModal();
          if (settingsOpen) closeSettings(false);
          render(); showView('inicio'); haptic('success');
          toast('Backup importado ✔');
        });
      },
      '<button type="button" class="btn secondary" id="imp-cancel">Cancelar</button>' +
      '<button type="button" class="btn primary" id="imp-confirm">Substituir dados</button>');
  };
  window.__onImportError = function (msg) { toast(msg || 'Não consegui ler o arquivo'); };
  window.__onExportDone = function (ok) {
    if (ok) {
      state.lastBackupAt = new Date().toISOString();
      saveState();
      if (settingsOpen) renderSettings();
    }
    toast(ok ? 'Backup exportado ✔' : 'Exportação cancelada');
  };
  window.__onPdfSaved = function (ok) {
    toast(ok ? 'Cópia salva ✔' : 'Salvar cancelado');
  };

  /* botão Voltar (Android): menu de filtro > confirmação > modal >
     ajustes > Início */
  window.__handleBack = function () {
    if (openFilterMenu) { closeFilterMenu(true); return true; }
    if (confirmOverlayOpen()) {
      var noBtn = document.querySelector('[data-confirm-overlay="1"] [data-act="no"]');
      if (noBtn) noBtn.click();
      return true;
    }
    if (modalOpen) { requestCloseModal(); return true; }
    if (settingsOpen && !firstRun) { requestCloseSettings(); return true; }
    if (currentView !== 'inicio') { showView('inicio'); return true; }
    return false;
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') window.__handleBack();
  });

  /* ---------------- navegação e busca ---------------- */
  function shiftPeriod(delta) {
    viewPeriodKey = L.shiftPeriodKey(viewPeriodKey, delta); render();
  }
  /* Roda seletora de mês (v0.4.1, protótipo aprovado pelo dono):
     tocar no mês do topo abre a roda centralizada sem contorno —
     selecionado maior no centro, vizinhos encolhendo e apagando dos
     dois lados, escala/opacidade dinâmicas durante a rolagem e snap
     no mês central ao parar. Começa em janeiro/2027 (nada de
     passado) e vai 5 anos à frente; vigência anterior continua
     alcançável só pelas setas ‹ › — se a exibida for anterior, a
     roda abre centrada em jan/2027. Confirmar troca a vigência no
     app inteiro; Cancelar/X/toque fora/voltar fecham sem trocar.
     Material por tema pelo modal existente (vidro translúcido com
     blur, opacos opacos, degradê via tokens, Corinthians
     monocromático pela banda em --accent-soft). */
  var MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun',
                      'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function wheelRangeLabel(o) {
    var a = L.parseISO(o.start), b = L.parseISO(o.end);
    return a.d + ' de ' + MONTHS_SHORT[a.m - 1] + ' de ' + a.y +
      ' a ' + b.d + ' de ' + MONTHS_SHORT[b.m - 1] + ' de ' + b.y;
  }
  function openMonthPicker() {
    var s = settings();
    var currentKey = L.periodForDate(todayISO(), s.closingDay).key;
    var opts = L.monthWheelOptions(viewPeriodKey, currentKey, s.closingDay);
    var initial = 0;
    opts.forEach(function (o, i) { if (o.isViewed) initial = i; });
    var html = '<p class="modal-subtitle wheel-hint">Role para escolher a vigência</p>' +
      '<div class="month-wheel-wrap">' +
      '<div class="month-wheel-band" aria-hidden="true"></div>' +
      '<div class="month-wheel" id="month-wheel" role="listbox" tabindex="0" ' +
      'aria-label="Mês de referência. Role ou use as setas para escolher a vigência.">' +
      opts.map(function (o, i) {
        return '<div class="month-wheel-item" role="option" id="month-opt-' + i +
          '" data-index="' + i + '" data-month="' + o.key +
          '" aria-selected="' + (i === initial) + '" aria-label="' +
          esc(capitalize(L.MONTHS[o.month - 1]) + ' de ' + o.year) +
          ', vigência de ' + esc(wheelRangeLabel(o)) +
          (o.isCurrent ? ', vigência atual' : '') +
          (o.isViewed ? ', exibida agora' : '') + '">' +
          '<span class="mw-name">' +
          esc(capitalize(L.MONTHS[o.month - 1]) + ' de ' + o.year) +
          (o.isCurrent ? ' <span class="mw-tag">atual</span>' : '') +
          '</span>' +
          '<span class="mw-range">' + esc(wheelRangeLabel(o)) + '</span>' +
          '</div>';
      }).join('') + '</div></div>';
    openModal('Mês de referência', html, function (body, foot) {
      var wheel = body.querySelector('#month-wheel');
      var items = Array.prototype.slice.call(
        wheel.querySelectorAll('.month-wheel-item'));
      var itemH = items[0].offsetHeight || 58;
      var selected = initial;
      var reduced = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      function paint() {
        var center = wheel.scrollTop / itemH;
        items.forEach(function (el, i) {
          var st = L.wheelItemStyle(i - center);
          var name = el.querySelector('.mw-name');
          name.style.fontSize = st.fontSize + 'px';
          name.style.fontWeight = st.weight;
          el.style.opacity = st.opacity;
          el.style.transform = 'rotateX(' + st.tilt + 'deg)';
          el.classList.toggle('centered', i === selected);
        });
        wheel.setAttribute('aria-activedescendant', 'month-opt-' + selected);
      }
      function syncSelected() {
        var idx = Math.max(0, Math.min(items.length - 1,
          Math.round(wheel.scrollTop / itemH)));
        if (idx !== selected) {
          selected = idx;
          items.forEach(function (el, i) {
            el.setAttribute('aria-selected', i === selected);
          });
        }
        paint();
      }
      function goTo(idx, smooth) {
        idx = Math.max(0, Math.min(items.length - 1, idx));
        wheel.scrollTo({
          top: idx * itemH,
          behavior: smooth && !reduced ? 'smooth' : 'auto'
        });
        selected = idx;
        items.forEach(function (el, i) {
          el.setAttribute('aria-selected', i === selected);
        });
        paint();
      }
      var raf = 0;
      wheel.addEventListener('scroll', function () {
        if (raf) return;
        raf = requestAnimationFrame(function () { raf = 0; syncSelected(); });
      }, { passive: true });
      items.forEach(function (el, i) {
        el.addEventListener('click', function () {
          /* Tocar num vizinho rola até ele; tocar no central confirma. */
          if (i === selected &&
              Math.abs(wheel.scrollTop - i * itemH) < 2) confirmPick();
          else goTo(i, true);
        });
      });
      function confirmPick() {
        viewPeriodKey = opts[selected].key;
        closeModal();
        render();
        haptic('light');
      }
      wheel.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault(); goTo(selected + 1, true);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault(); goTo(selected - 1, true);
        } else if (e.key === 'Home') {
          e.preventDefault(); goTo(0, true);
        } else if (e.key === 'End') {
          e.preventDefault(); goTo(items.length - 1, true);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault(); confirmPick();
        }
        /* Escape cai no handler global (voltar): fecha sem trocar. */
      });
      foot.querySelector('#wheel-cancel')
        .addEventListener('click', closeModal);
      foot.querySelector('#wheel-confirm')
        .addEventListener('click', confirmPick);
      goTo(initial, false);
      wheel.focus({ preventScroll: true });
    },
    '<button type="button" class="btn secondary" id="wheel-cancel">Cancelar</button>' +
    '<button type="button" class="btn primary" id="wheel-confirm">Confirmar</button>');
  }
  $('period-label-btn').addEventListener('click', openMonthPicker);
  $('list-period-btn').addEventListener('click', openMonthPicker);
  $('faltas-period-btn').addEventListener('click', openMonthPicker);
  $('btn-prev').addEventListener('click', function () { shiftPeriod(-1); });
  $('btn-next').addEventListener('click', function () { shiftPeriod(1); });
  $('btn-prev-2').addEventListener('click', function () { shiftPeriod(-1); });
  $('btn-next-2').addEventListener('click', function () { shiftPeriod(1); });
  $('btn-prev-3').addEventListener('click', function () { shiftPeriod(-1); });
  $('btn-next-3').addEventListener('click', function () { shiftPeriod(1); });
  $('btn-current').addEventListener('click', function () {
    viewPeriodKey = L.periodForDate(todayISO(), settings().closingDay).key; render();
  });
  $('btn-documentos').addEventListener('click', openDocs);
  $('btn-resumo').addEventListener('click', openSummary);
  $('settings-back').addEventListener('click', function () { requestCloseSettings(); });
  /* Menu de filtro fecha tocando fora dele e dos seletores. */
  document.addEventListener('click', function (e) {
    if (!openFilterMenu) return;
    var section = $('filters-section');
    if (section && !section.contains(e.target)) closeFilterMenu(false);
  });
  Array.prototype.forEach.call(
    document.querySelectorAll('#bottom-nav [data-nav]'), function (el) {
      el.addEventListener('click', function () {
        var dest = el.dataset.nav;
        if (dest === 'nova') { openTypeChooser(); return; }
        if (dest === 'ajustes') {
          if (!settingsOpen) openSettings(false);
          return;
        }
        if (settingsOpen) {
          requestCloseSettings(function () { showView(dest); });
        } else {
          showView(dest);
        }
      });
    });
  $('search-input').addEventListener('input', function () {
    searchQuery = this.value;
    $('search-clear').hidden = !searchQuery;
    render();
  });
  $('list-count-clear').addEventListener('click', clearFilters);
  $('search-clear').addEventListener('click', function () {
    searchQuery = '';
    $('search-input').value = '';
    this.hidden = true;
    render();
    $('search-input').focus();
  });

  render();
  /* Splash de abertura: breve, só nesta abertura fria da página
     (voltar de segundo plano não recarrega e não a mostra de novo).
     Os dados já renderizaram por baixo; ela só sai de cena. */
  (function dismissSplash() {
    var el = $('splash');
    if (!el) return;
    var reduced = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () {
      el.classList.add('splash-out');
      setTimeout(function () { el.remove(); }, reduced ? 0 : 300);
    }, reduced ? 250 : 650);
  })();
  if (!state.onboarded) openSettings(true);
  if (recoveredFromBackup) {
    toast('Recuperei suas anotações da cópia de segurança interna ✔');
  }
})();
