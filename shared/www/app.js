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
    abonada: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/><path d="m9.5 15.5 2 2 3.5-4"/>',
    justificada: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 13h5M10 16.5h5"/><circle cx="16.5" cy="17.5" r="3.2" fill="var(--surface)"/><path d="m15.3 17.5 1 1 1.8-2"/>',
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
  var filtersOpen = false; /* recolhidos por padrão: a lista começa mais cedo */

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
    var first = $('modal-body').querySelector('input, select, button:not([disabled])');
    if (first) first.focus({ preventScroll: true });
    else $('modal-close').focus({ preventScroll: true });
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
  function confirmDialog(title, message, confirmLabel, cancelLabel) {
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
        '<button class="btn primary" data-act="yes">' + esc(confirmLabel || 'Confirmar') + '</button>' +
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
  function cardHTML(opts) {
    var badge = opts.active
      ? '<span class="card-badge" aria-hidden="true">✓ filtrando ✕</span>'
      : opts.badge === 'abrir'
        ? '<span class="card-badge" aria-hidden="true">abrir ›</span>'
        : '<span class="card-badge" aria-hidden="true">filtrar</span>';
    return '<button type="button" class="card' + (opts.span2 ? ' span2' : '') +
      (opts.active ? ' active-filter' : '') +
      '" data-card="' + opts.id + '" aria-label="' + esc(opts.aria || opts.title) + '"' +
      (opts.badge === 'filtrar' ? ' aria-pressed="' + !!opts.active + '"' : '') +
      ' style="--card-color:' + opts.color + '">' +
      '<span class="card-head">' + iconHTML(opts.icon || opts.id) +
      '<span class="card-title">' + esc(opts.title) + '</span>' + badge + '</span>' +
      '<span class="card-main' + (opts.extra ? ' quota-main' : '') +
      '"><span class="card-big' +
      (opts.bigClass ? ' ' + opts.bigClass : '') + '">' + opts.big + '</span>' +
      (opts.extra || '') +
      '<span class="card-sub">' + opts.sub + '</span></span></button>';
  }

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

  /* Respiro no fim da lista medido pela altura REAL do FAB (com fonte
     grande o texto quebra e o botão cresce): nenhuma ação do último
     card fica encoberta ao rolar até o fim. */
  function syncFabSpace() {
    var fab = $('fab');
    if (!fab) return;
    var h = fab.offsetHeight || 56;
    document.documentElement.style.setProperty('--fab-space', (h + 44) + 'px');
  }
  window.addEventListener('resize', syncFabSpace);

  function render() {
    var s = settings();
    var period = viewPeriod();
    var today = todayISO();
    var currentKey = L.periodForDate(today, s.closingDay).key;
    var periodNotes = L.notesInPeriod(state.notes, period, s.closingDay);

    $('period-label').textContent = period.label +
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
          '</strong> neste período.'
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
    function filterCard(t, big, sub, opts) {
      opts = opts || {};
      var active = filterType === t;
      return cardHTML({
        id: t, icon: t, color: typeColorVar(t),
        title: L.TYPES[t].label,
        badge: 'filtrar', active: active,
        aria: (active ? 'Filtro ativo: ' : 'Filtrar lista por ') +
          L.TYPES[t].label.toLowerCase() + '. ' +
          String(big).replace(/<[^>]+>/g, '') + ', ' +
          String(sub).replace(/<[^>]+>/g, '') +
          (active ? '. Toque para limpar o filtro' : ''),
        big: big, sub: sub, extra: opts.markers || '',
        bigClass: opts.bigClass || '', span2: !!opts.span2
      });
    }
    var cards = [];
    var pendDigital = ofType('digital').filter(function (n) { return !n.resolved; }).length;
    cards.push(filterCard('digital', ofType('digital').length,
      L.plural(ofType('digital').length, 'anotação', 'anotações').split(' ').slice(1).join(' ') + ' no período · ' + L.plural(pendDigital, 'pendente', 'pendentes')));
    cards.push(filterCard('atestado', daysOf('atestado'),
      (daysOf('atestado') === 1 ? 'dia' : 'dias') + ' no período · ' +
      L.plural(ofType('atestado').length, 'anotação', 'anotações')));

    if (s.abonadaMode === 'intervalo') {
      var st = L.abonadaIntervalStatus(state.notes, s, today);
      var big, sub;
      if (st.needsConfig) {
        big = 'Disponível agora';
        sub = 'Configure o último gozo nas ⚙ configurações · ' + L.plural(daysOf('abonada'), 'dia', 'dias') + ' neste período';
      } else if (st.available) {
        big = 'Disponível desde ' + L.formatDateBR(st.nextRight);
        sub = (st.reference ? 'Último gozo em ' + L.formatDateBR(st.reference) + ' · ' : '') +
              L.plural(daysOf('abonada'), 'dia', 'dias') + ' neste período';
      } else {
        big = 'Próxima a partir de ' + L.formatDateBR(st.nextRight);
        sub = (st.reference ? 'Último gozo em ' + L.formatDateBR(st.reference) : 'Contagem desde o início configurado') +
              ' · 1 a cada ' + st.months + ' meses do gozo';
      }
      cards.push(filterCard('abonada',
        '<span class="' + (st.available ? 'ok' : 'warn') + '">' + esc(big) + '</span>',
        esc(sub), { bigClass: 'small', span2: true }));
    } else {
      /* Cota anual: o destaque é o saldo que resta (R05). */
      var balA = L.quotaBalance(state.notes, s, 'abonada', period.year, s.closingDay);
      cards.push(filterCard('abonada',
        '<span class="' + (balA.alert === 'esgotado' ? 'alert-zero' :
          balA.alert === 'acabando' ? 'alert-low' : '') + '">Restam ' + balA.remaining + '</span>',
        'de ' + balA.quota + ' em ' + period.year + ' · ' + daysOf('abonada') +
          ' · ' + L.plural(daysOf('abonada'), 'dia', 'dias') + ' no período · usadas ' + balA.used,
        { bigClass: 'quota', span2: !s.justEnabled, markers: quotaMarkersHTML(balA) }));
    }

    if (s.justEnabled) {
      var balJ = L.quotaBalance(state.notes, s, 'justificada', period.year, s.closingDay);
      cards.push(filterCard('justificada',
        '<span class="' + (balJ.alert === 'esgotado' ? 'alert-zero' :
          balJ.alert === 'acabando' ? 'alert-low' : '') + '">Restam ' + balJ.remaining + '</span>',
        'de ' + balJ.quota + ' em ' + period.year + ' · ' + daysOf('justificada') +
          ' · ' + L.plural(daysOf('justificada'), 'dia', 'dias') + ' no período · usadas ' + balJ.used,
        { bigClass: 'quota', markers: quotaMarkersHTML(balJ) }));
    }

    cards.push(filterCard('hora_extra', L.formatMinutes(hoursOf('hora_extra')),
      'horas no período · ' + L.plural(ofType('hora_extra').length, 'registro', 'registros'),
      hoursOf('hora_extra') > 0 ? { bigClass: 'small' } : null));
    cards.push(filterCard('hora_compensada', L.formatMinutes(hoursOf('hora_compensada')),
      'horas no período · ' + L.plural(ofType('hora_compensada').length, 'registro', 'registros'),
      hoursOf('hora_compensada') > 0 ? { bigClass: 'small' } : null));
    cards.push(cardHTML({
      id: 'resumo', icon: 'resumo', color: typeColorVar('resumo'), title: 'Resumo',
      badge: 'abrir',
      aria: 'Abrir o resumo do período para ver, copiar ou compartilhar. ' + L.plural(pending.length, 'pendência', 'pendências') + ' no período',
      big: pending.length,
      sub: L.plural(pending.length, 'pendência', 'pendências').split(' ').slice(1).join(' ') + ' · ver, copiar ou compartilhar'
    }));
    cards.push(cardHTML({
      id: 'documentos', icon: 'documentos', color: typeColorVar('documentos'), title: 'Documentos',
      badge: 'abrir',
      aria: 'Abrir as folhas em branco para imprimir. ' + L.plural(DOCS.length, 'folha', 'folhas') + ' em branco',
      big: DOCS.length, sub: 'folhas em branco para imprimir'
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
    var typeChips = [{ id: 'todos', label: 'Todos os tipos' }];
    L.TYPE_ORDER.forEach(function (t) {
      if (t === 'justificada' && !s.justEnabled &&
          !state.notes.some(function (n) { return n.type === 'justificada'; })) return;
      typeChips.push({ id: t, label: L.TYPES[t].label });
    });
    $('filter-types').innerHTML = typeChips.map(function (c) {
      var isType = c.id !== 'todos';
      return '<button type="button" class="chip" data-ftype="' + c.id +
        '" aria-pressed="' + (filterType === c.id) + '"' +
        (isType ? ' style="--chip-color:' + typeColorVar(c.id) + '"' : '') + '>' +
        (isType ? iconHTML(c.id) : '') + esc(c.label) + '</button>';
    }).join('');
    $('filter-status').innerHTML = [
      { id: 'todas', label: 'Todos os status' },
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
    /* Chip ativo sempre visível na fileira rolável (ex.: filtro pelo
       card). No próximo frame, porque a fileira pode estar oculta
       neste instante do render e o scrollLeft seria descartado. */
    requestAnimationFrame(function () {
      ['filter-types', 'filter-status'].forEach(function (id) {
        var box = $(id);
        var active = box.querySelector('[aria-pressed="true"]');
        if (active) box.scrollLeft = Math.max(0, active.offsetLeft - box.offsetLeft - 8);
      });
    });

    /* lista (filtros + busca) */
    var visible = periodNotes.filter(function (n) {
      if (filterType !== 'todos' && n.type !== filterType) return false;
      if (filterStatus === 'pendentes' && n.resolved) return false;
      if (filterStatus === 'resolvidas' && !n.resolved) return false;
      return true;
    });
    visible = L.sortNotes(L.searchNotes(visible, searchQuery));
    var filtersActive = filterType !== 'todos' || filterStatus !== 'todas' ||
      !!searchQuery.trim();
    var showFilters = filtersOpen || filterType !== 'todos' || filterStatus !== 'todas';
    $('filters-section').hidden = !showFilters;
    $('filters-toggle').setAttribute('aria-expanded', String(showFilters));
    $('filters-toggle').textContent = filtersActive ? 'Filtros ●' : 'Filtros';
    $('list-count').hidden = !filtersActive;
    if (filtersActive) {
      $('list-count-text').textContent = visible.length + ' de ' + periodNotes.length +
        (periodNotes.length === 1 ? ' anotação' : ' anotações');
    }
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
          '<div class="note-head"><span class="note-type">' + iconHTML(n.type) +
          esc(t.label) + '</span>' +
          '<span class="pill ' + (n.resolved ? 'resolved' : 'pending') + '">' +
          (n.resolved ? 'Resolvida' : 'Pendente') + '</span></div>' +
          '<div class="note-detail">' + esc(noteDetail(n)) + '</div>' +
          (n.note ? '<div class="note-obs">' + esc(n.note) + '</div>' : '') +
          '<div class="note-actions">' +
          '<button type="button" class="' + (n.resolved ? 'reopen' : 'resolve') +
          '" data-act="toggle" data-id="' + esc(n.id) + '" aria-label="' +
          (n.resolved ? 'Reabrir ' : 'Marcar como resolvida ') + esc(label) + '">' +
          (n.resolved ? 'Reabrir' : 'Marcar resolvida') + '</button>' +
          '<button type="button" class="more" data-act="menu" data-id="' + esc(n.id) +
          '" aria-haspopup="dialog" aria-label="Mais ações para ' + esc(label) +
          '">⋯</button>' +
          '</div></article>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('#notes-list [data-act]'), function (el) {
        el.addEventListener('click', function () { noteAction(el.dataset.act, el.dataset.id); });
      });
    }
    syncFabSpace();
  }

  function noteDetail(n) {
    if (n.type === 'digital') {
      return L.formatDateWeekday(n.date) + ' · ' + (L.MOMENTS[n.moment] || '') +
        (n.time ? ' às ' + n.time : '');
    }
    if (L.RANGE_TYPES[n.type]) {
      if (n.endDate && n.endDate !== n.date) {
        return L.formatRangeWeekday(n.date, n.endDate) +
          ' · ' + L.noteDays(n) + ' dias';
      }
      return L.formatDateWeekday(n.date);
    }
    return L.formatDateWeekday(n.date) + ' · ' + n.startTime + ' às ' + n.endTime +
      (L.crossesMidnight(n.startTime, n.endTime) ? ' (vira a noite)' : '') +
      ' · ' + L.formatMinutes(L.hoursMinutes(n.startTime, n.endTime));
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
    if (act === 'menu') {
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
    /* Um dia por padrão: intervalo só quando "Vários dias" está ligado.
       Editar anotação de vários dias já abre com o controle ligado. */
    draft.multiDay = !!(existing && draft.endDate && draft.endDate > draft.date);
    /* Declarado ANTES do openModal: o onMount grava o snapshot inicial
       aqui, e um `var initialSnapshot = null` depois do openModal rodava
       em seguida e apagava o snapshot — a confirmação de descarte nunca
       disparava (ciclo 2, R11). */
    var initialSnapshot = null;

    openModal(existing ? 'Editar anotação' : 'Nova anotação',
      '<div class="type-grid" id="f-types" role="group" aria-label="Tipo da anotação"></div>' +
      '<div id="f-fields"></div>' +
      '<div class="quota-warnings" id="f-warnings" role="alert" hidden></div>' +
      '<div class="field"><label for="f-note">Observação (opcional)</label>' +
      '<input id="f-note" type="text" maxlength="500" placeholder="Ex.: entreguei a folha no RH"></div>',
      function (body, foot) {
        body.querySelector('#f-note').value = draft.note || '';
        renderTypeGrid();
        renderFields();
        initialSnapshot = draftSnapshot();
        foot.querySelector('#f-cancel').addEventListener('click', requestCloseModal);
        foot.querySelector('#f-save').addEventListener('click', function () { saveNote(existing, draft); });
      },
      '<button type="button" class="btn secondary" id="f-cancel">Cancelar</button>' +
      '<button type="button" class="btn primary" id="f-save">Salvar</button>');

    /* Formulário alterado pede confirmação ao descartar (Cancelar, ✕,
       toque fora, voltar); limpo fecha direto. */
    function draftSnapshot() {
      readFields();
      return JSON.stringify({
        type: draft.type, date: draft.date, endDate: draft.endDate,
        multiDay: !!draft.multiDay, time: draft.time, moment: draft.moment,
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
        html = (draft.multiDay
          ? '<div class="field-row">' +
            fieldHTML('f-date', 'Data inicial', 'date') +
            fieldHTML('f-enddate', 'Data final', 'date') + '</div>'
          : fieldHTML('f-date', 'Data', 'date')) +
          multiDaySwitchHTML() +
          dateShortcutsHTML() +
          (draft.multiDay
            ? '<div class="hint">Vários dias contam todos no período da data inicial.</div>' +
              '<div class="total-preview" id="f-days" aria-live="polite"></div>'
            : '');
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
      /* Alerta de cota ao escolher data/tipo/data final: avisa sem
         impedir salvar (a confirmação ao salvar continua). */
      var warnBox = $('f-warnings');
      if (warnBox) {
        var warnings = [];
        if (L.isValidISO(draft.date) &&
            (draft.type === 'abonada' || draft.type === 'justificada')) {
          warnings = L.noteWarnings(state.notes, settings(), {
            id: existing ? existing.id : null, type: draft.type,
            date: draft.date,
            endDate: L.RANGE_TYPES[draft.type] ? draft.endDate : draft.date
          });
        }
        warnBox.hidden = !warnings.length;
        warnBox.innerHTML = warnings.map(function (w) {
          return '<p>⚠ ' + esc(w) + ' Você ainda pode salvar.</p>';
        }).join('');
      }
    }

    function readFields() {
      if ($('f-date')) draft.date = $('f-date').value;
      if ($('f-enddate')) draft.endDate = $('f-enddate').value;
      else if (L.RANGE_TYPES[draft.type] && !draft.multiDay) draft.endDate = draft.date;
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
    /* O texto copiado/compartilhado é exatamente o de sempre; só a
       apresentação na tela ganha hierarquia (R12). */
    var text = L.summaryText(period, periodNotes, state.notes, s, todayISO());
    var pending = periodNotes.filter(function (n) { return !n.resolved; }).length;

    var html = '<div class="summary-head"><strong>Anotações do ponto — ' +
      esc(period.label) + '</strong><br>Período: ' + L.formatDateBR(period.start) +
      ' a ' + L.formatDateBR(period.end) + ' (fecha dia ' +
      L.formatDateShort(period.end) + ')<br>Pendências: ' + pending + ' de ' +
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
      html += '<p class="summary-empty">Nenhuma anotação neste período ainda.</p>';
    }
    html += '<section class="summary-saldos"><h3>Saldos</h3>' +
      L.saldoLines(period, state.notes, s, todayISO()).map(function (l) {
        return '<p>' + esc(l) + '</p>';
      }).join('') + '</section>';

    openModal('Resumo do período', html,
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
      '<button type="button" class="btn secondary" id="sum-copy">Copiar</button>' +
      '<button type="button" class="btn primary" id="sum-share">Compartilhar</button>');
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
    $('settings-back').style.visibility = firstRun ? 'hidden' : 'visible';
    renderSettings();
    $('settings-body').scrollTop = 0;
  }
  function closeSettings(revertTheme) {
    $('settings-page').hidden = true;
    settingsOpen = false;
    if (revertTheme) applyTheme(settings().theme);
  }
  function settingsDirty() {
    if (!draftSettings) return false;
    readSettingsForm();
    return JSON.stringify(draftSettings) !== draftSnapshot;
  }
  function requestCloseSettings() {
    if (firstRun) return;
    if (!settingsDirty()) { closeSettings(true); return; }
    confirmDialog('Descartar alterações?',
      'Você alterou as configurações e ainda não salvou. ' +
      'Se sair agora, as alterações (incluindo o tema em prévia) serão descartadas.',
      'Descartar', 'Continuar editando').then(function (discard) {
      if (discard) closeSettings(true);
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
      html += '<div class="welcome"><strong>Bem-vindo ao Anotações do Ponto!</strong><br>' +
        'Confira as configurações abaixo — já vêm com o fechamento dia 17, perfil efetivo, ' +
        '6 abonadas e 6 faltas justificadas por ano (2026 já zerado). Ajuste se precisar, ' +
        'escolha um tema e toque em <strong>Começar a usar</strong>. ' +
        'Seus dados ficam só neste aparelho, sem internet.</div>';
    }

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

    /* Tema depois do essencial (perfil/fechamento/faltas/abonadas). */
    html += '<section class="settings-section"><h3>Tema</h3>' +
      '<p>Toque num tema para ver a <strong>prévia</strong> na hora, no app inteiro. ' +
      'É só prévia: o tema só fica de vez ao tocar em <strong>' +
      (firstRun ? 'Começar a usar' : 'Salvar configurações') +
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
      '<p>Os dados ficam <strong>só neste aparelho</strong> — o app não usa internet. ' +
      'Exporte um backup de vez em quando e guarde onde quiser; ao trocar de celular ' +
      '(Android ou iPhone), instale o app e importe o arquivo: o formato é o mesmo.</p>' +
      '<p><strong>Último backup:</strong> ' +
      (state.lastBackupAt ? esc(formatDateTimeBR(state.lastBackupAt)) : 'nunca') + '</p>' +
      '<div class="settings-actions">' +
      '<button type="button" class="btn secondary" id="cfg-export">Exportar backup</button>' +
      '<button type="button" class="btn secondary" id="cfg-import">Importar backup</button>' +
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
        : '') +
      '</section>';

    html += '<section class="settings-section"><h3>Sobre</h3>' +
      '<p>Anotações do Ponto v2.2.0 — app offline, sem conta e sem internet. ' +
      'As anotações não saem do aparelho, exceto no backup que você exportar.</p></section>';

    $('settings-body').innerHTML = html;
    $('settings-foot').innerHTML =
      (firstRun ? '' : '<button type="button" class="btn secondary" id="cfg-cancel">Cancelar</button>') +
      '<button type="button" class="btn primary" id="cfg-save">' +
      (firstRun ? 'Começar a usar' : 'Salvar configurações') + '</button>';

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
      function proceed() {
        if (Bridge) nativeCall('importBackup');
        else toast('Importação disponível no app instalado');
      }
      /* Rascunho sujo: importar substitui tudo, então confirma antes. */
      if (!firstRun && settingsDirty()) {
        confirmDialog('Importar com alterações não salvas?',
          'Você alterou as configurações e ainda não salvou. Se importar um ' +
          'backup, as anotações e configurações atuais serão substituídas e ' +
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
      toast(firstRun ? 'Pronto! Bom uso ✔' : 'Configurações salvas ✔');
      firstRun = false;
    });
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
      'Isso substitui as anotações e configurações atuais pela cópia guardada ' +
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
    if (!result.ok) { toast(result.error); haptic('warning'); return; }
    confirmDialog('Importar backup?',
      'Isso substitui TODAS as anotações e configurações atuais pelas do arquivo (' +
      L.plural(result.state.notes.length, 'anotação', 'anotações') + '). ' +
      'Antes, guardo uma cópia separada do estado atual, restaurável em ' +
      'Configurações → Backup.\n\nContinuar?',
      'Substituir tudo').then(function (ok) {
      if (!ok) return;
      /* Se a cópia dedicada falhar, não importa nada. */
      if (!savePreImportSnapshot()) {
        toast('Não consegui guardar a cópia de segurança. Nada foi importado.');
        haptic('warning');
        return;
      }
      /* Importar não altera a data do último backup deste aparelho. */
      state = L.withDeviceMeta(state, result.state);
      saveState();
      applyTheme(state.settings.theme);
      viewPeriodKey = L.periodForDate(todayISO(), state.settings.closingDay).key;
      closeSettings(false); render(); haptic('success');
      toast('Backup importado ✔');
    });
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

  /* botão Voltar (Android): fecha confirmação > modal > configurações */
  window.__handleBack = function () {
    if (confirmOverlayOpen()) {
      var noBtn = document.querySelector('[data-confirm-overlay="1"] [data-act="no"]');
      if (noBtn) noBtn.click();
      return true;
    }
    if (modalOpen) { requestCloseModal(); return true; }
    if (settingsOpen && !firstRun) { requestCloseSettings(); return true; }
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
  $('settings-back').addEventListener('click', requestCloseSettings);
  $('fab').addEventListener('click', function () { openNoteForm(null); });
  $('search-input').addEventListener('input', function () {
    searchQuery = this.value;
    $('search-clear').hidden = !searchQuery;
    render();
  });
  $('filters-toggle').addEventListener('click', function () {
    filtersOpen = !filtersOpen;
    render();
  });
  $('list-count-clear').addEventListener('click', function () {
    filterType = 'todos'; filterStatus = 'todas'; searchQuery = '';
    $('search-input').value = ''; $('search-clear').hidden = true;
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
