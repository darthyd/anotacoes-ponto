/* Testes dos temas: todo tema concreto define os tokens obrigatórios e os
   pares texto/fundo principais passam em WCAG AA (≥4.5:1). Superfícies de
   vidro translúcidas são compostas sobre a cor sólida de fundo do tema
   (aproximação documentada — o blur mistura o gradiente, mas a opacidade
   alta das superfícies mantém o texto legível).
   Rode com: node tests/themes.test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const L = require('../shared/www/logic.js');

const css = fs.readFileSync(path.join(__dirname, '../shared/www/themes.css'), 'utf8');

function parseColor(c) {
  c = String(c).trim();
  let m = c.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const h = m[1];
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).concat(1);
  }
  m = c.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(',').map(x => x.trim());
    return [0, 1, 2].map(i => parseInt(p[i], 10) / 255)
      .concat(p.length > 3 ? parseFloat(p[3]) : 1);
  }
  return null;
}
function luminance([r, g, b]) {
  const f = u => (u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function over(fg, bg) {
  const a = fg[3];
  return [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a)).concat(1);
}
function ratio(fg, bg) {
  let l1 = luminance(fg), l2 = luminance(bg);
  if (l1 < l2) [l1, l2] = [l2, l1];
  return (l1 + 0.05) / (l2 + 0.05);
}

/* Extrai o primeiro bloco de cada tema concreto. */
const themes = {};
for (const m of css.matchAll(/:root\[data-theme="([^"]+)"\] \{([^}]+)\}/g)) {
  if (themes[m[1]]) continue;
  const vars = {};
  for (const v of m[2].matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[v[1]] = v[2].trim();
  themes[m[1]] = vars;
}

const REQUIRED = ['--bg', '--surface', '--surface-strong', '--text', '--muted',
  '--border', '--btn-border', '--accent', '--accent-fill', '--on-accent',
  '--alert', '--track', '--nav-bg', '--header-bg', '--header-text',
  '--fab-bg', '--fab-text', '--pending-bg', '--pending-text', '--ok-bg',
  '--ok-text', '--danger', '--chip-bg', '--chip-text', '--input-bg', '--focus'];
const PAIRS = [['--text', '--surface'], ['--text', '--bg'], ['--muted', '--surface'],
  ['--muted', '--bg'], ['--on-accent', '--accent-fill'], ['--fab-text', '--fab-bg'],
  ['--pending-text', '--pending-bg'], ['--ok-text', '--ok-bg'],
  /* O selo "Resolvida" (.pill.resolved) fica sobre o card (--surface),
     não sobre --ok-bg: contraste AA também aí (v0.5.3, Corinthians). */
  ['--ok-text', '--surface'],
  ['--danger', '--surface'], ['--chip-text', '--chip-bg'], ['--accent', '--surface'],
  ['--warn-text', '--surface'], ['--alert', '--surface'],
  ['--text', '--nav-bg'], ['--muted', '--input-bg'],
  ['--type-digital', '--surface'], ['--type-atestado', '--surface'],
  ['--type-falta', '--surface'],
  ['--type-hora_extra', '--surface'], ['--type-hora_compensada', '--surface'],
  /* Edge cases v0.6.4: pares texto/fundo que a interface usa e a suíte
     ainda não conferia (cabeçalho, toast, superfícies fortes/suaves,
     campo de entrada, botão de perigo, destaque suave, selo pendente
     sobre o card, ícones Documentos/Resumo, fundo da página e foco). */
  ['--header-text', '--header-bg'], ['--toast-text', '--toast-bg'],
  ['--text', '--surface-strong'], ['--text', '--surface-soft'],
  ['--muted', '--surface-strong'], ['--muted', '--surface-soft'],
  ['--text', '--input-bg'], ['--danger', '--danger-bg'],
  ['--text', '--accent-soft'], ['--accent', '--accent-soft'],
  ['--pending-text', '--surface'], ['--text', '--note-pending-bg'],
  ['--muted', '--nav-bg'], ['--type-documentos', '--surface'],
  ['--type-resumo', '--surface'], ['--accent', '--bg'],
  ['--alert', '--bg'], ['--warn-text', '--bg'], ['--danger', '--bg'],
  ['--focus', '--surface'], ['--focus', '--bg']];

let passed = 0;
const concrete = L.THEMES.filter(t => t.id !== 'sistema').map(t => t.id);
for (const id of concrete) {
  try {
    const vars = themes[id];
    assert.ok(vars, 'tema sem bloco CSS: ' + id);
    for (const token of REQUIRED) assert.ok(vars[token], id + ' sem token ' + token);
    const bg = parseColor(vars['--bg']);
    for (const [fgKey, bgKey] of PAIRS) {
      let fg = parseColor(vars[fgKey]);
      let back = parseColor(vars[bgKey]);
      assert.ok(fg && back, id + ' cor não parseável ' + fgKey + '/' + bgKey);
      if (back[3] < 1) back = over(back, bg);
      if (fg[3] < 1) fg = over(fg, back);
      const r = ratio(fg, back);
      assert.ok(r >= 4.5, `${id}: ${fgKey} sobre ${bgKey} = ${r.toFixed(2)} (< 4.5)`);
    }
    passed++;
    console.log('ok - tema', id, 'tokens completos e contraste AA');
  } catch (e) {
    console.error('FALHOU - tema', id, '\n ', e.message);
    process.exitCode = 1;
  }
}

/* Liquid glass de verdade: blur + saturação + gradiente nos dois vidros. */
try {
  for (const id of ['vidro-claro', 'vidro-escuro']) {
    assert.ok(parseInt(themes[id]['--blur'], 10) >= 14, id + ' sem blur de vidro');
    assert.ok(parseInt(themes[id]['--saturate'], 10) >= 140, id + ' sem saturação');
    assert.ok(themes[id]['--bg-image'].includes('radial-gradient'), id + ' sem gradiente mesh');
  }
  assert.ok(css.includes('@supports not'), 'sem fallback para backdrop-filter');
  passed++;
  console.log('ok - liquid glass com blur, saturação, mesh e fallback');
} catch (e) {
  console.error('FALHOU - liquid glass\n ', e.message);
  process.exitCode = 1;
}

/* Regressão v2.0.1 ("vibradas malucas" ao trocar de tema): o seletor dos
   botões de tema precisa ser escopado — '[data-theme]' sozinho casa com o
   <html data-theme="..."> e acumulava listeners nele a cada render das
   configurações, disparando haptic em rajada. A prévia de tema também não
   pode chamar haptic, e o haptic() global tem trava anti-rajada. */
try {
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  assert.ok(!appJs.includes("querySelectorAll('[data-theme]')"),
    'seletor [data-theme] sem escopo voltou (casa com o <html>)');
  assert.ok(appJs.includes("'.theme-option[data-theme]'") ||
    appJs.includes('".theme-option[data-theme]"') ||
    appJs.includes(".theme-option[data-theme]'"),
    'seletor dos botões de tema não está escopado em .theme-option');
  const themeHandler = appJs.slice(appJs.indexOf('.theme-option[data-theme]'));
  const handlerBlock = themeHandler.slice(0, themeHandler.indexOf('[data-profile]'));
  assert.ok(!handlerBlock.includes('haptic('),
    'prévia de tema não deve disparar haptic');
  assert.ok(appJs.includes('lastHapticAt'),
    'haptic() sem trava anti-rajada');
  passed++;
  console.log('ok - regressão vibração: seletor de tema escopado, sem haptic na prévia');
} catch (e) {
  console.error('FALHOU - regressão vibração\\n ', e.message);
  process.exitCode = 1;
}


/* Ciclo 1 (v2.1.0): vidro legível e estrutura da UI compacta.
   - highlight especular de fato usado no app.css;
   - FAB e modal translúcidos nos dois vidros (mesmo material do topo);
   - contorno do vidro claro não é mais branco sobre claro;
   - rodapés fixos (modal/configurações), "Vários dias", menu ⋯,
     diálogo de descarte, filtros rotulados e contagem presentes. */
try {
  const appCss = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../shared/www/index.html'), 'utf8');
  assert.ok((appCss.match(/--glass-highlight/g) || []).length >= 10,
    'highlight especular pouco usado no app.css');
  for (const id of ['vidro-claro', 'vidro-escuro']) {
    const fab = parseColor(themes[id]['--fab-bg']);
    const modal = parseColor(themes[id]['--modal-bg']);
    const header = parseColor(themes[id]['--header-bg']);
    const backdrop = parseColor(themes[id]['--backdrop-bg']);
    /* Modal e botão central no mesmo vidro do topo, translúcidos de
       verdade (v0.5.5, pedido do dono: transparência estilo Apple no
       "+" e nos modais; o berço curvo da barra já impede a linha de
       vazar por trás do botão, que era o motivo do opaco na v2.3.2). */
    assert.ok(fab[3] >= 0.35 && fab[3] <= 0.65,
      id + ': botão central fora do vidro translúcido (' + fab[3] + ')');
    assert.ok(modal[3] <= 0.65, id + ': modal quase opaco (' + modal[3] + ')');
    /* v0.5.5: modal um pouco mais translúcido que o topo é o vidro
       pedido; continua no mesmo material (alfa próximo, nunca acima). */
    assert.ok(modal[3] <= header[3] && header[3] - modal[3] <= 0.2,
      id + ': modal fora do material do topo (alfa ' + modal[3] +
      ' × topo ' + header[3] + ')');
    assert.ok(backdrop[3] <= 0.4,
      id + ': véu do modal escuro demais para o vidro (' + backdrop[3] + ')');
    assert.ok(themes[id]['--fab-sheen'].includes('linear-gradient'),
      id + ': botão central sem sheen especular de vidro');
    assert.ok(themes[id]['--modal-sheen'].includes('linear-gradient'),
      id + ': modal sem sheen especular na borda superior');
    assert.ok(parseColor(themes[id]['--fab-border'])[3] >= 0.8,
      id + ': botão central sem borda de highlight perceptível');
    assert.ok(parseColor(themes[id]['--modal-border'])[3] >= 0.6,
      id + ': modal sem borda de highlight perceptível');
    assert.ok(parseColor(themes[id]['--glass-highlight'])[3] >= 0.5,
      id + ': highlight fraco demais');
    /* Leitura sobre o vidro de verdade: texto e texto secundário AA sobre
       o modal composto sobre o véu sobre o fundo do tema. */
    const bg = parseColor(themes[id]['--bg']);
    const sheet = over(modal, over(backdrop, bg));
    for (const fgKey of ['--text', '--muted']) {
      const r = ratio(parseColor(themes[id][fgKey]), sheet);
      assert.ok(r >= 4.5,
        `${id}: ${fgKey} sobre o modal de vidro = ${r.toFixed(2)} (< 4.5)`);
    }
  }
  /* app.css consome os tokens novos (nada de cor solta) e o fallback sem
     backdrop-filter volta a quase opaco. */
  assert.ok(appCss.includes('background-color: var(--fab-bg)') &&
    appCss.includes('var(--fab-sheen)') && appCss.includes('var(--fab-border)'),
    'botão + não usa os tokens do tema');
  assert.ok(appCss.includes('background-color: var(--modal-bg)') &&
    appCss.includes('var(--modal-sheen)') &&
    appCss.includes('var(--modal-border)') &&
    appCss.includes('background: var(--backdrop-bg)'),
    'modal/véu não usam os tokens de vidro');
  assert.ok((appCss.match(/background: var\(--modal-bg\)/g) || []).length >= 1,
    'rodapé do modal fora do material da folha');
  const fallback = css.slice(css.indexOf('@supports not'));
  assert.ok((fallback.match(/--modal-bg: rgba\([^)]*\.9[0-9]\)/g) || []).length >= 2 &&
    (fallback.match(/--fab-bg: rgba\([^)]*\.9[0-9]\)/g) || []).length >= 2,
    'fallback sem backdrop-filter não volta modal e botão a quase opacos');
  const borderClaro = parseColor(themes['vidro-claro']['--border']);
  assert.ok(!(borderClaro[0] > 0.9 && borderClaro[1] > 0.9 && borderClaro[2] > 0.9),
    'vidro-claro: borda branca sobre fundo claro voltou');
  assert.ok(indexHtml.includes('id="modal-foot"'), 'modal sem rodapé fixo');
  assert.ok(indexHtml.includes('id="settings-foot"'), 'configurações sem rodapé fixo');
  assert.ok(indexHtml.includes('id="list-count"'), 'sem contagem N de M');
  /* Rótulos dos filtros: eram "Status:"/"Tipo:" nas fileiras de chips;
     desde a v0.3.11 são os rótulos caixa-alta dos seletores. */
  assert.ok(indexHtml.includes('id="filter-status-label">Status<') &&
    indexHtml.includes('id="filter-types-label">Tipo<'),
    'seletores de filtro sem rótulo');
  assert.ok(appJs.includes('Vários dias'), 'formulário sem interruptor Vários dias');
  assert.ok(!appJs.includes('deixe as duas datas iguais'),
    'dica antiga das duas datas iguais voltou');
  assert.ok(appJs.includes('Descartar alterações?'), 'sem diálogo de descarte');
  assert.ok(appJs.includes('openNoteMenu'), 'sem menu de ações da anotação');
  assert.ok(appJs.includes('saldo-big'), 'card de cota sem saldo em destaque');
  assert.ok(appJs.includes('data-vig'), 'linha da vigência sem filtro para a lista');
  assert.ok(appCss.includes('.modal-foot') && appCss.includes('.settings-foot'),
    'rodapés fixos sem estilo');
  /* R02: respiro no fim da área rolável e margem de foco, para o campo de
     observação parar inteiro acima da barra fixa com o teclado aberto. */
  const modalBody = appCss.match(/\.modal-body \{[^}]*\}/)[0];
  assert.ok(/padding: 4px 18px (2[4-9]|[3-9]\d)px/.test(modalBody),
    'modal-body sem respiro no fim da rolagem');
  assert.ok(/scroll-padding: 12px 0 (2[4-9]|[3-9]\d)px/.test(modalBody),
    'modal-body sem scroll-padding inferior');
  assert.ok(/\.field \{[^}]*scroll-margin: 12px 0 (2[4-9]|[3-9]\d)px/.test(appCss),
    'campo sem scroll-margin para ficar acima da barra fixa');
  assert.ok(appCss.includes('max-height: min(92dvh, 100%)'),
    'modal pode passar da área visível com o teclado aberto');
  assert.ok(appJs.includes('keepFocusedVisible') &&
    appJs.includes("addEventListener('focusin'"),
    'campo focado não rola para cima da barra fixa/teclado');
  passed++;
  console.log('ok - ciclo 1: vidro legível, rodapés fixos e estrutura da UI');
} catch (e) {
  console.error('FALHOU - ciclo 1\n ', e.message);
  process.exitCode = 1;
}

