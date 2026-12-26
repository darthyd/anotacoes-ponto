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
  '--border', '--accent', '--on-accent', '--header-bg', '--header-text',
  '--fab-bg', '--fab-text', '--pending-bg', '--pending-text', '--ok-bg',
  '--ok-text', '--danger', '--chip-bg', '--chip-text', '--input-bg', '--focus'];
const PAIRS = [['--text', '--surface'], ['--text', '--bg'], ['--muted', '--surface'],
  ['--muted', '--bg'], ['--on-accent', '--accent'], ['--fab-text', '--fab-bg'],
  ['--pending-text', '--pending-bg'], ['--ok-text', '--ok-bg'],
  ['--danger', '--surface'], ['--chip-text', '--chip-bg'], ['--accent', '--surface'],
  ['--warn-text', '--surface'],
  ['--type-digital', '--surface'], ['--type-atestado', '--surface'],
  ['--type-abonada', '--surface'], ['--type-justificada', '--surface'],
  ['--type-hora_extra', '--surface'], ['--type-hora_compensada', '--surface']];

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
    const modal = parseColor(themes[id]['--surface-strong']);
    assert.ok(fab[3] < 0.92, id + ': FAB quase opaco (' + fab[3] + ')');
    assert.ok(modal[3] < 0.92, id + ': modal quase opaco (' + modal[3] + ')');
    assert.ok(parseColor(themes[id]['--glass-highlight'])[3] >= 0.5,
      id + ': highlight fraco demais');
  }
  const borderClaro = parseColor(themes['vidro-claro']['--border']);
  assert.ok(!(borderClaro[0] > 0.9 && borderClaro[1] > 0.9 && borderClaro[2] > 0.9),
    'vidro-claro: borda branca sobre fundo claro voltou');
  assert.ok(indexHtml.includes('id="modal-foot"'), 'modal sem rodapé fixo');
  assert.ok(indexHtml.includes('id="settings-foot"'), 'configurações sem rodapé fixo');
  assert.ok(indexHtml.includes('id="list-count"'), 'sem contagem N de M');
  assert.ok(indexHtml.includes('Tipo:') && indexHtml.includes('Status:'),
    'fileiras de filtro sem rótulo');
  assert.ok(appJs.includes('Vários dias'), 'formulário sem interruptor Vários dias');
  assert.ok(!appJs.includes('deixe as duas datas iguais'),
    'dica antiga das duas datas iguais voltou');
  assert.ok(appJs.includes('Descartar alterações?'), 'sem diálogo de descarte');
  assert.ok(appJs.includes('openNoteMenu'), 'sem menu de ações da anotação');
  assert.ok(appJs.includes('Restam '), 'card de cota sem saldo em destaque');
  assert.ok(appJs.includes('active-filter'), 'card sem estado de filtro ativo');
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

console.log('\n' + passed + ' testes de tema passaram' +
  (process.exitCode ? ' (com falhas acima)' : ''));