/* Ciclo 2 (revisão cega): regressões de UX que dá para travar no fonte —
   o comportamento visual em si é conferido nos prints do coordenador. */
try {
  const appCss = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  /* R11: o snapshot inicial do formulário precisa ser declarado ANTES do
     openModal — o onMount grava nele e um `var x = null` depois do
     openModal apagava o snapshot, desligando a confirmação de descarte. */
  const form = appJs.slice(appJs.indexOf('function openNoteForm'));
  assert.ok(form.indexOf('var initialSnapshot') > -1 &&
    form.indexOf('var initialSnapshot') < form.indexOf('openModal('),
    'R11: initialSnapshot declarado depois do openModal (descarte sem confirmação)');
  assert.ok(form.includes("confirmDialog('Descartar anotação?'"),
    'R11: formulário sem diálogo de descarte');
  /* R2: toast de mensagem longa não pode ser pílula (vira oval e corta o
     texto nas bordas curvas). */
  const toastCss = appCss.match(/#toast \{[^}]*\}/)[0];
  assert.ok(!toastCss.includes('border-radius: 999px'),
    'R2: toast voltou a ser pílula');
  /* R5: a seção Tema diz que é prévia e só fica ao salvar. */
  assert.ok(appJs.includes('prévia') && appJs.includes('só fica de vez'),
    'R5: texto do tema não diz que é prévia até salvar');
  /* R9: período/fechamento têm largura mínima e quebram só entre blocos,
     em vez de espremer entre os botões até fragmentar as datas. */
  const periodInfo = appCss.match(/\.period-info \{[^}]*\}/)[0];
  assert.ok(/flex: 1 1 \d+px/.test(periodInfo) && periodInfo.includes('min-width'),
    'R9: .period-info sem flex-basis/min-width para quebrar de linha');
  assert.ok(appCss.includes('.period-info { order: -1; flex-basis: 100%; }'),
    'R9: em largura estreita o período não ganha linha própria');
  /* Polimentos: card com o nome inteiro do tipo; restaurar em linha
     própria para Exportar/Importar não esticarem na altura dele. */
  assert.ok(!appJs.includes("'Hora compens.'"), 'card voltou a abreviar Hora compensada');
  assert.ok(appCss.includes('.settings-actions #cfg-restore { flex-basis: 100%; }'),
    'botão de restaurar fora da linha própria nas ações de backup');
  passed++;
  console.log('ok - ciclo 2: descarte, toast, prévia de tema e cabeçalho estreito');
} catch (e) {
  console.error('FALHOU - ciclo 2\n ', e.message);
  process.exitCode = 1;
}

/* v2.3.0: linha de design clean — barra inferior no lugar do FAB,
   Manrope embutida offline, motivo da digital e respiro medido. */
try {
  const appCss = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../shared/www/index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="bottom-nav"'), 'sem barra de navegação inferior');
  for (const dest of ['inicio', 'anotacoes', 'nova', 'faltas', 'ajustes']) {
    assert.ok(indexHtml.includes('data-nav="' + dest + '"'),
      'barra inferior sem destino ' + dest);
  }
  assert.ok(!indexHtml.includes('id="fab"'), 'FAB voltou (a barra substitui)');
  assert.ok(appCss.includes('@font-face') &&
    appCss.includes('fonts/manrope-latin.woff2') &&
    appCss.includes('fonts/manrope-latin-ext.woff2') &&
    appCss.includes('font-weight: 400 800'),
    'Manrope variável não embutida offline');
  assert.ok(!/https?:\/\//.test(appCss), 'app.css com recurso de rede');
  for (const f of ['manrope-latin.woff2', 'manrope-latin-ext.woff2', 'OFL.txt']) {
    assert.ok(fs.existsSync(path.join(__dirname, '../shared/www/fonts', f)),
      'fonte/licença ausente: ' + f);
  }
  assert.ok(appCss.includes('var(--nav-space'),
    'respiro/toast não medem a altura real da barra');
  /* v2.3.1: botão central redondo só com "+", gap único entre blocos. */
  assert.ok(indexHtml.includes('aria-label="Nova anotação">+</button>'),
    'botão central não é só "+" com aria-label');
  const navNova = appCss.match(/#bottom-nav button\.nav-nova \{[^}]*\}/)[0];
  assert.ok(navNova.includes('border-radius: 50%') &&
    navNova.includes('width: var(--nav-nova-size)') &&
    navNova.includes('height: var(--nav-nova-size)') &&
    appCss.includes('--nav-nova-size: 56px'),
    'botão central não é redondo de 56px');
  assert.ok(appCss.includes('#faltas-body > * + *'),
    'Faltas fora da regra de gap entre blocos');
  assert.ok(!/\.filters \{[^}]*margin:/.test(appCss),
    '.filters com margin anulando o gap Buscar → filtros');
  assert.ok(appJs.includes('syncNavSpace'), 'JS não mede a barra inferior');
  assert.ok(appJs.includes('openTypeChooser'), 'nova anotação sem escolha de tipo');
  assert.ok(appJs.includes('Motivo (opcional)'), 'digital sem chips de motivo');
  assert.ok(appJs.includes('renderFaltas'), 'sem tela de Faltas');
  assert.ok(themes['escuro']['--bg-image'].includes('linear-gradient(160deg, #233e55, #101f2e)'),
    'escuro fora do gradiente do design');
  assert.strictEqual(themes['claro']['--bg'], '#eef4f8');
  assert.strictEqual(themes['escuro']['--accent-fill'], '#3fd0c4');
  passed++;
  console.log('ok - v2.3.0: barra inferior, Manrope offline e telas do design');
} catch (e) {
  console.error('FALHOU - v2.3.0\n ', e.message);
  process.exitCode = 1;
}


/* v2.3.2: botão central claramente saltado, anel de separação,
   respiro/toast e rodapé de Ajustes acompanhando. (A protrusão era
   metade/metade; na v0.3.11 o dono baixou para ~19px acima — a
   faixa exata é travada no bloco v0.3.11.) */
try {
  const appCss = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const px = name => Number(appCss.match(new RegExp(name + ': (\\d+)px'))[1]);
  assert.strictEqual(px('--nav-nova-size'), 56, 'botão central fora dos 56px');
  assert.ok(px('--nav-nova-raise') > 0 &&
    px('--nav-nova-raise') < px('--nav-nova-size'),
    'botão central não está saltado da barra');
  const navNova = appCss.match(/#bottom-nav button\.nav-nova \{[^}]*\}/)[0];
  assert.ok(navNova.includes('align-self: flex-start') &&
    navNova.includes('translateY(calc(-1 * (var(--nav-nova-raise) + var(--nav-pad-top))))'),
    'elevação depende da altura da barra (fonte grande afunda o botão)');
  /* O anel pintado na cor do fundo travado aqui foi supersedido na
     v0.3.13 pelo recorte curvo da barra (berço): agora trava-se a
     AUSÊNCIA do anel pintado (detalhe no bloco v0.3.13). */
  assert.ok(!navNova.includes('0 0 0 var(--nav-nova-ring) var(--bg)'),
    'anel pintado por cima da barra voltou');
  const glassNova = appCss.match(/data-theme\^="vidro"\] #bottom-nav button\.nav-nova \{[^}]*\}/)[0];
  assert.ok(!glassNova.includes('0 0 0 var(--nav-nova-ring) var(--bg)'),
    'Liquid Glass com anel pintado por cima da barra');
  /* Respiro/toast: barra + protrusão (19) + anel (6) + folga (10). */
  assert.ok(appJs.includes("(h + 35) + 'px'"),
    'respiro/toast não incluem a protrusão do botão saltado');
  assert.ok(appCss.includes('calc(var(--nav-nova-raise) + var(--nav-nova-ring) + 6px)'),
    'rodapé de Ajustes não sobe além do botão saltado');
  /* Base opaca (temas opacos); o vidro translúcido do "+" é só do
     Liquid Glass desde a v0.5.5 (bloco próprio no fim do arquivo). */
  assert.ok(navNova.includes('backdrop-filter: none'),
    'regra base do botão central com blur (temas opacos mudariam)');
  passed++;
  console.log('ok - v2.3.2: botão central saltado e respiro recalculado (anel supersedido na v0.3.13)');
} catch (e) {
  console.error('FALHOU - v2.3.2\n ', e.message);
  process.exitCode = 1;
}



/* v2.3.3: temporário sem card/bloco de justificadas ("Não se aplicam"
   some); efetivo mantém. Widget/resumo/tipo já escondiam. */
try {
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  assert.ok(!/se aplicam/i.test(appJs),
    'app.js ainda mostra "não se aplicam" para justificadas');
  const cards = appJs.slice(appJs.indexOf('function saldoCardsHTML'),
    appJs.indexOf('function bindSaldoCards'));
  assert.ok(cards.includes('if (s.justEnabled)'),
    'card de justificadas não está condicionado ao vínculo');
  assert.strictEqual((cards.match(/saldo-label">Justificadas/g) || []).length, 1,
    'mais de um card de justificadas (o do temporário voltou)');
  const saldos = appJs.slice(appJs.indexOf('function renderFaltas'),
    appJs.indexOf('function renderList'));
  assert.ok(saldos.includes('(s.justEnabled\n          ? \'<div class="kv-row"><span>Faltas justificadas'),
    'linha de justificadas em Faltas não some no temporário');
  assert.ok(appJs.includes("(d.justEnabled\n        ? '<div class=\"field\"><label for=\"cfg-base-justificada\""),
    'campo de saldo inicial de justificadas aparece sem o direito');
  /* Folha Nova: sem "Consome a cota" e, no temporário, a opção
     justificada nem aparece (editar antiga continua possível). A
     descrição do item Faltas lista os tipos desde a v0.5.4 (saldo só
     no formulário, em destaque). */
  assert.ok(!appJs.includes('Consome a cota'),
    'folha Nova ainda descreve abonada/justificada como "Consome a cota"');
  /* v0.5.0 supersede: justificada virou subtipo; a guarda mudou para
     availableAbsenceKinds (temporário não cria, editar antiga mantém). */
  assert.ok(appJs.includes("if (k === 'justificada' && !settings().justEnabled) {\n        return editingNote && L.absenceKindOf(editingNote) === 'justificada';"),
    'justificada aparece para criar no temporário ou some ao editar antiga');
  passed++;
  console.log('ok - v2.3.3: temporário sem card de justificadas');
} catch (e) {
  console.error('FALHOU - v2.3.3\n ', e.message);
  process.exitCode = 1;
}


/* v2.3.4: temporário tentando ligar a justificada recebe a pergunta de
   mudar para efetivo; confirmar aplica o preset inteiro. */
try {
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const handler = appJs.slice(appJs.indexOf("var justToggle = $('cfg-just-enabled')"),
    appJs.indexOf("['cfg-just-quota'"));
  assert.ok(handler.includes('L.requestJustEnabled(draftSettings, wantEnabled)'),
    'interruptor da justificada sem a regra do temporário');
  assert.ok(handler.includes("confirmDialog('Mudar para servidor efetivo?'"),
    'sem confirmação ao temporário tentar ativar justificada');
  assert.ok(handler.includes("'Mudar para efetivo', 'Manter temporário'"),
    'confirmação sem as opções mudar/manter');
  assert.ok(handler.includes("L.applyPreset(draftSettings, 'efetivo')"),
    'confirmar não aplica o preset de efetivo inteiro');
  passed++;
  console.log('ok - v2.3.4: temporário só ativa justificada virando efetivo');
} catch (e) {
  console.error('FALHOU - v2.3.4\n ', e.message);
  process.exitCode = 1;
}


/* v2.3.5: splash de abertura usa o asset do pacote de ícones sobre
   #1A3044, sem flash branco (windowBackground nos dois styles). */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const index = read('shared/www/index.html');
  const appCss = read('shared/www/app.css');
  const appJs = read('shared/www/app.js');
  assert.ok(index.includes('id="splash"') && index.includes('src="splash.png"'),
    'splash do app sem o asset splash.png');
  assert.ok(index.includes('aria-hidden="true"'), 'splash sem aria-hidden');
  assert.ok(fs.existsSync(path.join(__dirname, '../shared/www/splash.png')),
    'shared/www/splash.png ausente');
  assert.ok(appCss.includes('background: var(--splash-bg)'),
    'splash sem a cor fixa do pacote');
  assert.ok(css.includes('--splash-bg: #1a3044'), 'token da splash fora de #1a3044');
  assert.ok(appJs.includes('dismissSplash') &&
    appJs.includes('prefers-reduced-motion'), 'splash sem dispensa/reduced-motion');
  for (const f of ['android/res/values/styles.xml',
                   'android/res/values-v31/styles.xml']) {
    assert.ok(read(f).includes(
      '<item name="android:windowBackground">#1A3044</item>'),
      f + ' sem windowBackground da splash (flash branco)');
  }
  assert.ok(read('android/res/values-v31/styles.xml').includes(
    'windowSplashScreenAnimatedIcon">@drawable/splash_icon'),
    'splash do sistema sem o asset');
  assert.ok(read('android/build.sh').includes('cp ../shared/www/splash.png'),
    'build Android não copia splash.png');
  passed++;
  console.log('ok - v2.3.5: splash com asset do pacote, sem flash branco');
} catch (e) {
  console.error('FALHOU - v2.3.5\n ', e.message);
  process.exitCode = 1;
}

/* v2.3.6: seção Sobre com asset de identidade, versão da constante
   compartilhada (sem divergir de manifesto/build.sh) e isenção. */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const L = require('../shared/www/logic.js');
  const appJs = read('shared/www/app.js');
  const about = appJs.slice(appJs.indexOf('Sobre: só leitura'),
    appJs.indexOf("$('settings-body').innerHTML"));
  assert.ok(about.includes('if (!firstRun)'),
    'Sobre deveria ficar fora do primeiro acesso');
  assert.ok(about.includes('<img src="splash.png"') &&
    about.includes('Ícone do Anotações do Ponto'),
    'Sobre sem o asset de identidade com alt');
  assert.ok(about.includes('Caderno pessoal offline para anotações do ponto eletrônico'),
    'Sobre sem a linha do que o app é');
  assert.ok(about.includes("L.APP_VERSION") && about.includes('L.APP_VERSION_CODE'),
    'Sobre não exibe a versão da constante compartilhada');
  assert.ok(!/v\d+\.\d+\.\d+/.test(about),
    'versão escrita à mão na seção Sobre');
  const manifest = read('android/AndroidManifest.xml');
  const buildSh = read('android/build.sh');
  assert.ok(manifest.includes('android:versionName="' + L.APP_VERSION + '"') &&
    manifest.includes('android:versionCode="' + L.APP_VERSION_CODE + '"'),
    'constante de versão diverge do manifesto Android');
  assert.ok(buildSh.includes('--version-name ' + L.APP_VERSION) &&
    buildSh.includes('--version-code ' + L.APP_VERSION_CODE),
    'constante de versão diverge do build.sh');
  const disclaimer = L.ABOUT_DISCLAIMER.join(' ');
  for (const trecho of ['caderno pessoal de anotações',
                        'não é um sistema oficial do empregador',
                        'não substitui o registro oficial de ponto',
                        'referência calculada',
                        'Confira sempre as regras do seu vínculo',
                        'dados ficam só neste aparelho',
                        'backup']) {
    assert.ok(disclaimer.includes(trecho),
      'isenção sem o trecho: ' + trecho);
  }
  assert.ok(about.includes('L.ABOUT_DISCLAIMER'),
    'Sobre não renderiza a isenção da constante');
  passed++;
  console.log('ok - v2.3.6: Sobre com identidade, versão e isenção');
} catch (e) {
  console.error('FALHOU - v2.3.6\n ', e.message);
  process.exitCode = 1;
}

/* v2.3.7: contato do desenvolvedor na seção Sobre — nome e e-mail por
   extenso, mailto com assunto, e os dois nativos interceptando só
   esse endereço para o app de e-mail (sem permissão nova). */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const L = require('../shared/www/logic.js');
  assert.strictEqual(L.DEVELOPER_NAME, 'Lucas Oliveira');
  assert.strictEqual(L.DEVELOPER_EMAIL, 'lucasoliveira.dev@pm.me');
  assert.strictEqual(L.DEVELOPER_MAILTO,
    'mailto:lucasoliveira.dev@pm.me?subject=' +
    encodeURIComponent('Anotações do Ponto — contato'));
  const appJs = read('shared/www/app.js');
  const about = appJs.slice(appJs.indexOf('Sobre: só leitura'),
    appJs.indexOf("$('settings-body').innerHTML"));
  assert.ok(about.includes('Desenvolvido por') &&
    about.includes('L.DEVELOPER_NAME') && about.includes('L.DEVELOPER_EMAIL') &&
    about.includes('href="' + "' + esc(L.DEVELOPER_MAILTO)"),
    'Sobre sem contato do desenvolvedor com mailto da constante');
  assert.ok(about.includes('aria-label="Enviar e-mail para '),
    'link de e-mail sem aria-label claro');
  const css = read('shared/www/app.css');
  const emailCss = css.slice(css.indexOf('.about-email {'),
    css.indexOf('.about-email:focus-visible'));
  assert.ok(emailCss.includes('min-height: 48px') &&
    emailCss.includes('overflow-wrap: anywhere') &&
    emailCss.includes('color: var(--accent)'),
    'e-mail sem alvo de 48px/quebra de linha/cor por token');
  assert.ok(read('android/src/click/oliveira/anotacoesponto/MainActivity.java')
    .includes('url.startsWith("mailto:lucasoliveira.dev@pm.me")'),
    'Android não intercepta o mailto do desenvolvedor');
  assert.ok(read('android/AndroidManifest.xml')
    .includes('android.intent.action.SENDTO'),
    'manifesto sem queries SENDTO/mailto');
  assert.ok(read('ios/AnotacoesDoPonto/WebViewController.swift')
    .includes('hasPrefix("mailto:lucasoliveira.dev@pm.me")'),
    'iOS não intercepta o mailto do desenvolvedor');
  passed++;
  console.log('ok - v2.3.7: contato do desenvolvedor com mailto');
} catch (e) {
  console.error('FALHOU - v2.3.7\n ', e.message);
  process.exitCode = 1;
}

/* v2.3.8: ordem da seção Sobre — identidade, versão, contato do
   desenvolvedor logo abaixo da versão, isenção por último. */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const appJs = read('shared/www/app.js');
  const about = appJs.slice(appJs.indexOf('Sobre: só leitura'),
    appJs.indexOf("$('settings-body').innerHTML"));
  const iVersion = about.indexOf('about-version');
  const iContact = about.indexOf('about-contact');
  const iDisclaimer = about.indexOf('L.ABOUT_DISCLAIMER');
  assert.ok(iVersion >= 0 && iContact > iVersion && iDisclaimer > iContact,
    'ordem do Sobre quebrada: esperado versão < contato < isenção');
  assert.strictEqual(about.split('about-contact').length - 1, 1,
    'contato duplicado na seção Sobre');
  passed++;
  console.log('ok - v2.3.8: contato logo abaixo da versão no Sobre');
} catch (e) {
  console.error('FALHOU - v2.3.8\n ', e.message);
  process.exitCode = 1;
}

/* v2.3.9: "Desenvolvido por" e e-mail colados no Sobre — o texto do
   link encosta no topo do alvo de 48px (sem o respiro do centro) e a
   margem negativa devolve o espaço até a isenção como estava. */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const css = read('shared/www/app.css');
  const emailCss = css.slice(css.indexOf('.about-email {'),
    css.indexOf('.about-email:focus-visible'));
  assert.ok(emailCss.includes('align-items: flex-start') &&
    !emailCss.includes('align-items: center'),
    'e-mail não está encostado no topo do alvo (gap com o Desenvolvido por)');
  assert.ok(emailCss.includes('min-height: 48px'),
    'alvo de toque do e-mail encolheu');
  assert.ok(/margin-bottom:\s*-\d+px/.test(emailCss),
    'sem compensação do alvo crescendo para baixo até a isenção');
  assert.ok(css.includes('.settings-section p.about-dev { margin: 0; }'),
    'Desenvolvido por ganhou margem');
  passed++;
  console.log('ok - v2.3.9: Desenvolvido por e e-mail sem espaçamento');
} catch (e) {
  console.error('FALHOU - v2.3.9\n ', e.message);
  process.exitCode = 1;
}


/* v2.3.10: voltar/fechar/setas de vigência são SVG (sem glifo solto
   desalinhado no círculo) e os rodapés fixos usam o material da barra
   de navegação, sem linha dura — fade do conteúdo sob eles. */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('shared/www/index.html');
  const css = read('shared/www/app.css');
  const appJs = read('shared/www/app.js');
  for (const glyph of ['\u2190', '\u2039', '\u203a', '\u2715']) {
    assert.ok(!html.includes('>' + glyph + '<'),
      'glifo solto ainda no HTML: ' + glyph);
  }
  /* A seta de voltar dos Ajustes saiu na v0.6.1 (navegação por
     abas); fechar/busca/setas de vigência seguem SVG currentColor. */
  assert.ok(!html.includes('id="settings-back"'),
    'seta de voltar dos Ajustes voltou ao HTML');
  assert.ok((html.match(/<svg/g) || []).length >= 6,
    'setas/fechar sem SVG (esperado fechar, busca, 2x vigência)');
  const foot = css.slice(css.indexOf('.settings-foot {'),
    css.indexOf('.settings-section {'));
  assert.ok(foot.includes('background: var(--nav-bg)'),
    'rodapé de Ajustes fora do material da navegação');
  assert.ok(!/border-top:[^;]*solid var\(--border\)/.test(foot),
    'rodapé de Ajustes ainda com linha dura no topo');
  assert.ok(css.includes('.settings-foot::before') &&
    css.includes('.modal-foot::before'),
    'rodapés sem fade do conteúdo');
  const modalFoot = css.slice(css.indexOf('.modal-foot {'),
    css.indexOf('.modal-subtitle'));
  assert.ok(!/border-top:[^;]*solid var\(--border\)/.test(modalFoot),
    'rodapé do modal ainda com linha dura no topo');
  assert.ok(appJs.includes("classList.toggle('settings-open'") &&
    css.includes('body.settings-open.settings-dirty #bottom-nav'),
    'barra de navegação não funde com o rodapé dos Ajustes');
  passed++;
  console.log('ok - v2.3.10: seta SVG e rodapé integrado ao material');
} catch (e) {
  console.error('FALHOU - v2.3.10\n ', e.message);
  process.exitCode = 1;
}

/* v0.3.11 — leva pendente aprovada pelo dono:
   1) barra Cancelar/Salvar dos Ajustes só com alteração (dirty);
   2) filtros Status/Tipo como seletores lado a lado (sem chips
      roláveis), menu ancorado com listbox/option e ✓;
   3) botão central mais pra dentro (~19px acima, resto dentro);
   4) aba ativa da barra inferior lendo de imediato. */
try {
  const read = f => fs.readFileSync(path.join(__dirname, '../', f), 'utf8');
  const html = read('shared/www/index.html');
  const css = read('shared/www/app.css');
  const appJs = read('shared/www/app.js');

  /* 1) Rodapé condicional: visibilidade pelo dirty normalizado,
     primeiro acesso sempre com "Começar", fusão com a navegação só
     quando a barra está presente. */
  assert.ok(appJs.includes('function syncSettingsFoot()') &&
    appJs.includes('L.settingsChanged('),
    'rodapé dos Ajustes sem sincronização pelo dirty');
  assert.ok(appJs.includes("firstRun || settingsDirty()"),
    'primeiro acesso pode ficar sem o Começar');
  assert.ok(appJs.includes("classList.toggle('settings-dirty'"),
    'body sem marca de rascunho sujo');
  assert.ok(css.includes('body.settings-open.settings-dirty #bottom-nav'),
    'navegação funde com rodapé mesmo sem barra presente');
  assert.ok(css.includes('@keyframes settings-foot-in'),
    'barra surge sem transição');
  assert.ok(appJs.includes("oninput") && appJs.includes('syncSettingsFoot'),
    'digitar num campo não revela a barra na hora');

  /* 2) Seletores: HTML com os dois campos + menu, sem fileiras de
     chips roláveis; JS com listbox/option, aria-expanded/selected,
     voltar fecha o menu e temporário sem justificada. */
  for (const id of ['filter-status-btn', 'filter-type-btn', 'filter-menu',
                    'filter-status-value', 'filter-type-value']) {
    assert.ok(html.includes('id="' + id + '"'), 'seletor de filtro ausente: ' + id);
  }
  assert.ok(!html.includes('class="chips"') && !html.includes('filter-row'),
    'fileiras de chips roláveis voltaram ao HTML');
  assert.ok(!/\.chips \{[^}]*overflow-x/.test(css),
    'CSS ainda tem scroll horizontal de chips');
  assert.ok(appJs.includes('role="listbox"') || html.includes('role="listbox"'),
    'menu de filtro sem listbox');
  assert.ok(appJs.includes('role="option"') && appJs.includes('aria-selected'),
    'opções do menu sem option/aria-selected');
  assert.ok(appJs.includes('aria-expanded'),
    'seletor sem aria-expanded');
  assert.ok(appJs.includes('openFilterMenu'),
    'estado do menu de filtro ausente');
  const backStart = appJs.indexOf('window.__handleBack');
  const back = appJs.slice(backStart,
    appJs.indexOf('document.addEventListener(\'keydown\'', backStart));
  assert.ok(back.indexOf('openFilterMenu') >= 0 &&
    back.indexOf('openFilterMenu') < back.indexOf('settingsOpen'),
    'voltar do Android não fecha o menu de filtro antes da tela');
  assert.ok(css.includes('.filter-select') && css.includes('.filter-menu') &&
    css.includes('.filter-option'),
    'seletores/menu sem estilo');
  assert.ok(!/\.filter-select \{[^}]*white-space:\s*nowrap/.test(css),
    'valor do seletor corta em fonte grande (nowrap)');

  /* 3) Botão central: ~19px acima da linha, resto dentro; respiro
     acompanha (19 + anel 6 + folga 10 = 35). */
  const px = name => Number(css.match(new RegExp(name + ': (\\d+)px'))[1]);
  assert.strictEqual(px('--nav-nova-size'), 56);
  assert.ok(px('--nav-nova-raise') >= 18 && px('--nav-nova-raise') <= 20,
    'protrusão fora de ~19px: ' + px('--nav-nova-raise'));
  assert.ok(px('--nav-nova-raise') < px('--nav-nova-size') / 2,
    'botão ainda meio a meio ou mais pra fora');
  assert.ok(appJs.includes("(h + 35) + 'px'"),
    'respiro/toast não acompanham a nova protrusão');

  /* 4) Aba ativa: peso maior, fundo suave e indicador — sem virar
     botão turquesa sólido competindo com o "+". O anel de 2px
     travado aqui na v0.3.11 foi supersedido na v0.3.12: o dono
     achou a borda ruim e mandou tirar; agora a regressão trava a
     AUSÊNCIA da borda/anel de seleção, mantendo fundo/peso/cor/
     indicador. Foco visível (:focus-visible) segue distinto. */
  const active = css.match(/#bottom-nav button\[aria-current="page"\] \{[^}]*\}/)[0];
  assert.ok(active.includes('font-weight: 800'), 'aba ativa sem peso reforçado');
  assert.ok(active.includes('background: var(--accent-soft)') &&
    active.includes('color: var(--accent)'),
    'aba ativa sem fundo suave/cor de acento');
  assert.ok(!/inset 0 0 0 \d+px/.test(active) && !/border/.test(active),
    'aba ativa voltou a ter borda/anel de seleção');
  assert.ok(css.includes(':focus-visible { outline:'),
    'foco visível de teclado sumiu junto com a borda');
  assert.ok(!active.includes('var(--accent-fill)'),
    'aba ativa virou turquesa sólido (compete com o +)');
  assert.ok(css.includes('#bottom-nav button[aria-current="page"]::after'),
    'aba ativa sem indicador');
  passed++;
  console.log('ok - v0.3.11: barra condicional, seletores, botão mais pra dentro, aba ativa');
} catch (e) {
  console.error('FALHOU - v0.3.11\n ', e.message);
  process.exitCode = 1;
}

/* v0.3.13: borda superior da barra acompanhando o botão — recorte
   curvo (berço) na camada de material, sem linha reta e sem anel
   pintado; aba ativa continua sem borda (v0.3.12). */
try {
  const css = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const nav = css.match(/#bottom-nav \{[^}]*\}/)[0];
  assert.ok(!/border-top/.test(nav) && !/background:/.test(nav),
    'barra voltou a ter borda superior reta ou material sem recorte');
  const material = css.match(/#bottom-nav::before \{[^}]*\}/)[0];
  assert.ok(material.includes('background: var(--nav-bg)') &&
    material.includes('backdrop-filter: blur(var(--blur))'),
    'material da barra fora da camada recortável (blur não acompanha)');
  assert.ok(material.includes('mask-image: radial-gradient(') &&
    material.includes('at 50% calc(var(--nav-nova-size) / 2 - var(--nav-nova-raise))'),
    'recorte curvo ausente ou não ancorado ao centro/topo como o botão');
  /* v0.4.0 supersede: o contorno nítido drop-shadow(0 -1px) desenhava
     também o fundo do recorte, vazando um segmento solto sob o botão
     (captura do dono) — agora nenhum contorno nítido na camada. */
  assert.ok(!material.includes('drop-shadow(0 -1px'),
    'contorno nítido voltou: vaza segmento sob o botão');
  /* Botão continua 19px acima e sem anel pintado (vidro só no
     Liquid Glass, v0.5.5; base opaca nos demais temas). */
  const px = name => Number(css.match(new RegExp(name + ': (\\d+)px'))[1]);
  assert.ok(px('--nav-nova-raise') >= 18 && px('--nav-nova-raise') <= 20,
    'protrusão saiu dos ~19px');
  const navNova = css.match(/#bottom-nav button\.nav-nova \{[^}]*\}/)[0];
  assert.ok(!navNova.includes('var(--nav-nova-ring) var(--bg)') &&
    navNova.includes('backdrop-filter: none'),
    'botão com anel pintado ou blur na regra base');
  /* Aba ativa sem borda (v0.3.12) mantida. */
  const active = css.match(/#bottom-nav button\[aria-current="page"\] \{[^}]*\}/)[0];
  assert.ok(!/inset 0 0 0 \d+px/.test(active) && !/border/.test(active),
    'aba ativa voltou a ter borda/anel de seleção');
  /* Fusão com o rodapé dos Ajustes: recorte sai, sem linha reta. */
  assert.ok(css.includes('body.settings-open.settings-dirty #bottom-nav::before') &&
    css.includes('-webkit-mask-image: none; mask-image: none; filter: none;'),
    'rodapé fundido recria linha/recorte na navegação');
  passed++;
  console.log('ok - v0.3.13: recorte curvo da barra abraçando o botão, sem linha reta');
} catch (e) {
  console.error('FALHOU - v0.3.13\n ', e.message);
  process.exitCode = 1;
}

/* v0.4.0: sem borda vazando sob o botão; Corinthians monocromático;
   seletor de mês no material de cada tema; Nesta vigência dinâmico. */
try {
  const appCss = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../shared/www/index.html'), 'utf8');
  /* 1) Nenhum contorno nítido na camada recortada da barra: era ele que
     desenhava o fundo do berço como segmento solto sob o "+". */
  const material = appCss.match(/#bottom-nav::before \{[^}]*\}/)[0];
  assert.ok(!/drop-shadow\(0 -1px/.test(material),
    'drop-shadow nítido na barra vaza segmento sob o botão');
  assert.ok(material.includes('mask-image: radial-gradient('),
    'berço curvo sumiu junto com o contorno');
  /* Vão do berço preenchido com o material da barra (blur no vidro):
     borda de card atrás não vaza nítida ao redor do botão. */
  const fill = appCss.match(/\.nav-notch-fill \{[^}]*\}/)[0];
  assert.ok(fill.includes('background: var(--nav-bg)') &&
    fill.includes('backdrop-filter: blur(var(--blur))') &&
    indexHtml.includes('class="nav-notch-fill"'),
    'vão do berço sem preenchimento no material da barra');
  /* 2) Corinthians: cores de tipo monocromáticas (cinza/branco);
     alerta/perigo podem manter cor (destaque de verdade). */
  const cor = themes['corinthians'];
  const gray = c => {
    const rgb = parseColor(c);
    return rgb && Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) < 0.02;
  };
  for (const t of L.TYPE_ORDER.concat(['resumo', 'documentos'])) {
    assert.ok(gray(cor['--type-' + t]),
      'Corinthians: --type-' + t + ' colorido (' + cor['--type-' + t] + ')');
  }
  for (const tok of ['--accent', '--accent-fill', '--fab-bg', '--focus',
                     '--pending-border', '--pending-text', '--ok-text']) {
    assert.ok(gray(cor[tok]), 'Corinthians: ' + tok + ' colorido (' + cor[tok] + ')');
  }
  /* 3) Seletor de mês: mês do topo tocável nos três cabeçalhos e
     modal no material do tema (vidro = blur; opaco = sem blur). */
  assert.ok(indexHtml.includes('id="period-label-btn"') &&
    indexHtml.includes('id="list-period-btn"'),
    'mês do topo não é tocável (Início/Anotações)');
  assert.ok(appJs.includes('openMonthPicker') && appJs.includes('monthWheelOptions'),
    'seletor de mês ausente no app.js');
  assert.ok(appCss.includes('.month-wheel-item') && appCss.includes('min-height: 48px'),
    'itens da roda do seletor de mês sem alvo de 48px');
  const modal = appCss.match(/\.modal \{[^}]*\}/)[0];
  assert.ok(modal.includes('background-color: var(--modal-bg)') &&
    modal.includes('backdrop-filter: blur(var(--blur))'),
    'modal do seletor fora do material por tema');
  assert.ok(themes['vidro-escuro']['--blur'] !== '0px' &&
    parseColor(themes['vidro-escuro']['--modal-bg'])[3] < 1,
    'Liquid Glass sem translucidez/blur no modal');
  /* --modal-bg do escuro herda var(--surface-strong) da raiz: resolve. */
  const escuroModal = themes['escuro']['--modal-bg'] ||
    themes['escuro']['--surface-strong'];
  assert.strictEqual(parseColor(escuroModal)[3], 1,
    'tema opaco com modal translúcido');
  /* 4) Nesta vigência dinâmico: sem vitrine fixa de três tipos. */
  assert.ok(appJs.includes('vigenciaSummary'),
    'Nesta vigência não usa a priorização da lógica pura');
  assert.ok(!appJs.includes("var rows = [\n      { type: 'hora_extra'"),
    'vitrine fixa hora extra/compensada/atestado continua no Início');
  passed++;
  console.log('ok - v0.4.0: sem vazamento sob o botão, Corinthians monocromático, seletor de mês, vigência dinâmica');
} catch (e) {
  console.error('FALHOU - v0.4.0\n ', e.message);
  process.exitCode = 1;
}

/* v0.4.1: roda seletora de mês — sem contorno, snap, banda por token
   (Corinthians monocromático), acessibilidade e sem lista antiga. */
try {
  const appCss = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  assert.ok(!appCss.includes('.month-list') && !appJs.includes('monthOptions'),
    'lista antiga do seletor de mês continua no código');
  const wheel = appCss.match(/\.month-wheel \{[^}]*\}/)[0];
  assert.ok(wheel.includes('scroll-snap-type: y mandatory') &&
    wheel.includes('overscroll-behavior: contain') &&
    wheel.includes('mask-image: linear-gradient'),
    'roda sem snap/contenção/fade nas pontas');
  assert.ok(!/border/.test(wheel), 'roda com contorno/caixa');
  const band = appCss.match(/\.month-wheel-band \{[^}]*\}/)[0];
  assert.ok(band.includes('color-mix(in srgb, var(--accent) 14%') &&
    !/border:/.test(band),
    'banda da roda fora do token ou com borda pesada');
  const gray = c => {
    const rgb = parseColor(c);
    return rgb && Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) < 0.02;
  };
  assert.ok(gray(themes['corinthians']['--accent-soft']) &&
    gray(themes['corinthians']['--accent']),
    'Corinthians: banda/destaque da roda coloridos');
  assert.ok(appJs.includes("openModal('Mês de referência'") &&
    appJs.includes('Role para escolher a vigência') &&
    appJs.includes('id="wheel-cancel">Cancelar') &&
    appJs.includes('id="wheel-confirm">Confirmar'),
    'roda sem título/dica/Cancelar/Confirmar do protótipo');
  assert.ok(appJs.includes('role="listbox"') &&
    appJs.includes('aria-activedescendant') &&
    appJs.includes("'ArrowDown'") && appJs.includes("'Enter'") &&
    appJs.includes('prefers-reduced-motion'),
    'roda sem aria/teclado/movimento reduzido');
  assert.ok(appJs.includes('wheelItemStyle'),
    'escala dinâmica da roda não usa a lógica pura');
  passed++;
  console.log('ok - v0.4.1: roda seletora de mês sem contorno, snap e banda por tema');
} catch (e) {
  console.error('FALHOU - v0.4.1\n ', e.message);
  process.exitCode = 1;
}



try {
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../shared/www/index.html'), 'utf8');
  assert.ok(indexHtml.includes('data-nav="faltas">Faltas'),
    'barra inferior sem aba Faltas');
  assert.ok(!indexHtml.includes('data-nav="saldos"'),
    'aba Saldos antiga continua na barra');
  assert.ok(appJs.includes('availableAbsenceKinds') &&
    appJs.includes('f-absence-kind') && appJs.includes('f-absence-reason'),
    'formulário de Falta sem subtipos/motivo');
  assert.ok(appJs.includes('f-atestado-period'),
    'atestado sem escolha de período');
  assert.ok(appJs.includes('faltasSummary'),
    'aba Faltas não usa o compilado por subtipo');
  assert.ok(css.includes('--type-falta') && !css.includes('--type-abonada'),
    'token de cor do tipo falta ausente/antigo presente');
  passed++;
  console.log('ok - v0.5.0: aba Faltas, subtipos e período do atestado');
} catch (e) {
  console.error('FALHOU - v0.5.0\n ', e.message);
  process.exitCode = 1;
}


try {
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../shared/www/index.html'), 'utf8');
  const iDoc = indexHtml.indexOf('id="btn-documentos"');
  const iRes = indexHtml.indexOf('id="btn-resumo"');
  const iPend = indexHtml.indexOf('id="pending-highlight"');
  assert.ok(iDoc > -1 && iRes > iDoc && iPend > iRes,
    'Documentos/Resumo fora do topo do Início (antes da pendência, Documentos à esquerda)');
  assert.strictEqual(indexHtml.split('id="btn-documentos"').length - 1, 1,
    'Documentos duplicado fora do Início');
  assert.ok(!appJs.includes('faltas-resumo') && !appJs.includes('faltas-documentos'),
    'Documentos/Resumo continuam aparecendo na aba Faltas');
  assert.ok(appJs.includes('r.label || L.TYPES[r.type].label'),
    'render do Nesta vigência sem trava de rótulo');
  passed++;
  console.log('ok - v0.5.1: Documentos/Resumo só no topo do Início; rótulo do Nesta vigência');
} catch (e) {
  console.error('FALHOU - v0.5.1\n ', e.message);
  process.exitCode = 1;
}


try {
  const appJs = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  assert.ok(appJs.includes('L.allowsMultiDay(draft)'),
    'formulário não consulta allowsMultiDay (abonada sem vários dias)');
  assert.ok(appJs.includes('canMulti ? multiDaySwitchHTML()'),
    'interruptor Vários dias aparece mesmo para abonada');
  passed++;
  console.log('ok - v0.5.2: abonada sem opção Vários dias no formulário');
} catch (e) {
  console.error('FALHOU - v0.5.2\n ', e.message);
  process.exitCode = 1;
}

try {
  const appCss2 = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs2 = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  /* Selo Resolvida sobre o card: par --ok-text/--surface já entra nos
     PAIRS de contraste AA de todos os temas (acima). Aqui trava a
     grade que alinha as tags de pendência numa coluna fixa. */
  assert.ok(/\.vigencia-row \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) clamp\(/.test(appCss2),
    'Nesta vigência sem grade de colunas fixas (tags desalinhadas)');
  assert.ok(/\.v-pending \{[^}]*grid-column: 2/.test(appCss2),
    'tag pendente fora da coluna fixa');
  assert.ok(/\.vigencia-row \.v-value \{[^}]*grid-column: 3/.test(appCss2),
    'contagem fora da coluna da direita');
  assert.ok(appCss2.includes('.kv-row.faltas-row') &&
    appJs2.includes('kv-row faltas-row'),
    'compilado da aba Faltas sem a mesma grade');
  passed++;
  console.log('ok - v0.5.3: selo Resolvida com contraste e tags alinhadas em grade');
} catch (e) {
  console.error('FALHOU - v0.5.3\n ', e.message);
  process.exitCode = 1;
}

/* v0.5.4: cabeçalho superior único nas abas com vigência (Início,
   Anotações, Faltas): título da aba + subtítulo de vigência tocável
   (roda de meses) + setas anterior/próxima no mesmo lugar. Ajustes
   com a mesma tipografia/espaçamento de título. */
try {
  const appCss3 = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  const appJs3 = fs.readFileSync(path.join(__dirname, '../shared/www/app.js'), 'utf8');
  const indexHtml3 = fs.readFileSync(path.join(__dirname, '../shared/www/index.html'), 'utf8');
  const count = (hay, needle) => hay.split(needle).length - 1;
  assert.strictEqual(count(indexHtml3, 'class="app-head"'), 3,
    'cabeçalho único (.app-head) não está nas três abas com vigência');
  assert.strictEqual(count(indexHtml3, 'class="period-nav"'), 3,
    'setas de vigência não estão nas três abas');
  assert.strictEqual(count(indexHtml3, 'class="period-range-btn"'), 3,
    'subtítulo de vigência tocável não está nas três abas');
  for (const title of ['<h1>Início</h1>', '<h1>Anotações</h1>', '<h1>Faltas</h1>']) {
    assert.ok(indexHtml3.includes(title), 'título de aba ausente: ' + title);
  }
  for (const id of ['id="faltas-period-btn"', 'id="faltas-period-label"',
                    'id="btn-prev-3"', 'id="btn-next-3"']) {
    assert.ok(indexHtml3.includes(id), 'Faltas sem ' + id + ' no cabeçalho');
  }
  assert.ok(!indexHtml3.includes('home-head') &&
    !indexHtml3.includes('view-head') &&
    !indexHtml3.includes('class="logo"'),
    'cabeçalhos antigos (home-head/view-head/logo) continuam no HTML');
  assert.ok(!appJs3.includes('saldos-head'),
    'cabeçalho antigo da aba Faltas continua no app.js');
  assert.ok(appJs3.includes("$('faltas-period-btn').addEventListener('click', openMonthPicker)") &&
    appJs3.includes("$('btn-prev-3').addEventListener('click'") &&
    appJs3.includes("$('btn-next-3').addEventListener('click'") &&
    appJs3.includes("$('faltas-period-label').textContent"),
    'Faltas: roda/setas do cabeçalho não ligados no app.js');
  assert.ok(/\.app-head \{ display: flex; gap: 10px; align-items: center; \}/.test(appCss3),
    '.app-head sem o layout único');
  assert.ok(/\.view h1 \{ font-size: 24px;[^}]*font-weight: 800/.test(appCss3) &&
    /\.settings-head h2 \{ margin: 0; font-size: 24px; font-weight: 800/.test(appCss3),
    'título dos Ajustes fora da tipografia do padrão');
  assert.ok(/\.settings-head \{[^}]*padding: calc\(20px \+ env\(safe-area-inset-top/.test(appCss3),
    'Ajustes com espaçamento superior diferente do padrão');
  /* Folha Nova: item Faltas lista os tipos (sem saldo); o saldo é
     destaque no topo do formulário, logo abaixo do seletor de tipo. */
  assert.ok(appJs3.includes('L.absenceKindsDescription(settings())'),
    'folha Nova não lista os tipos de falta');
  assert.ok(!appJs3.includes('typeAvailabilityDescription(t, state.notes'),
    'folha Nova ainda mostra saldo no item Faltas');
  assert.ok(appJs3.includes('class="balance-highlight" id="f-balance"'),
    'formulário de Falta sem destaque de saldo');
  assert.ok(appCss3.includes('.balance-highlight'),
    'destaque de saldo sem estilo próprio');
  passed++;
  console.log('ok - v0.5.4: cabeçalho único nas abas, Faltas com setas e roda');
} catch (e) {
  console.error('FALHOU - v0.5.4\n ', e.message);
  process.exitCode = 1;
}

/* v0.5.5: Liquid Glass de verdade no botão central "+" e nos modais
   (pedido do dono: transparência do vidro estilo Apple nos dois).
   Supersede a exceção opaca da v2.3.2 — o berço curvo da barra
   (v0.3.13) + vão preenchido (v0.4.0) já impedem a linha da barra de
   vazar por trás do botão. Temas opacos não mudam. */
try {
  const appCss5 = fs.readFileSync(path.join(__dirname, '../shared/www/app.css'), 'utf8');
  for (const id of ['vidro-claro', 'vidro-escuro']) {
    const fab = parseColor(themes[id]['--fab-bg']);
    assert.ok(fab[3] >= 0.35 && fab[3] <= 0.65,
      id + ': "+" fora do vidro translúcido (alfa ' + fab[3] + ')');
    assert.ok(themes[id]['--fab-sheen'].includes('linear-gradient'),
      id + ': "+" sem brilho especular de vidro');
    assert.ok(parseColor(themes[id]['--fab-border'])[3] >= 0.8,
      id + ': "+" sem borda especular perceptível');
    const modal = parseColor(themes[id]['--modal-bg']);
    assert.ok(modal[3] <= 0.6,
      id + ': modal quase opaco (alfa ' + modal[3] + ')');
    assert.ok(parseInt(themes[id]['--backdrop-blur'], 10) >= 2,
      id + ': véu do modal sem blur próprio');
  }
  /* Temas opacos: botão sólido, sem sheen, modal sólido, véu sem blur. */
  for (const id of ['claro', 'escuro', 'amoled', 'alto-contraste', 'corinthians']) {
    assert.strictEqual(parseColor(themes[id]['--fab-bg'])[3], 1,
      id + ': botão central translúcido fora do Liquid Glass');
    assert.ok(!themes[id]['--fab-sheen'] || themes[id]['--fab-sheen'] === 'none',
      id + ': botão central com sheen fora do Liquid Glass');
    assert.ok(!themes[id]['--backdrop-blur'] ||
      parseInt(themes[id]['--backdrop-blur'], 10) === 0,
      id + ': véu com blur fora do Liquid Glass');
  }
  /* Blur do "+" só na regra do vidro; a base segue sem blur. */
  const glassNova5 = appCss5.match(
    /data-theme\^="vidro"\] #bottom-nav button\.nav-nova \{[^}]*\}/)[0];
  assert.ok(glassNova5.includes('backdrop-filter: blur(var(--blur)) saturate(var(--saturate))'),
    '"+" do Liquid Glass sem blur+saturação');
  const baseNova5 = appCss5.match(/#bottom-nav button\.nav-nova \{[^}]*\}/)[0];
  assert.ok(baseNova5.includes('backdrop-filter: none'),
    'regra base do "+" com blur (temas opacos mudariam)');
  /* Modais/folhas/menus no material de vidro: folha, rodapé, menu dos
     seletores e véu com blur por token. */
  const modal5 = appCss5.match(/\.modal \{[^}]*\}/)[0];
  assert.ok(modal5.includes('background-color: var(--modal-bg)') &&
    modal5.includes('background-image: var(--modal-sheen)') &&
    modal5.includes('backdrop-filter: blur(var(--blur)) saturate(var(--saturate))'),
    'modal fora do vidro (fundo/sheen/blur)');
  const backdrop5 = appCss5.match(/\.backdrop \{[^}]*\}/)[0];
  assert.ok(backdrop5.includes('backdrop-filter: blur(var(--backdrop-blur))'),
    'véu do modal sem blur por token');
  const filterMenu5 = appCss5.match(/\.filter-menu \{[^}]*\}/)[0];
  assert.ok(filterMenu5.includes('background: var(--modal-bg)') &&
    filterMenu5.includes('backdrop-filter: blur(var(--blur))'),
    'menu dos seletores fora do material do modal');
  /* Sem backdrop-filter: botão e modal voltam a quase opacos. */
  const fallback5 = css.slice(css.indexOf('@supports not'));
  assert.ok((fallback5.match(/--fab-bg: rgba\([^)]*\.9[0-9]\)/g) || []).length >= 2 &&
    (fallback5.match(/--modal-bg: rgba\([^)]*\.9[0-9]\)/g) || []).length >= 2,
    'fallback sem backdrop-filter não volta botão/modal a quase opacos');
  passed++;
  console.log('ok - v0.5.5: vidro Apple no botão central e nos modais, só no Liquid Glass');
} catch (e) {
  console.error('FALHOU - v0.5.5\n ', e.message);
  process.exitCode = 1;
}


try {
  /* v0.6.0: auditoria de proporções (itens 1–15 aprovados pelo dono)
     + folga aniversário de um dia só. Trava os desvios de ritmo. */
  const appJs6 = fs.readFileSync('shared/www/app.js', 'utf8');
  const appCss6 = fs.readFileSync('shared/www/app.css', 'utf8');
  /* 1/2: rótulos curtos nos pares de botões (não quebram/esticam).
     O item 1 (cartão de pendência) foi superado na v0.6.2: o cartão
     virou referência compacta clicável (teste v0.6.2 abaixo). */
  assert.ok(!appJs6.includes('Exportar backup</button>') &&
    appJs6.includes('id="cfg-export">Exportar</button>') &&
    appJs6.includes('id="cfg-import">Importar</button>'),
    'Backup com rótulos que quebram o par');
  /* 3: bolinhas de cota nos dois cartões de saldo. */
  assert.ok(!appJs6.includes('asButtons ? \'\' : quotaMarkersHTML'),
    'bolinhas só num dos cartões de saldo');
  /* 4: linhas da vigência sem mínimo fixo na contagem. */
  assert.ok(!appCss6.includes('minmax(72px, auto)'),
    'contagem da vigência ainda com mínimo de 72px');
  /* 6: descrição curta do item Faltas (lógica). */
  assert.strictEqual(L.absenceKindsDescription(L.defaultSettings()),
    'Abonada, justificada e outras faltas');
  /* 9: Documentos com Abrir + menu, sem grade 2x2. */
  assert.ok(appJs6.includes('data-doc="menu"') &&
    appJs6.includes('function openDocMenu'),
    'Documentos sem ação principal + menu');
  assert.ok(!appJs6.includes('data-doc="print"'),
    'Documentos ainda com 4 botões por PDF');
  /* 10: detalhe com par Editar/Excluir. */
  assert.ok(appJs6.includes('detail-actions-pair'),
    'detalhe sem Editar/Excluir lado a lado');
  /* 11: menu do card em 48px. */
  const menuItem = appCss6.match(/\.menu-item \{[^}]*\}/)[0];
  assert.ok(menuItem.includes('min-height: 48px'),
    'menu do card fora do ritmo de 48px');
  /* 12: roda mais baixa. */
  assert.ok(appCss6.includes('--wheel-h: min(300px, 44dvh)'),
    'roda de meses ainda alta com vão');
  /* 13: campos numéricos curtos. */
  assert.ok(appCss6.includes('.field-short input { max-width: 140px; }') &&
    (appJs6.match(/field field-short/g) || []).length >= 4,
    'campos numéricos curtos em largura total');
  /* 14: card da lista compacto, ação pela largura do conteúdo. */
  assert.ok(appCss6.includes('.note-actions .btn { flex: none;'),
    'botão do card ainda em largura total');
  /* Folga aniversário: aviso de um dia só no formulário. */
  assert.ok(appJs6.includes('só uma por ano-calendário'),
    'formulário sem aviso da folga aniversário');
  passed++;
  console.log('ok - v0.6.0: proporções da auditoria e folga aniversário um dia só');
} catch (e) {
  console.error('FALHOU - v0.6.0\n ', e.message);
  process.exitCode = 1;
}


try {
  /* v0.6.1: captura do dono mostrou que colunas `auto` são calculadas
     por linha — "1 registro" empurrava a pílula mais que "1 dia".
     Pílula e contagem vivem em colunas de largura fixa (clamp sobre a
     largura do painel, igual em toda linha), a pílula ocupa a coluna
     inteira e os textos quebram dentro dela em fonte grande, sem
     desalinhar as bordas. Mesmo desenho no compilado de Faltas. */
  const appCss61 = fs.readFileSync('shared/www/app.css', 'utf8');
  const cols61 = 'grid-template-columns: minmax(0, 1fr) ' +
    'clamp(80px, 28%, 100px) clamp(68px, 25%, 88px)';
  assert.ok(appCss61.includes(cols61),
    'colunas fixas da pílula/contagem ausentes');
  assert.strictEqual(appCss61.split(cols61).length - 1, 2,
    'Início e Faltas precisam das mesmas colunas fixas');
  assert.ok(!/\.vigencia-row \{[^}]*grid-template-columns:[^}]*\bauto\b/.test(appCss61) &&
    !/\.kv-row\.faltas-row \{[^}]*grid-template-columns:[^}]*\bauto\b/.test(appCss61),
    'coluna auto voltou (largura por linha desalinha a pílula)');
  const pending61 = appCss61.match(/\.v-pending \{[^}]*\}/)[0];
  assert.ok(pending61.includes('grid-column: 2') &&
    pending61.includes('justify-self: stretch') &&
    pending61.includes('text-align: center') &&
    pending61.includes('overflow-wrap: break-word') &&
    !pending61.includes('white-space: nowrap'),
    'pílula não ocupa a coluna fixa com quebra controlada');
  assert.ok(/\.vigencia-row \.v-value \{[^}]*grid-column: 3[^}]*text-align: right[^}]*overflow-wrap: break-word/.test(appCss61),
    'contagem do Início fora da coluna fixa da direita');
  assert.ok(/\.kv-row\.faltas-row \.kv-value \{[^}]*grid-column: 3[^}]*overflow-wrap: break-word/.test(appCss61),
    'contagem de Faltas fora da coluna fixa da direita');
  /* Ajustes sem seta de voltar (navegação por abas): trocar de aba
     com rascunho sujo pede confirmação de descarte e restaura o
     salvo/prévia de tema; limpo troca direto. Primeiro acesso sem
     abas e com o Começar. */
  const indexHtml61 = fs.readFileSync('shared/www/index.html', 'utf8');
  const appJs61 = fs.readFileSync('shared/www/app.js', 'utf8');
  assert.ok(!indexHtml61.includes('settings-back') &&
    !appJs61.includes('settings-back') &&
    !appCss61.includes('#settings-back'),
    'botão/seta de voltar dos Ajustes ainda existe');
  assert.ok(appJs61.includes('requestCloseSettings(function () { showView(dest); })'),
    'trocar de aba com Ajustes abertos não passa pela proteção de rascunho');
  const req61 = appJs61.slice(appJs61.indexOf('function requestCloseSettings'),
    appJs61.indexOf('function readSettingsForm'));
  assert.ok(req61.includes('if (!settingsDirty())') &&
    req61.includes('closeSettings(true)') &&
    req61.includes('if (onClosed) onClosed()') &&
    req61.includes("confirmDialog('Descartar alterações?'") &&
    req61.includes('if (discard)'),
    'confirmação de descarte ao sair dos Ajustes incompleta');
  assert.ok(appCss61.includes('body.first-run #bottom-nav { display: none; }') &&
    appJs61.includes("firstRun ? 'Começar'"),
    'primeiro acesso perdeu o sem-abas/Começar');
  passed++;
  console.log('ok - v0.6.1: pílulas alinhadas em colunas fixas (Início e Faltas)');
} catch (e) {
  console.error('FALHOU - v0.6.1\n ', e.message);
  process.exitCode = 1;
}

try {
  /* v0.6.2: cartão grande de pendência no Início vira referência
     compacta clicável ("N pendências nesta vigência" + chevron) que
     leva a Anotações filtrada por pendentes; sem pendências, some.
     "Marcar resolvida" rápido sai do Início (fica na lista/detalhe).
     Pendências de vigências anteriores seguem alcançáveis. */
  const appJs62 = fs.readFileSync('shared/www/app.js', 'utf8');
  const appCss62 = fs.readFileSync('shared/www/app.css', 'utf8');
  assert.ok(appJs62.includes('class="panel pending-ref"') &&
    appJs62.includes("L.plural(pending.length, 'pendência', 'pendências')") &&
    appJs62.includes('nesta vigência') &&
    appJs62.includes('pending-ref-chev'),
    'referência compacta de pendências ausente no Início');
  assert.ok(!appJs62.includes('hl-resolve') && !appJs62.includes('hl-all') &&
    !appJs62.includes('pending-title') && !appJs62.includes('pending-detail'),
    'cartão grande de pendência (Marcar resolvida/Pendências (N)) ainda existe');
  const ref62 = appJs62.slice(appJs62.indexOf("$('pending-ref')"),
    appJs62.indexOf("$('pending-ref')") + 260);
  assert.ok(ref62.includes("filterStatus = 'pendentes'") &&
    ref62.includes("filterType = 'todos'") &&
    ref62.includes("showView('anotacoes')"),
    'toque na referência não leva a Anotações filtrada por pendentes');
  assert.ok(appJs62.includes('aria-label="Ver ') &&
    appJs62.includes('em Anotações"'),
    'referência sem rótulo acessível claro');
  assert.ok(!appJs62.includes('Tudo resolvido nesta vigência') &&
    !appJs62.includes('Nenhuma pendência nesta vigência'),
    'sem pendências o cartão deveria sumir, não mostrar painel');
  assert.ok(appCss62.includes('#pending-highlight:empty { display: none; }'),
    'contêiner vazio continua ocupando respiro no Início');
  const refCss62 = appCss62.match(/\n\.pending-ref \{[^}]*\}/)[0];
  assert.ok(refCss62.includes('display: flex') &&
    /min-height: (4[89]|5\d|\d{3})px/.test(refCss62) &&
    refCss62.includes('border-color: var(--pending-border)') &&
    refCss62.includes('width: 100%'),
    'referência compacta sem alvo ≥48px/borda de pendência');
  assert.ok(appJs62.includes('goto-older') &&
    appJs62.includes('de vigências anteriores'),
    'pendências antigas deixaram de ser alcançáveis pelo Início');
  passed++;
  console.log('ok - v0.6.2: referência compacta de pendências no Início');
} catch (e) {
  console.error('FALHOU - v0.6.2\n ', e.message);
  process.exitCode = 1;
}

try {
  /* v0.6.3: a referência compacta de pendências desce para logo
     antes do cartão "Nesta vigência". Ordem do Início: Fecha em X
     dias -> Documentos/Resumo -> saldos -> pendências -> Nesta
     vigência. */
  const indexHtml63 = fs.readFileSync('shared/www/index.html', 'utf8');
  const iProgress = indexHtml63.indexOf('id="home-progress"');
  const iDoc63 = indexHtml63.indexOf('id="btn-documentos"');
  const iRes63 = indexHtml63.indexOf('id="btn-resumo"');
  const iSaldos = indexHtml63.indexOf('id="home-saldos"');
  const iPend63 = indexHtml63.indexOf('id="pending-highlight"');
  const iVigencia = indexHtml63.indexOf('id="home-vigencia"');
  assert.ok(iProgress > -1 && iDoc63 > iProgress && iRes63 > iDoc63 &&
    iSaldos > iRes63 && iPend63 > iSaldos && iVigencia > iPend63,
    'ordem do Início fora do pedido (pendências logo antes do Nesta vigência)');
  passed++;
  console.log('ok - v0.6.3: pendências logo antes do Nesta vigência');
} catch (e) {
  console.error('FALHOU - v0.6.3\n ', e.message);
  process.exitCode = 1;
}

try {
  /* v0.6.5: placeholder da Observação é "Ex.: anotado na folha
     ponto" (pedido do dono), sem o exemplo antigo do RH. */
  const appJs65 = fs.readFileSync('shared/www/app.js', 'utf8');
  assert.ok(appJs65.includes('placeholder="Ex.: anotado na folha ponto"'),
    'placeholder da Observação fora do texto pedido');
  assert.ok(!appJs65.includes('entreguei a folha no RH'),
    'placeholder antigo da Observação ainda presente');
  passed++;
  console.log('ok - v0.6.5: placeholder da Observação');
} catch (e) {
  console.error('FALHOU - v0.6.5\n ', e.message);
  process.exitCode = 1;
}

console.log('\n' + passed + ' testes de tema passaram' +
  (process.exitCode ? ' (com falhas acima)' : ''));
