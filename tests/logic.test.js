/* Testes da lógica pura — rode com: node tests/logic.test.js */
'use strict';
const assert = require('assert');
const L = require('../shared/www/logic.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok -', name); }
  catch (e) { console.error('FALHOU -', name, '\n ', e.message); process.exitCode = 1; }
}

/* ---------- Período com fechamento 17 ---------- */
test('fechamento 17: 26/12/2026 pertence ao período jan/2027 (18/12 a 17/01)', () => {
  const p = L.periodForDate('2026-12-26', 17);
  assert.strictEqual(p.key, '2027-01');
  assert.strictEqual(p.start, '2026-12-18');
  assert.strictEqual(p.end, '2027-01-17');
  assert.strictEqual(p.label, 'janeiro/2027');
});
test('fechamento 17: 17/12 fecha dezembro; 18/12 já é janeiro', () => {
  assert.strictEqual(L.periodForDate('2026-12-17', 17).key, '2026-12');
  assert.strictEqual(L.periodForDate('2026-12-18', 17).key, '2027-01');
  const dez = L.periodByKey('2026-12', 17);
  assert.strictEqual(dez.start, '2026-11-18');
  assert.strictEqual(dez.end, '2026-12-17');
});

/* ---------- Fechamento 31 em fevereiro (clamp) ---------- */
test('fechamento 31: fevereiro fecha no último dia (28 em 2027, 29 em 2028)', () => {
  assert.strictEqual(L.effectiveClosing(2027, 2, 31), '2027-02-28');
  assert.strictEqual(L.effectiveClosing(2028, 2, 31), '2028-02-29');
  const fev = L.periodByKey('2027-02', 31);
  assert.strictEqual(fev.start, '2027-02-01'); /* dia seguinte ao fechamento de jan (31/01) */
  assert.strictEqual(fev.end, '2027-02-28');
  const mar = L.periodByKey('2027-03', 31);
  assert.strictEqual(mar.start, '2027-03-01'); /* dia seguinte ao fechamento efetivo de fev */
  assert.strictEqual(mar.end, '2027-03-31');
  assert.strictEqual(L.periodForDate('2027-02-28', 31).key, '2027-02');
  assert.strictEqual(L.periodForDate('2027-03-01', 31).key, '2027-03');
});
test('fechamento 30 em fevereiro também faz clamp', () => {
  assert.strictEqual(L.effectiveClosing(2027, 2, 30), '2027-02-28');
  assert.strictEqual(L.periodByKey('2027-03', 30).start, '2027-03-01');
});

/* ---------- Fechamento dia 1 ---------- */
test('fechamento dia 1: período vai do dia 2 ao dia 1 do mês seguinte', () => {
  const p = L.periodByKey('2027-03', 1);
  assert.strictEqual(p.start, '2027-02-02');
  assert.strictEqual(p.end, '2027-03-01');
  assert.strictEqual(L.periodForDate('2027-03-01', 1).key, '2027-03');
  assert.strictEqual(L.periodForDate('2027-03-02', 1).key, '2027-04');
  assert.strictEqual(L.periodForDate('2027-01-01', 1).key, '2027-01');
});

/* ---------- addMonths com clamp ---------- */
test('addMonths: 31/01 + 2 meses = 31/03; 31/08 + 2 = 31/10; 31/01 + 1 = 28/02', () => {
  assert.strictEqual(L.addMonthsClamp('2027-01-31', 2), '2027-03-31');
  assert.strictEqual(L.addMonthsClamp('2026-08-31', 2), '2026-10-31');
  assert.strictEqual(L.addMonthsClamp('2027-01-31', 1), '2027-02-28');
  assert.strictEqual(L.addMonthsClamp('2027-12-15', 2), '2028-02-15');
});

/* ---------- Abonada por intervalo (último gozo) ---------- */
function tempSettings(extra) {
  return Object.assign(L.defaultSettings(), {
    profile: 'temporario', justEnabled: false, abonadaMode: 'intervalo', intervalMonths: 2
  }, extra || {});
}
test('intervalo: último gozo 10/11/2026 -> próximo direito 10/01/2027', () => {
  const s = tempSettings({ lastTaken: '2026-11-10' });
  const antes = L.abonadaIntervalStatus([], s, '2027-01-09');
  assert.strictEqual(antes.available, false);
  assert.strictEqual(antes.nextRight, '2027-01-10');
  const noDia = L.abonadaIntervalStatus([], s, '2027-01-10');
  assert.strictEqual(noDia.available, true);
});
test('intervalo: abonada registrada mais recente que o campo manda na contagem', () => {
  const s = tempSettings({ lastTaken: '2026-09-01' });
  const notes = [{ id: 'a', type: 'abonada', date: '2026-12-05', endDate: '2026-12-05' }];
  const st = L.abonadaIntervalStatus(notes, s, '2026-12-26');
  assert.strictEqual(st.reference, '2026-12-05');
  assert.strictEqual(st.nextRight, '2027-02-05');
  assert.strictEqual(st.available, false);
});
test('intervalo: campo mais recente que as anotações também manda', () => {
  const s = tempSettings({ lastTaken: '2026-12-20' });
  const notes = [{ id: 'a', type: 'abonada', date: '2026-10-01', endDate: '2026-10-01' }];
  const st = L.abonadaIntervalStatus(notes, s, '2026-12-26');
  assert.strictEqual(st.reference, '2026-12-20');
  assert.strictEqual(st.nextRight, '2027-02-20');
});
test('intervalo: sem gozo, usa início da contagem + N meses', () => {
  const s = tempSettings({ countStart: '2026-11-01' });
  const st = L.abonadaIntervalStatus([], s, '2026-12-26');
  assert.strictEqual(st.nextRight, '2027-01-01');
  assert.strictEqual(st.available, false);
  assert.strictEqual(L.abonadaIntervalStatus([], s, '2027-01-01').available, true);
});
test('intervalo: sem referência nem início -> disponível e pede configuração', () => {
  const st = L.abonadaIntervalStatus([], tempSettings(), '2026-12-26');
  assert.strictEqual(st.available, true);
  assert.strictEqual(st.needsConfig, true);
  assert.strictEqual(st.nextRight, null);
});
test('intervalo: direito não acumula — gozo tardio reinicia o relógio', () => {
  /* direito desde 10/01, mas só gozou 20/03: próximo é 20/05, não 10/03 */
  const s = tempSettings({ lastTaken: '2026-11-10' });
  const notes = [{ id: 'a', type: 'abonada', date: '2027-03-20', endDate: '2027-03-20' }];
  const st = L.abonadaIntervalStatus(notes, s, '2027-03-21');
  assert.strictEqual(st.nextRight, '2027-05-20');
});
test('intervalo: excluir a própria nota ao editar (excludeId)', () => {
  const s = tempSettings({ lastTaken: '2026-11-10' });
  const notes = [{ id: 'a', type: 'abonada', date: '2027-01-10', endDate: '2027-01-10' }];
  const st = L.abonadaIntervalStatus(notes, s, '2027-01-10', 'a');
  assert.strictEqual(st.reference, '2026-11-10');
  assert.strictEqual(st.available, true);
});

/* ---------- Cota anual com baseline e ano do período ---------- */
test('cota anual: baseline 2026=6 zera 2026; período jan/2027 usa cota de 2027', () => {
  const s = L.defaultSettings();
  const notes = [
    { id: '1', type: 'abonada', date: '2026-12-20', endDate: '2026-12-20' }, /* período jan/2027 */
    { id: '2', type: 'justificada', date: '2026-06-10', endDate: '2026-06-11' } /* 2 dias, período jun/2026 */
  ];
  const ab2026 = L.quotaUsage(notes, s, 'abonada', 2026, 17);
  assert.strictEqual(ab2026.used, 6); /* só o baseline; a nota de 20/12 é de 2027 */
  const ab2027 = L.quotaUsage(notes, s, 'abonada', 2027, 17);
  assert.strictEqual(ab2027.baseline, 0);
  assert.strictEqual(ab2027.recorded, 1);
  const ju2026 = L.quotaUsage(notes, s, 'justificada', 2026, 17);
  assert.strictEqual(ju2026.used, 8); /* baseline 6 + 2 dias registrados */
});

/* ---------- Ordenação ---------- */
test('ordenação: pendentes primeiro, cada grupo da mais recente para a mais antiga', () => {
  const notes = [
    { id: 'a', date: '2026-12-20', resolved: true, createdAt: 1 },
    { id: 'b', date: '2026-12-19', resolved: false, createdAt: 2 },
    { id: 'c', date: '2026-12-22', resolved: false, createdAt: 3 },
    { id: 'd', date: '2026-12-25', resolved: true, createdAt: 4 },
    { id: 'e', date: '2026-12-22', resolved: false, createdAt: 5 }
  ];
  assert.deepStrictEqual(L.sortNotes(notes).map(n => n.id), ['e', 'c', 'b', 'd', 'a']);
});

/* ---------- Horas com virada de noite ---------- */
test('horas: 18:00-20:30 = 2h30; 22:00-02:00 vira a noite = 4h; igual = 0', () => {
  assert.strictEqual(L.hoursMinutes('18:00', '20:30'), 150);
  assert.strictEqual(L.hoursMinutes('22:00', '02:00'), 240);
  assert.strictEqual(L.crossesMidnight('22:00', '02:00'), true);
  assert.strictEqual(L.crossesMidnight('18:00', '20:30'), false);
  assert.strictEqual(L.hoursMinutes('08:00', '08:00'), 0);
  assert.strictEqual(L.formatMinutes(150), '2h30');
  assert.strictEqual(L.formatMinutes(240), '4h');
  assert.strictEqual(L.formatMinutes(45), '45 min');
});

/* ---------- Nota de vários dias / período da data inicial ---------- */
test('atestado de vários dias conta todos os dias no período da data inicial', () => {
  const notes = [{ id: 'x', type: 'atestado', date: '2026-12-15', endDate: '2026-12-20' }];
  assert.strictEqual(L.noteDays(notes[0]), 6);
  const dez = L.periodByKey('2026-12', 17);
  const jan = L.periodByKey('2027-01', 17);
  assert.strictEqual(L.notesInPeriod(notes, dez, 17).length, 1);
  assert.strictEqual(L.notesInPeriod(notes, jan, 17).length, 0);
});

/* ---------- Presets de perfil ---------- */
test('presets: efetivo liga justificadas + cota anual; temporário desliga + intervalo', () => {
  const ef = L.applyPreset(L.defaultSettings(), 'efetivo');
  assert.strictEqual(ef.justEnabled, true);
  assert.strictEqual(ef.abonadaMode, 'anual');
  const tp = L.applyPreset(L.defaultSettings(), 'temporario');
  assert.strictEqual(tp.justEnabled, false);
  assert.strictEqual(tp.abonadaMode, 'intervalo');
  assert.strictEqual(tp.intervalMonths, 2);
  assert.strictEqual(tp.closingDay, 17); /* preset não mexe no fechamento */
});

/* ---------- Resumo copiado cronológico por tipo ---------- */
test('resumo: cronológico por tipo, com totais e saldos', () => {
  const s = L.defaultSettings();
  const period = L.periodByKey('2027-01', 17);
  const notes = [
    { id: '1', type: 'hora_extra', date: '2027-01-10', startTime: '18:00', endTime: '20:00', resolved: false },
    { id: '2', type: 'hora_extra', date: '2026-12-20', startTime: '22:00', endTime: '02:00', resolved: true },
    { id: '3', type: 'digital', date: '2026-12-21', time: '07:55', moment: 'entrada', resolved: false }
  ];
  const txt = L.summaryText(period, notes, notes, s, '2026-12-26');
  assert.ok(txt.indexOf('20/12/2026') < txt.indexOf('10/01/2027'), 'cronológico dentro do tipo');
  assert.ok(txt.includes('total 6h'));
  assert.ok(txt.includes('vira a noite'));
  assert.ok(txt.includes('Abonadas 2027: restam 6 de 6'));
  assert.ok(txt.includes('Faltas justificadas 2027: restam 6 de 6'));
  assert.ok(txt.includes('Pendências: 2 de 3'));
});


/* ---------- v2: migração, backup, validação, busca, temas ---------- */
test('migração v1->v2 preserva notas/config e entra tema sistema', () => {
  const v1 = { version: 1, onboarded: true,
    settings: Object.assign(L.defaultSettings(), { closingDay: 20, theme: undefined }),
    notes: [{ id: 'a', type: 'abonada', date: '2027-01-10', endDate: '2027-01-10', resolved: false }] };
  delete v1.settings.theme;
  const st = L.sanitizeState(v1);
  assert.strictEqual(st.version, 2);
  assert.strictEqual(st.settings.closingDay, 20);
  assert.strictEqual(st.settings.theme, 'sistema');
  assert.strictEqual(st.notes.length, 1);
  assert.strictEqual(st.onboarded, true);
});
test('sanitização: lixo em configurações e notas é corrigido ou descartado', () => {
  const st = L.sanitizeState({ settings: { closingDay: 99, justQuota: -3, intervalMonths: 0,
      theme: 'inexistente', lastTaken: 'banana',
      baselines: { abonada: { '2026': 'seis', '1800': 5 }, justificada: null } },
    notes: [
      { id: 'x', type: 'digital', date: '2026-02-30' },
      { id: 'x', type: 'abonada', date: '2027-01-10', endDate: '2027-01-09', note: 42 },
      { id: 'y', type: 'tipo_inventado', date: '2027-01-10' },
      { id: 'z', type: 'hora_extra', date: '2027-01-10', startTime: '25:00', endTime: '20:00' }
    ] });
  assert.strictEqual(st.settings.closingDay, 31);
  assert.strictEqual(st.settings.justQuota, 0);
  assert.strictEqual(st.settings.intervalMonths, 1);
  assert.strictEqual(st.settings.theme, 'sistema');
  assert.strictEqual(st.settings.lastTaken, '');
  assert.strictEqual(st.settings.baselines.abonada['2026'], 0);
  assert.strictEqual(st.settings.baselines.abonada['1800'], undefined);
  assert.strictEqual(st.notes.length, 2);
  assert.notStrictEqual(st.notes[0].id, st.notes[1].id);
  assert.strictEqual(st.notes[0].endDate, '2027-01-10');
  assert.strictEqual(st.notes[0].note, '');
  assert.strictEqual(st.notes[1].startTime, '');
});
test('backup: JSON qualquer não apaga tudo; marcador errado e versão nova recusados', () => {
  assert.strictEqual(L.validateBackup({}).ok, false);
  assert.strictEqual(L.validateBackup({ app: 'outro', notes: [], settings: {} }).ok, false);
  assert.strictEqual(L.validateBackup({ app: 'anotacoes-do-ponto', version: 99, notes: [], settings: {} }).ok, false);
  assert.strictEqual(L.validateBackup('texto').ok, false);
  const ok = L.validateBackup({ app: 'anotacoes-do-ponto', version: 1,
    settings: L.defaultSettings(), notes: [] });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.state.version, 2);
});
test('validação inline: erros por campo', () => {
  assert.ok(L.validateNote({ type: 'digital', date: '', time: '', moment: 'entrada' }).date);
  assert.ok(L.validateNote({ type: 'digital', date: '2027-01-10', time: '', moment: 'entrada' }).time);
  assert.ok(L.validateNote({ type: 'atestado', date: '2027-01-10', endDate: '2027-01-09' }).endDate);
  assert.ok(L.validateNote({ type: 'hora_extra', date: '2027-01-10', startTime: '18:00', endTime: '18:00' }).endTime);
  assert.deepStrictEqual(
    L.validateNote({ type: 'hora_extra', date: '2027-01-10', startTime: '22:00', endTime: '02:00' }), {});
});
test('avisos: editar a própria abonada não gera aviso falso (excludeId)', () => {
  const s = L.defaultSettings();
  const notes = [{ id: 'a', type: 'abonada', date: '2027-01-10', endDate: '2027-01-10' }];
  assert.deepStrictEqual(L.noteWarnings(notes, s, notes[0]), []);
  const outra = { id: 'b', type: 'abonada', date: '2027-01-12', endDate: '2027-01-12' };
  assert.ok(L.noteWarnings(notes, s, outra).length >= 1);
});
test('busca sem acento por tipo, observação e data; duplicar volta pendente', () => {
  const notes = [
    { id: '1', type: 'digital', date: '2026-12-21', note: 'Entreguei a folha no RH', resolved: true },
    { id: '2', type: 'atestado', date: '2026-12-22', note: 'gripe', resolved: false }
  ];
  assert.strictEqual(L.searchNotes(notes, 'digital rh').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'ATESTADO').length, 1);
  assert.strictEqual(L.searchNotes(notes, '22/12').length, 1);
  assert.strictEqual(L.searchNotes(notes, '').length, 2);
  const copy = L.duplicateNote(notes[0], 'novo', 123);
  assert.strictEqual(copy.id, 'novo');
  assert.strictEqual(copy.resolved, false);
  assert.strictEqual(copy.createdAt, 123);
  assert.strictEqual(notes[0].resolved, true);
});
test('temas: 8 temas, sistema resolve pelo aparelho, id inválido cai no sistema', () => {
  assert.strictEqual(L.THEMES.length, 8);
  assert.strictEqual(L.resolveTheme('sistema', true).id, 'escuro');
  assert.strictEqual(L.resolveTheme('sistema', false).id, 'claro');
  assert.strictEqual(L.resolveTheme('vidro-claro', true).id, 'vidro-claro');
  assert.strictEqual(L.themeById('nada').id, 'sistema');
  L.THEMES.forEach(t => {
    assert.ok(t.label && t.swatches.length === 3 && /^#[0-9a-f]{6}$/i.test(t.statusBar), t.id);
  });
});
test('resumo intervalo só com início de contagem não imprime gozo vazio', () => {
  const s = tempSettings({ countStart: '2026-11-01' });
  const period = L.periodByKey('2027-01', 17);
  const txt = L.summaryText(period, [], [], s, '2026-12-26');
  assert.ok(txt.includes('próxima a partir de 01/01/2027'));
  assert.ok(!txt.includes('último gozo em )'));
});


/* ---------- v2.1.0 (ciclo 1): dia da semana, saldo, ícones ---------- */
test('dia da semana: abreviado, por extenso, data e intervalo', () => {
  assert.strictEqual(L.weekdayShort('2026-12-26'), 'sáb');
  assert.strictEqual(L.weekdayLong('2026-12-26'), 'sábado');
  assert.strictEqual(L.formatDateWeekday('2027-01-12'), 'ter, 12/01/2027');
  assert.strictEqual(L.formatRangeWeekday('2027-01-12', '2027-01-14'),
    'ter 12/01 a qui 14/01/2027');
  assert.strictEqual(L.weekdayShort('banana'), '');
  assert.strictEqual(L.formatDateWeekday(''), '');
});
test('resumo copiável não ganha dia da semana (regra intocável)', () => {
  const s = L.defaultSettings();
  const period = L.periodByKey('2027-01', 17);
  const notes = [{ id: '1', type: 'digital', date: '2026-12-21', time: '07:55',
                   moment: 'entrada', resolved: false }];
  const txt = L.summaryText(period, notes, notes, s, '2026-12-26');
  assert.ok(txt.includes('21/12/2026 — Entrada às 07:55 [pendente]'));
  assert.ok(!/seg|ter|qua|qui|sex|sáb|dom/.test(txt.split('\n').slice(3).join('\n'))
    || txt.includes('restam'), 'sem dia da semana nas linhas do resumo');
});
test('saldoLines é a fonte dos saldos do resumo e da tela', () => {
  const s = L.defaultSettings();
  const period = L.periodByKey('2027-01', 17);
  const lines = L.saldoLines(period, [], s, '2026-12-26');
  assert.deepStrictEqual(lines, [
    'Abonadas 2027: restam 6 de 6 (usadas 0)',
    'Faltas justificadas 2027: restam 6 de 6 (usadas 0)'
  ]);
  const txt = L.summaryText(period, [], [], s, '2026-12-26');
  lines.forEach(l => assert.ok(txt.includes('  ' + l)));
});
test('quotaBalance: restam/usadas e alerta em 1 e 0', () => {
  const s = L.defaultSettings();
  const notes = [
    { id: '1', type: 'abonada', date: '2027-01-10', endDate: '2027-01-10' },
    { id: '2', type: 'abonada', date: '2027-02-10', endDate: '2027-02-10' }
  ];
  const bal = L.quotaBalance(notes, s, 'abonada', 2027, 17);
  assert.deepStrictEqual(
    { quota: bal.quota, used: bal.used, remaining: bal.remaining, alert: bal.alert },
    { quota: 6, used: 2, remaining: 4, alert: '' });
  const quase = L.quotaBalance(notes, Object.assign({}, s, { abonadaQuota: 3 }),
    'abonada', 2027, 17);
  assert.strictEqual(quase.remaining, 1);
  assert.strictEqual(quase.alert, 'acabando');
  const zero = L.quotaBalance(notes, Object.assign({}, s, { abonadaQuota: 2 }),
    'abonada', 2027, 17);
  assert.strictEqual(zero.remaining, 0);
  assert.strictEqual(zero.alert, 'esgotado');
});
test('cada tipo tem ícone próprio e distinto (não só cor)', () => {
  const icons = L.TYPE_ORDER.map(t => L.TYPES[t].icon);
  assert.ok(icons.every(Boolean));
  assert.strictEqual(new Set(icons).size, L.TYPE_ORDER.length);
});

/* ---------- v2.2.0: datas, cotas e importação (plano aprovado) ---------- */
test('cota: fechamento 17, 17/12/2026 é cota 2026 e 18/12/2026 é cota 2027', () => {
  const s = L.defaultSettings();
  assert.strictEqual(L.periodForDate('2026-12-17', 17).year, 2026);
  assert.strictEqual(L.periodForDate('2026-12-18', 17).year, 2027);
  const notes = [
    { id: 'a', type: 'abonada', date: '2026-12-17', endDate: '2026-12-17' },
    { id: 'b', type: 'abonada', date: '2026-12-18', endDate: '2026-12-18' }
  ];
  assert.strictEqual(L.quotaUsage(notes, s, 'abonada', 2026, 17).recorded, 1);
  assert.strictEqual(L.quotaUsage(notes, s, 'abonada', 2027, 17).recorded, 1);
});
test('intervalo: 31/08 + 6 meses = 28/02 (29 em bissexto), clamp aprovado', () => {
  assert.strictEqual(L.addMonthsClamp('2026-08-31', 6), '2027-02-28');
  assert.strictEqual(L.addMonthsClamp('2027-08-31', 6), '2028-02-29');
});
test('futuro bloqueado em digital e hora extra; planejamento aceita', () => {
  const hoje = '2026-12-26';
  assert.ok(L.validateNote({ type: 'digital', date: '2026-12-27', time: '07:00', moment: 'entrada' }, hoje).date);
  assert.ok(L.validateNote({ type: 'hora_extra', date: '2026-12-27', startTime: '18:00', endTime: '20:00' }, hoje).date);
  assert.deepStrictEqual(L.validateNote({ type: 'digital', date: hoje, time: '07:00', moment: 'entrada' }, hoje), {});
  ['atestado', 'falta'].forEach(t => {
    assert.deepStrictEqual(
      L.validateNote({ type: t, date: '2027-01-10', endDate: '2027-01-10',
        absenceKind: 'abonada' }, hoje), {}, t);
  });
  assert.deepStrictEqual(L.validateNote(
    { type: 'hora_compensada', date: '2027-01-10', startTime: '08:00', endTime: '12:00' }, hoje), {});
  assert.ok(L.validateNote(
    { type: 'hora_extra', date: hoje, startTime: '18:00', endTime: '18:00' }, hoje).endTime,
    'início igual ao fim é erro');
  assert.deepStrictEqual(L.validateNote(
    { type: 'hora_extra', date: hoje, startTime: '22:00', endTime: '02:00' }, hoje), {},
    'fim menor é virada de noite');
});
test('plurais corretos e 0 min com espaço', () => {
  assert.strictEqual(L.plural(0, 'anotação', 'anotações'), '0 anotações');
  assert.strictEqual(L.plural(1, 'anotação', 'anotações'), '1 anotação');
  assert.strictEqual(L.plural(2, 'pendência', 'pendências'), '2 pendências');
  assert.strictEqual(L.formatMinutes(0), '0 min');
});

function backupV210() {
  return {
    app: 'anotacoes-do-ponto', version: 2,
    exportedAt: '2026-12-26T12:00:00.000Z', onboarded: true,
    settings: L.defaultSettings(),
    notes: [
      { id: 'n1', type: 'digital', date: '2026-12-21', endDate: '2026-12-21',
        time: '07:55', moment: 'entrada', startTime: '', endTime: '',
        note: '', resolved: false, createdAt: 1766300000000 },
      { id: 'n2', type: 'abonada', date: '2027-01-10', endDate: '2027-01-10',
        time: '', moment: 'entrada', startTime: '', endTime: '',
        note: 'planejada', resolved: false, createdAt: 1766300001000 }
    ]
  };
}
test('importação: backup v2.2.x válido importa igual (reason entra vazio)', () => {
  const raw = backupV210();
  const r = L.validateBackup(JSON.parse(JSON.stringify(raw)));
  assert.strictEqual(r.ok, true);
  /* v2.3.0: motivo migra para ''. v0.5.0: abonada antiga migra para
     Falta com subtipo abonada; campos novos entram vazios/dia. */
  assert.strictEqual(r.state.notes[0].reason, '');
  assert.strictEqual(r.state.notes[1].type, 'falta');
  assert.strictEqual(r.state.notes[1].absenceKind, 'abonada');
  assert.strictEqual(r.state.notes[1].note, 'planejada');
  assert.deepStrictEqual(r.state.settings, raw.settings);
});
test('importação: digital futura antiga é aceita (sem regra nova de cadastro)', () => {
  const raw = backupV210();
  raw.notes[0].date = '2030-01-10';
  raw.notes[0].endDate = '2030-01-10';
  assert.strictEqual(L.validateBackup(raw).ok, true);
});
test('importação: estrutura quebrada rejeita dizendo qual anotação e por quê', () => {
  const raw = backupV210();
  raw.notes.push({ id: 'quebrada', type: 'abonada', date: '2027-02-30', endDate: '2027-02-30' });
  const r = L.validateBackup(raw);
  assert.strictEqual(r.ok, false);
  assert.ok(r.error.includes('anotação 3'), r.error);
  assert.ok(r.error.includes('Abonada'), r.error);
  /* O id técnico não vai para a mensagem ao usuário (ciclo 2, R2):
     posição/tipo/data identificam a anotação em linguagem simples. */
  assert.ok(!r.error.includes('(id'), r.error);
  assert.ok(!r.error.includes('quebrada'), r.error);
  assert.ok(r.error.includes('data inválida'), r.error);
  assert.ok(r.error.includes('não foram alteradas'), r.error);
  const dup = backupV210();
  dup.notes[1].id = 'n1';
  const dupErr = L.validateBackup(dup).error;
  assert.ok(dupErr.includes('anotação 2 (Abonada, 10/01/2027)'), dupErr);
  assert.ok(dupErr.includes('duplicado'), dupErr);
  assert.ok(!dupErr.includes('(id'), dupErr);
  const cfg = backupV210();
  cfg.settings.closingDay = 45;
  assert.ok(L.validateBackup(cfg).error.includes('fechamento'));
  assert.strictEqual(L.validateBackup({ app: 'outro', version: 2, notes: [], settings: {} }).ok, false);
  assert.strictEqual(L.validateBackup(Object.assign(backupV210(), { version: 3 })).ok, false);
  assert.strictEqual(L.validateBackup(null).ok, false);
  assert.strictEqual(L.validateBackup({ notes: 'x', settings: {} }).ok, false);
});
test('importação: migração e campos opcionais legítimos continuam aceitos', () => {
  const antigo = {
    version: 1,
    settings: { closingDay: 17, profile: 'efetivo' },
    notes: [{ type: 'digital', date: '2026-01-05' }]
  };
  const r = L.validateBackup(antigo);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.notes.length, 1);
  assert.strictEqual(r.state.settings.theme, 'sistema');
});
test('último backup: fora do exportado e inalterado por importação/restauração', () => {
  const atual = { version: 2, onboarded: true, settings: L.defaultSettings(),
                  notes: [], lastBackupAt: '2026-12-26T15:00:00.000Z' };
  const payload = L.buildBackupPayload(atual, '2026-12-26T16:00:00.000Z');
  assert.ok(!('lastBackupAt' in payload));
  const importado = L.validateBackup(backupV210()).state;
  assert.strictEqual(L.withDeviceMeta(atual, importado).lastBackupAt, atual.lastBackupAt);
  const snap = L.parsePreImportSnapshot(L.makePreImportSnapshot(atual, '2026-12-26T17:00:00.000Z'));
  assert.strictEqual(L.withDeviceMeta(
    { lastBackupAt: '2026-12-27T09:00:00.000Z' }, snap.state).lastBackupAt,
    '2026-12-27T09:00:00.000Z');
});
test('restauração: importar, salvar anotação, reiniciar e restaurar volta ao pré-importação', () => {
  /* Armazenamento simulado com chaves separadas, como na ponte nativa:
     salvamento comum mexe só em "dados"; a cópia dedicada é outra chave. */
  const disco = {};
  const antes = { version: 2, onboarded: true, settings: L.defaultSettings(),
                  lastBackupAt: '2026-12-26T15:00:00.000Z',
                  notes: [{ id: 'antes', type: 'digital', date: '2026-12-20',
                            endDate: '2026-12-20', time: '07:00', moment: 'entrada',
                            startTime: '', endTime: '', note: '', resolved: true,
                            createdAt: 1 }] };
  disco.dados = JSON.stringify(antes);
  disco.preImport = L.makePreImportSnapshot(antes, '2026-12-26T18:00:00.000Z');
  const importado = L.withDeviceMeta(antes, L.validateBackup(backupV210()).state);
  disco.dados = JSON.stringify(importado);
  const depois = JSON.parse(disco.dados);           /* salvar uma anotação */
  depois.notes.push({ id: 'nova', type: 'atestado', date: '2026-12-26',
                      endDate: '2026-12-26', resolved: false, createdAt: 2 });
  disco.dados = JSON.stringify(depois);
  const relido = L.sanitizeState(JSON.parse(disco.dados)); /* reiniciar */
  assert.strictEqual(relido.notes.length, 3);
  const snap = L.parsePreImportSnapshot(disco.preImport);
  const restaurado = L.withDeviceMeta(relido, snap.state);
  assert.deepStrictEqual(restaurado.notes.map(n => n.id), ['antes']);
  assert.strictEqual(restaurado.lastBackupAt, '2026-12-26T15:00:00.000Z');
});
test('alerta de cota calculado para a data escolhida, sem bloquear', () => {
  const s = L.defaultSettings();
  const w = L.noteWarnings([], s,
    { id: null, type: 'abonada', date: '2026-12-10', endDate: '2026-12-10' });
  assert.ok(w.length >= 1, 'cota 2026 zerada avisa');
  const semAviso = L.noteWarnings([], s,
    { id: null, type: 'abonada', date: '2027-01-10', endDate: '2027-01-10' });
  assert.deepStrictEqual(semAviso, []);
});


test('motivo da digital: sanitize, importação, busca, resumo e duplicar', () => {
  const comMotivo = backupV210();
  comMotivo.notes[0].reason = 'trabalho_externo';
  const r = L.validateBackup(JSON.parse(JSON.stringify(comMotivo)));
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.notes[0].reason, 'trabalho_externo');
  /* Ausência é legítima; tipo errado e código desconhecido rejeitam
     nomeando a anotação, sem importar nada. */
  const tipoErrado = backupV210();
  tipoErrado.notes[0].reason = 42;
  const r2 = L.validateBackup(tipoErrado);
  assert.strictEqual(r2.ok, false);
  assert.ok(r2.error.includes('anotação 1'), r2.error);
  assert.ok(r2.error.includes('motivo'), r2.error);
  const desconhecido = backupV210();
  desconhecido.notes[0].reason = 'chuva';
  assert.strictEqual(L.validateBackup(desconhecido).ok, false);
  /* sanitize de dados locais: código inválido vira '' e motivo fora da
     digital é descartado, sem perder a anotação. */
  const local = L.sanitizeState({ notes: [
    { id: 'a', type: 'digital', date: '2026-12-21', reason: 'chuva' },
    { id: 'b', type: 'abonada', date: '2026-12-21', reason: 'outro' },
    { id: 'c', type: 'digital', date: '2026-12-21', reason: 'falta_energia' }
  ], settings: {} });
  assert.deepStrictEqual(local.notes.map(n => n.reason), ['', '', 'falta_energia']);
  /* Busca acha pelo motivo; resumo exibe; duplicar preserva. */
  assert.strictEqual(L.searchNotes(r.state.notes, 'trabalho externo').length, 1);
  const period = L.periodByKey('2027-01', 17);
  const txt = L.summaryText(period, r.state.notes, r.state.notes,
    L.defaultSettings(), '2026-12-26');
  assert.ok(txt.includes('Registro de Digital'), txt);
  assert.ok(txt.includes('motivo: trabalho externo'), txt);
  assert.strictEqual(L.duplicateNote(r.state.notes[0], 'x', 1).reason,
    'trabalho_externo');
  assert.deepStrictEqual(
    L.validateNote({ type: 'digital', date: '2026-12-21', time: '07:00',
      moment: 'entrada', reason: 'outro' }, '2026-12-26'), {});
  assert.ok(L.validateNote({ type: 'digital', date: '2026-12-21',
    time: '07:00', moment: 'entrada', reason: 'chuva' }, '2026-12-26').reason);
});


/* ---------- v2.3.3: disponibilidade na folha Nova anotação ---------- */
test('v2.3.3: abonada efetivo pode tirar, já tirou, sem saldo e máximo > 1', () => {
  const s = L.defaultSettings(); /* fechamento 17, cota 6, máx 1/vigência */
  const hoje = '2026-12-26'; /* vigência jan/2027, cota 2027 */
  const desc = (notes, cfg) =>
    L.typeAvailabilityDescription('abonada', notes, cfg || s, hoje);
  assert.strictEqual(desc([]),
    'Pode tirar nesta vigência · restam 6 de 6 em 2027');
  const tirou = [{ id: 'a', type: 'abonada', date: '2026-12-21', endDate: '2026-12-21' }];
  assert.strictEqual(desc(tirou),
    'Já usou a desta vigência · restam 5 de 6 em 2027');
  /* Abonada da vigência anterior não conta para esta. */
  assert.strictEqual(desc([{ id: 'b', type: 'abonada', date: '2026-12-10', endDate: '2026-12-10' }]),
    'Pode tirar nesta vigência · restam 6 de 6 em 2027');
  const semSaldo = Object.assign({}, s, { baselines: { abonada: { '2027': 6 }, justificada: {} } });
  assert.strictEqual(desc([], semSaldo),
    'Ainda não usou a desta vigência · sem saldo em 2027');
  const resta1 = Object.assign({}, s, { baselines: { abonada: { '2027': 5 }, justificada: {} } });
  assert.strictEqual(desc([], resta1),
    'Pode tirar nesta vigência · resta 1 de 6 em 2027');
  const max2 = Object.assign({}, s, { abonadaMaxPerPeriod: 2 });
  assert.strictEqual(desc(tirou, max2),
    'Pode tirar nesta vigência (1 de 2 já usadas) · restam 5 de 6 em 2027');
  assert.strictEqual(desc(tirou.concat(
    [{ id: 'c', type: 'abonada', date: '2026-12-22', endDate: '2026-12-22' }]), max2),
    'Já usou 2 de 2 desta vigência · restam 4 de 6 em 2027');
});
test('v2.3.3: justificada mostra saldo do ano, sem bloqueio de vigência', () => {
  const s = L.defaultSettings();
  const hoje = '2026-12-26';
  assert.strictEqual(L.typeAvailabilityDescription('justificada', [], s, hoje),
    'Restam 6 de 6 em 2027');
  const usada = [{ id: 'j', type: 'justificada', date: '2026-12-21', endDate: '2026-12-22' }];
  assert.strictEqual(L.typeAvailabilityDescription('justificada', usada, s, hoje),
    'Restam 4 de 6 em 2027');
  const zerada = Object.assign({}, s, { baselines: { abonada: {}, justificada: { '2027': 6 } } });
  assert.strictEqual(L.typeAvailabilityDescription('justificada', [], zerada, hoje),
    'Sem saldo em 2027');
  assert.strictEqual(L.typeAvailabilityDescription('atestado', [], s, hoje), null);
});
test('v2.3.3: abonada temporário disponível ou com data do próximo direito', () => {
  const s = L.applyPreset(L.defaultSettings(), 'temporario');
  const hoje = '2026-12-26';
  const desc = (notes, cfg) =>
    L.typeAvailabilityDescription('abonada', notes, cfg || s, hoje);
  assert.strictEqual(desc([]), 'Disponível para tirar agora');
  const aguardando = Object.assign({}, s, { lastTaken: '2026-11-20' });
  assert.strictEqual(desc([], aguardando),
    'Poderá tirar a partir de 20/01/2027 · 1 a cada 2 meses');
  const disponivel = Object.assign({}, s, { lastTaken: '2026-10-20' });
  assert.strictEqual(desc([], disponivel),
    'Disponível para tirar · 1 a cada 2 meses');
  /* Gozo registrado mais recente que o campo manda na conta. */
  assert.strictEqual(desc(
    [{ id: 'a', type: 'abonada', date: '2026-12-01', endDate: '2026-12-01' }],
    disponivel),
    'Poderá tirar a partir de 01/02/2027 · 1 a cada 2 meses');
});

/* ---------- v2.3.4: temporário não ativa justificada sem virar efetivo ---------- */
test('v2.3.4: temporário ligando justificada pede confirmação e nada muda', () => {
  const tp = L.applyPreset(L.defaultSettings(), 'temporario');
  const res = L.requestJustEnabled(tp, true);
  assert.strictEqual(res.needsConfirm, true);
  assert.strictEqual(res.settings.profile, 'temporario');
  assert.strictEqual(res.settings.justEnabled, false);
  assert.strictEqual(res.settings.abonadaMode, 'intervalo');
  /* Confirmar = preset de efetivo inteiro, como selecionar o vínculo. */
  const confirmado = L.applyPreset(res.settings, 'efetivo');
  assert.strictEqual(confirmado.profile, 'efetivo');
  assert.strictEqual(confirmado.justEnabled, true);
  assert.strictEqual(confirmado.abonadaMode, 'anual');
  /* Recusar = rascunho intacto (o res.settings já é o estado recusado). */
  assert.deepStrictEqual(
    L.sanitizeSettings(res.settings).justEnabled, false);
});
test('v2.3.4: efetivo/personalizado ligam e desligam justificada sem pergunta', () => {
  const ef = L.applyPreset(L.defaultSettings(), 'efetivo');
  const desligar = L.requestJustEnabled(ef, false);
  assert.strictEqual(desligar.needsConfirm, false);
  assert.strictEqual(desligar.settings.justEnabled, false);
  const ligar = L.requestJustEnabled(desligar.settings, true);
  assert.strictEqual(ligar.needsConfirm, false);
  assert.strictEqual(ligar.settings.justEnabled, true);
  /* Desligar no temporário também é livre (já nasce desligado). */
  const tp = L.applyPreset(L.defaultSettings(), 'temporario');
  assert.strictEqual(L.requestJustEnabled(tp, false).needsConfirm, false);
});
test('v2.3.4: inverso — virar temporário desliga justificada sem apagar saldo', () => {
  const ef = L.defaultSettings();
  ef.baselines.justificada = { '2027': 2 };
  const tp = L.applyPreset(ef, 'temporario');
  assert.strictEqual(tp.justEnabled, false);
  assert.strictEqual(tp.baselines.justificada['2027'], 2);
});
test('v2.3.4: importação/estado antigo temporário+justificada é normalizado', () => {
  const invalido = {
    app: 'anotacoes-do-ponto', version: 2, onboarded: true,
    settings: Object.assign(L.applyPreset(L.defaultSettings(), 'temporario'),
      { justEnabled: true, baselines: { abonada: {}, justificada: { '2027': 3 } } }),
    notes: [{ id: 'j1', type: 'justificada', date: '2026-12-21',
      endDate: '2026-12-21', time: '', moment: 'entrada', startTime: '',
      endTime: '', note: '', resolved: false, createdAt: 1766300000000 }]
  };
  const r = L.validateBackup(JSON.parse(JSON.stringify(invalido)));
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.settings.profile, 'temporario');
  assert.strictEqual(r.state.settings.justEnabled, false);
  assert.strictEqual(r.state.notes.length, 1, 'anotação antiga não é apagada');
  assert.strictEqual(r.state.settings.baselines.justificada['2027'], 3);
  /* Carregamento do aparelho e salvamento dos Ajustes passam pelo mesmo
     sanitize: a combinação inválida não se perpetua. */
  const carregado = L.sanitizeState({ settings: invalido.settings, notes: [] });
  assert.strictEqual(carregado.settings.justEnabled, false);
  assert.strictEqual(L.sanitizeSettings(invalido.settings).justEnabled, false);
});

/* v0.3.11: barra Cancelar/Salvar dos Ajustes só com alteração de
   verdade — comparação normalizada do rascunho com o salvo. */
test('v0.3.11: settingsChanged — igual não é alteração (baseline 0 ausente × gravado)', () => {
  const salvo = L.defaultSettings();
  const rascunho = JSON.parse(JSON.stringify(salvo));
  assert.strictEqual(L.settingsChanged(salvo, rascunho), false);
  /* readSettingsForm grava o baseline do ano exibido mesmo sem mexer:
     ano ausente com 0 não pode virar "alteração" fantasma. */
  rascunho.baselines.abonada['2027'] = 0;
  rascunho.baselines.justificada['2027'] = 0;
  assert.strictEqual(L.settingsChanged(salvo, rascunho), false);
  /* Editar um campo e desfazer de volta ao valor salvo limpa; o
     profile vira "personalizado" no caminho, mas com os controles
     idênticos ao salvo não há o que salvar. */
  rascunho.profile = 'personalizado';
  assert.strictEqual(L.settingsChanged(salvo, rascunho), false);
});
test('v0.3.11: settingsChanged — tema/campo/baseline alterados contam', () => {
  const salvo = L.defaultSettings();
  const muda = fn => {
    const d = JSON.parse(JSON.stringify(salvo)); fn(d);
    return L.settingsChanged(salvo, d);
  };
  assert.strictEqual(muda(d => { d.theme = 'vidro-escuro'; }), true, 'prévia de tema');
  assert.strictEqual(muda(d => { d.closingDay = 20; }), true, 'fechamento');
  assert.strictEqual(muda(d => { d.justQuota = 5; }), true, 'cota');
  assert.strictEqual(muda(d => { d.baselines.abonada['2027'] = 2; }), true, 'baseline');
  assert.strictEqual(muda(d => { d.profile = 'temporario'; d.justEnabled = false; }), true, 'vínculo');
  assert.strictEqual(muda(d => { d.lastTaken = '2026-12-01'; }), true, 'último gozo');
});

/* v0.4.1: roda seletora de mês — começa em jan/2027, futuro de
   5 anos, escala por distância do centro. */
test('v0.4.1: monthWheelOptions — início jan/2027 e alcance', () => {
  const opts = L.monthWheelOptions('2027-01', '2027-01', 17);
  assert.strictEqual(opts[0].key, '2027-01', 'nada antes de jan/2027');
  assert.strictEqual(opts[opts.length - 1].key, '2032-01', '5 anos à frente');
  assert.strictEqual(opts.length, 61);
  const jan = opts[0];
  assert.strictEqual(jan.isCurrent, true);
  assert.strictEqual(jan.isViewed, true);
  assert.strictEqual(jan.start, '2026-12-18');
  assert.strictEqual(jan.end, '2027-01-17');
  assert.strictEqual(jan.label, 'janeiro/2027');
  /* Exibida distante empurra o fim; exibida anterior a jan/2027 não
     entra (só pelas setas) e a roda abre no item mais próximo. */
  const longe = L.monthWheelOptions('2030-06', '2027-01', 17);
  assert.strictEqual(longe[0].key, '2027-01');
  assert.strictEqual(longe[longe.length - 1].key, '2035-06');
  const passada = L.monthWheelOptions('2026-12', '2026-12', 17);
  assert.strictEqual(passada[0].key, '2027-01');
  assert.ok(!passada.some(o => o.isViewed));
  assert.strictEqual(passada[passada.length - 1].key, '2032-01');
});
test('v0.4.1: wheelItemStyle — gradiente do centro para fora', () => {
  const c = L.wheelItemStyle(0);
  assert.strictEqual(c.fontSize, 31);
  assert.strictEqual(c.weight, 800);
  assert.strictEqual(c.opacity, 1);
  assert.strictEqual(c.tilt, 0);
  const sizes = [0, 0.5, 1, 1.5, 2, 3, 6].map(d => L.wheelItemStyle(d).fontSize);
  for (let i = 1; i < sizes.length; i++) {
    assert.ok(sizes[i] <= sizes[i - 1], 'tamanho não cresce ao afastar');
  }
  const ops = [0, 1, 2, 3, 6, 20].map(d => L.wheelItemStyle(d).opacity);
  for (let i = 1; i < ops.length; i++) {
    assert.ok(ops[i] <= ops[i - 1], 'opacidade não cresce ao afastar');
  }
  assert.ok(L.wheelItemStyle(20).opacity >= 0.12, 'piso de opacidade');
  assert.strictEqual(L.wheelItemStyle(1).fontSize, 23.5);
  assert.strictEqual(L.wheelItemStyle(-1).fontSize, 23.5, 'simétrico');
  assert.strictEqual(L.wheelItemStyle(2).tilt, -26);
  assert.strictEqual(L.wheelItemStyle(-2).tilt, 26);
  assert.strictEqual(L.wheelItemStyle(99).tilt, -39, 'inclinação com teto');
});

/* v0.4.0: "Nesta vigência" dinâmico — pendência > ocorrência > zerado. */
test('v0.4.0: vigenciaSummary — priorização e valores por tipo', () => {
  const s = L.defaultSettings();
  const period = L.periodByKey('2027-01', s.closingDay);
  const notes = [
    { type: 'falta', absenceKind: 'justificada', date: '2026-12-26', endDate: '2026-12-26', resolved: false },
    { type: 'digital', date: '2026-12-23', resolved: false },
    { type: 'digital', date: '2026-12-22', resolved: true },
    { type: 'hora_extra', date: '2026-12-20', startTime: '17:00', endTime: '18:30', resolved: true },
    { type: 'atestado', date: '2026-12-21', endDate: '2026-12-22', resolved: true },
    { type: 'falta', absenceKind: 'abonada', date: '2026-11-20', endDate: '2026-11-20', resolved: false }
  ];
  const rows = L.vigenciaSummary(notes, period, s);
  assert.deepStrictEqual(rows.map(r => r.type),
    ['digital', 'falta', 'atestado', 'hora_extra', 'hora_compensada']);
  const by = {}; rows.forEach(r => { by[r.type] = r; });
  assert.strictEqual(by.digital.pending, 1);
  assert.strictEqual(by.digital.value, '2 registros');
  assert.strictEqual(by.falta.value, '1 dia');
  assert.strictEqual(by.atestado.value, '2 dias');
  assert.strictEqual(by.hora_extra.value, '1h30');
  assert.strictEqual(by.hora_compensada.value, '0 min');
});
test('v0.5.1: vigenciaSummary — toda linha traz o rótulo do tipo (texto não some no Início)', () => {
  const s = L.defaultSettings();
  const period = L.periodByKey('2027-01', s.closingDay);
  const rows = L.vigenciaSummary([
    { type: 'digital', date: '2026-12-26', resolved: false },
    { type: 'falta', absenceKind: 'justificada', date: '2026-12-26', endDate: '2026-12-26', resolved: false }
  ], period, s);
  assert.ok(rows.every(r => typeof r.label === 'string' && r.label.length > 0),
    'nenhuma linha sem rótulo (pendente, ocorrência ou zerado)');
  const by = {}; rows.forEach(r => { by[r.type] = r; });
  assert.strictEqual(by.digital.label, 'Registro de Digital');
  assert.strictEqual(by.falta.label, 'Faltas');
  assert.strictEqual(by.atestado.label, 'Atestado');
  assert.strictEqual(by.hora_extra.label, 'Hora extra');
  assert.strictEqual(by.hora_compensada.label, 'Hora compensada');
});
test('v0.5.0: faltasSummary — temporário sem justificada; antiga com ocorrência aparece', () => {
  const s = L.defaultSettings();
  s.profile = 'temporario'; s.justEnabled = false; s.abonadaMode = 'intervalo';
  const period = L.periodByKey('2027-01', s.closingDay);
  const vazia = L.faltasSummary([], period, s);
  assert.ok(!vazia.some(r => r.kind === 'justificada'));
  assert.ok(vazia.some(r => r.kind === 'abonada'));
  assert.ok(vazia.some(r => r.kind === 'atestado'));
  assert.ok(vazia.every(r => r.priority === 2 && r.count === 0));
  const antiga = L.faltasSummary(
    [{ type: 'justificada', date: '2026-12-26', endDate: '2026-12-26', resolved: true }],
    period, s);
  assert.ok(antiga.some(r => r.kind === 'justificada' && r.count === 1));
});



/* ---------- v0.5.0: remodelagem de faltas ---------- */
test('v0.5.0: migração — abonada/justificada antigas viram Falta com subtipo e contam na cota', () => {
  const st = L.sanitizeState({ settings: L.defaultSettings(), notes: [
    { id: 'a', type: 'abonada', date: '2026-12-21', endDate: '2026-12-21' },
    { id: 'j', type: 'justificada', date: '2026-12-22', endDate: '2026-12-23' },
    { id: 't', type: 'atestado', date: '2026-12-24', endDate: '2026-12-24' }
  ] });
  assert.strictEqual(st.notes[0].type, 'falta');
  assert.strictEqual(st.notes[0].absenceKind, 'abonada');
  assert.strictEqual(st.notes[1].absenceKind, 'justificada');
  assert.strictEqual(st.notes[2].atestadoPeriod, 'dia');
  assert.strictEqual(L.quotaUsage(st.notes, st.settings, 'abonada', 2027, 17).recorded, 1);
  assert.strictEqual(L.quotaUsage(st.notes, st.settings, 'justificada', 2027, 17).recorded, 2);
});
test('v0.5.0: falta outra exige motivo; folga/licença sem cota nem aviso', () => {
  const hoje = '2026-12-26';
  assert.ok(L.validateNote({ type: 'falta', absenceKind: 'outra',
    date: '2027-01-10', endDate: '2027-01-10' }, hoje).absenceReason);
  assert.deepStrictEqual(L.validateNote({ type: 'falta', absenceKind: 'outra',
    absenceReason: 'injustificada', date: '2027-01-10',
    endDate: '2027-01-10' }, hoje), {});
  assert.ok(L.validateNote({ type: 'falta', date: '2027-01-10',
    endDate: '2027-01-10' }, hoje).absenceKind);
  const s = L.defaultSettings();
  ['folga_aniversario', 'licenca', 'outra'].forEach(k => {
    assert.deepStrictEqual(L.noteWarnings([], s,
      { type: 'falta', absenceKind: k, date: '2027-01-10',
        endDate: '2027-01-12' }), [], k);
  });
});
test('v0.5.0: atestado com período e faixa (igual erro, menor vira a noite)', () => {
  const hoje = '2026-12-26';
  assert.deepStrictEqual(L.validateNote({ type: 'atestado',
    atestadoPeriod: 'manha', date: '2027-01-10', endDate: '2027-01-10' },
    hoje), {});
  assert.ok(L.validateNote({ type: 'atestado', atestadoPeriod: 'faixa',
    date: '2027-01-10', endDate: '2027-01-10',
    startTime: '08:00', endTime: '08:00' }, hoje).endTime);
  assert.deepStrictEqual(L.validateNote({ type: 'atestado',
    atestadoPeriod: 'faixa', date: '2027-01-10', endDate: '2027-01-10',
    startTime: '22:00', endTime: '02:00' }, hoje), {});
  assert.strictEqual(L.atestadoPeriodLabel({ atestadoPeriod: 'faixa',
    startTime: '22:00', endTime: '02:00' }), '22:00 às 02:00 (vira a noite)');
  assert.strictEqual(L.atestadoPeriodLabel({}), 'Dia inteiro');
});
test('v0.5.0: importação valida subtipo/período nomeando a anotação; antigo importa', () => {
  const base = { app: 'anotacoes-do-ponto', version: 2,
    settings: L.defaultSettings(), notes: [] };
  const ruim = JSON.parse(JSON.stringify(base));
  ruim.notes = [{ id: 'x', type: 'falta', absenceKind: 'injustificada',
    date: '2027-01-10', endDate: '2027-01-10' }];
  const r1 = L.validateBackup(ruim);
  assert.strictEqual(r1.ok, false);
  assert.ok(r1.error.includes('anotação 1'), r1.error);
  const ruim2 = JSON.parse(JSON.stringify(base));
  ruim2.notes = [{ id: 'y', type: 'atestado', atestadoPeriod: 'madrugada',
    date: '2027-01-10', endDate: '2027-01-10' }];
  assert.strictEqual(L.validateBackup(ruim2).ok, false);
  const bom = JSON.parse(JSON.stringify(base));
  bom.notes = [
    { id: 'a', type: 'falta', absenceKind: 'outra',
      absenceReason: 'injustificada', date: '2027-01-10',
      endDate: '2027-01-10' },
    { id: 'b', type: 'atestado', atestadoPeriod: 'tarde',
      date: '2027-01-11', endDate: '2027-01-11' },
    { id: 'c', type: 'abonada', date: '2027-01-12', endDate: '2027-01-12' }
  ];
  const r3 = L.validateBackup(bom);
  assert.strictEqual(r3.ok, true, r3.error);
  assert.strictEqual(r3.state.notes[2].absenceKind, 'abonada');
});
test('v0.5.0: disponibilidade por subtipo e busca por subtipo/motivo', () => {
  const s = L.defaultSettings();
  const desc = L.typeAvailabilityDescription('falta', [], s, '2026-12-26', 'abonada');
  assert.ok(desc.includes('restam 6 de 6'), desc);
  const descJ = L.typeAvailabilityDescription('falta', [], s, '2026-12-26', 'justificada');
  assert.ok(descJ.includes('Restam 6 de 6'), descJ);
  const notes = [
    { type: 'falta', absenceKind: 'outra', absenceReason: 'injustificada',
      date: '2027-01-10', note: '' },
    { type: 'falta', absenceKind: 'licenca', date: '2027-01-11', note: '' }
  ];
  assert.strictEqual(L.searchNotes(notes, 'injustificada').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'licenca').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'faltas').length, 2);
});


test('v0.5.2: abonada é de um dia só (sem vários dias)', () => {
  assert.strictEqual(L.allowsMultiDay({ type: 'falta', absenceKind: 'abonada' }), false);
  assert.strictEqual(L.allowsMultiDay({ type: 'abonada' }), false);
  ['justificada','licenca','outra'].forEach(k =>
    assert.strictEqual(L.allowsMultiDay({ type: 'falta', absenceKind: k }), true, k));
  assert.strictEqual(L.allowsMultiDay({ type: 'atestado' }), true);
  const erros = L.validateNote({ type: 'falta', absenceKind: 'abonada',
    date: '2027-01-10', endDate: '2027-01-12' }, '2026-12-26');
  assert.ok(erros.endDate && erros.endDate.includes('um dia só'), JSON.stringify(erros));
  assert.deepStrictEqual(L.validateNote({ type: 'falta', absenceKind: 'justificada',
    date: '2027-01-10', endDate: '2027-01-12' }, '2026-12-26'), {});
  /* Migração/importação antiga: abonada de vários dias colapsa p/ 1 dia
     sem recusar o backup (regra nova não invalida anotação antiga). */
  const st = L.sanitizeState({ notes: [
    { id: 'a', type: 'abonada', date: '2027-01-10', endDate: '2027-01-12' },
    { id: 'b', type: 'falta', absenceKind: 'abonada', date: '2027-02-10', endDate: '2027-02-11' },
    { id: 'c', type: 'falta', absenceKind: 'licenca', date: '2027-03-10', endDate: '2027-03-12' }
  ]});
  assert.strictEqual(st.notes[0].endDate, '2027-01-10');
  assert.strictEqual(st.notes[1].endDate, '2027-02-10');
  assert.strictEqual(st.notes[2].endDate, '2027-03-12');
  assert.strictEqual(L.noteDays({ type: 'falta', absenceKind: 'abonada',
    date: '2027-01-10', endDate: '2027-01-12' }), 1);
});


test('v0.5.4: folha Nova lista os tipos de falta, sem saldo', () => {
  const s = L.defaultSettings();
  /* v0.6.0 (auditoria, item 6): descrição curta p/ o item Faltas ter
     a mesma altura dos outros da folha. */
  assert.strictEqual(L.absenceKindsDescription(s),
    'Abonada, justificada e outras faltas');
  const temp = L.applyPreset(s, 'temporario');
  assert.strictEqual(L.absenceKindsDescription(temp),
    'Abonada e outras faltas');
});

test('v0.6.0: folga aniversário é de um dia só, uma por ano-calendário', () => {
  const s = L.defaultSettings();
  assert.strictEqual(L.allowsMultiDay(
    { type: 'falta', absenceKind: 'folga_aniversario' }), false);
  const erros = L.validateNote({ type: 'falta',
    absenceKind: 'folga_aniversario', date: '2027-05-10',
    endDate: '2027-05-12' }, '2026-12-26');
  assert.ok(erros.endDate && erros.endDate.includes('ano-calendário'),
    JSON.stringify(erros));
  /* Migração: intervalo antigo colapsa p/ o dia inicial, conta 1 dia. */
  const st = L.sanitizeState({ notes: [
    { id: 'f', type: 'falta', absenceKind: 'folga_aniversario',
      date: '2027-05-10', endDate: '2027-05-12' }] });
  assert.strictEqual(st.notes[0].endDate, '2027-05-10');
  assert.strictEqual(L.noteDays({ type: 'falta',
    absenceKind: 'folga_aniversario', date: '2027-05-10',
    endDate: '2027-05-12' }), 1);
  /* Aviso sem bloquear: outra folga no mesmo ano-calendário. */
  const existing = [{ id: 'f1', type: 'falta',
    absenceKind: 'folga_aniversario', date: '2027-05-10',
    endDate: '2027-05-10' }];
  const w = L.noteWarnings(existing, s, { id: null, type: 'falta',
    absenceKind: 'folga_aniversario', date: '2027-09-01',
    endDate: '2027-09-01' });
  assert.strictEqual(w.length, 1);
  assert.ok(w[0].includes('ano-calendário'), w[0]);
  /* Ano diferente não avisa; editar a própria também não. */
  assert.deepStrictEqual(L.noteWarnings(existing, s, { id: null,
    type: 'falta', absenceKind: 'folga_aniversario', date: '2028-05-10',
    endDate: '2028-05-10' }), []);
  assert.deepStrictEqual(L.noteWarnings(existing, s, { id: 'f1',
    type: 'falta', absenceKind: 'folga_aniversario', date: '2027-05-10',
    endDate: '2027-05-10' }), []);
});


/* ---------- edge cases (v0.6.4): datas, vigências e ano da cota ---------- */
test('edge: fechamentos 28/29/30/31 em fevereiro bissexto e não bissexto', () => {
  /* 28: em ano bissexto fevereiro ainda tem o dia 29, que já é março. */
  assert.strictEqual(L.effectiveClosing(2028, 2, 28), '2028-02-28');
  assert.strictEqual(L.periodByKey('2028-03', 28).start, '2028-02-29');
  assert.strictEqual(L.periodForDate('2028-02-29', 28).key, '2028-03');
  /* 29: clamp para 28 no ano comum, 29 no bissexto. */
  assert.strictEqual(L.effectiveClosing(2027, 2, 29), '2027-02-28');
  assert.strictEqual(L.effectiveClosing(2028, 2, 29), '2028-02-29');
  assert.strictEqual(L.periodByKey('2027-03', 29).start, '2027-03-01');
  assert.strictEqual(L.periodByKey('2028-03', 29).start, '2028-03-01');
  /* 30 e 31: mesmo clamp, março começa dia 1 nos dois anos. */
  [30, 31].forEach(cd => {
    assert.strictEqual(L.effectiveClosing(2027, 2, cd), '2027-02-28');
    assert.strictEqual(L.effectiveClosing(2028, 2, cd), '2028-02-29');
    assert.strictEqual(L.periodByKey('2027-03', cd).start, '2027-03-01');
    assert.strictEqual(L.periodByKey('2028-03', cd).start, '2028-03-01');
  });
  /* Abril (30 dias) com fechamento 31 fecha dia 30; maio começa dia 1. */
  assert.strictEqual(L.effectiveClosing(2027, 4, 31), '2027-04-30');
  assert.strictEqual(L.periodByKey('2027-05', 31).start, '2027-05-01');
});
test('edge: vigências contíguas para todo fechamento 1–31 (propriedade)', () => {
  for (let cd = 1; cd <= 31; cd++) {
    let key = '2026-11';
    for (let i = 0; i < 18; i++) {
      const p = L.periodByKey(key, cd);
      const next = L.periodByKey(L.shiftPeriodKey(key, 1), cd);
      assert.ok(p.start <= p.end, cd + ' ' + key + ' início depois do fim');
      assert.strictEqual(L.addDays(p.end, 1), next.start,
        cd + ' ' + key + ' buraco/sobreposição com a próxima');
      assert.strictEqual(L.periodForDate(p.start, cd).key, key);
      assert.strictEqual(L.periodForDate(p.end, cd).key, key);
      assert.strictEqual(L.periodForDate(next.start, cd).key, next.key);
      key = next.key;
    }
  }
});
test('edge: virada de ano e ano da cota nas bordas de cada fechamento', () => {
  /* Fechamento 31: 31/12 é dezembro (cota do ano), 01/01 já é janeiro. */
  assert.strictEqual(L.periodForDate('2026-12-31', 31).key, '2026-12');
  assert.strictEqual(L.periodForDate('2026-12-31', 31).year, 2026);
  assert.strictEqual(L.periodForDate('2027-01-01', 31).key, '2027-01');
  assert.strictEqual(L.periodForDate('2027-01-01', 31).year, 2027);
  /* Fechamento 1: 31/12 e 01/01 caem na vigência de janeiro (cota nova). */
  assert.strictEqual(L.periodForDate('2026-12-31', 1).key, '2027-01');
  assert.strictEqual(L.periodForDate('2027-01-01', 1).key, '2027-01');
  assert.strictEqual(L.periodForDate('2027-01-02', 1).key, '2027-02');
  /* shiftPeriodKey atravessa o ano nos dois sentidos. */
  assert.strictEqual(L.shiftPeriodKey('2026-12', 1), '2027-01');
  assert.strictEqual(L.shiftPeriodKey('2027-01', -1), '2026-12');
  assert.strictEqual(L.shiftPeriodKey('2027-01', 12), '2028-01');
  assert.strictEqual(L.shiftPeriodKey('2027-01', -13), '2025-12');
});
test('edge: isValidISO rejeita data impossível e formato frouxo', () => {
  assert.strictEqual(L.isValidISO('2028-02-29'), true);
  assert.strictEqual(L.isValidISO('2027-02-29'), false);
  assert.strictEqual(L.isValidISO('2027-04-31'), false);
  assert.strictEqual(L.isValidISO('2027-00-10'), false);
  assert.strictEqual(L.isValidISO('2027-13-10'), false);
  assert.strictEqual(L.isValidISO('2027-01-00'), false);
  assert.strictEqual(L.isValidISO('2027-1-5'), false);
  assert.strictEqual(L.isValidISO(''), false);
  assert.strictEqual(L.isValidISO(null), false);
  assert.strictEqual(L.isValidISO(20270105), false);
});
test('edge: addMonthsClamp negativo e 29/02 somando anos', () => {
  assert.strictEqual(L.addMonthsClamp('2027-03-31', -1), '2027-02-28');
  assert.strictEqual(L.addMonthsClamp('2028-02-29', 12), '2029-02-28');
  assert.strictEqual(L.addMonthsClamp('2028-02-29', 48), '2032-02-29');
  assert.strictEqual(L.addMonthsClamp('2026-10-31', 4), '2027-02-28');
  assert.strictEqual(L.addMonthsClamp('2027-01-15', 0), '2027-01-15');
});
test('edge: notesInPeriod inclui início e fim; defaultDateForPeriod nas bordas', () => {
  const period = L.periodByKey('2027-01', 17); /* 18/12/2026 a 17/01/2027 */
  const notes = [
    { id: 'antes', date: '2026-12-17' }, { id: 'inicio', date: '2026-12-18' },
    { id: 'fim', date: '2027-01-17' }, { id: 'depois', date: '2027-01-18' }
  ];
  assert.deepStrictEqual(L.notesInPeriod(notes, period, 17).map(n => n.id),
    ['inicio', 'fim']);
  assert.strictEqual(L.defaultDateForPeriod(period, '2026-12-01'), '2026-12-18');
  assert.strictEqual(L.defaultDateForPeriod(period, '2027-01-10'), '2027-01-10');
  assert.strictEqual(L.defaultDateForPeriod(period, '2027-02-01'), '2027-01-17');
});

/* ---------- edge cases: cotas e limites ---------- */
test('edge: cota no limite exato não avisa; um acima avisa sem bloquear', () => {
  const s = L.defaultSettings(); /* cota 6, máx 1/vigência, fechamento 17 */
  const cinco = [2, 3, 4, 5, 6].map(m => ({ id: 'a' + m, type: 'falta',
    absenceKind: 'abonada', date: '2027-0' + m + '-10',
    endDate: '2027-0' + m + '-10' }));
  /* 5 usadas + esta = 6, exatamente a cota: sem aviso. */
  assert.deepStrictEqual(L.noteWarnings(cinco, s, { id: null, type: 'falta',
    absenceKind: 'abonada', date: '2027-08-10', endDate: '2027-08-10' }), []);
  /* 6 usadas + esta passa: avisa (mas validateNote não bloqueia). */
  const seis = cinco.concat([{ id: 'a7', type: 'falta',
    absenceKind: 'abonada', date: '2027-07-10', endDate: '2027-07-10' }]);
  const w = L.noteWarnings(seis, s, { id: null, type: 'falta',
    absenceKind: 'abonada', date: '2027-08-10', endDate: '2027-08-10' });
  assert.strictEqual(w.length, 1);
  assert.ok(w[0].includes('cota de abonadas de 2027'), w[0]);
  assert.deepStrictEqual(L.validateNote({ type: 'falta',
    absenceKind: 'abonada', date: '2027-08-10', endDate: '2027-08-10' },
    '2026-12-26'), {}, 'aviso nunca vira bloqueio');
});
test('edge: máximo por vigência 0, 1 e 2 (aviso e disponibilidade coerentes)', () => {
  const s = L.defaultSettings();
  const nova = { id: null, type: 'falta', absenceKind: 'abonada',
    date: '2027-01-10', endDate: '2027-01-10' };
  const uma = [{ id: 'a', type: 'falta', absenceKind: 'abonada',
    date: '2027-01-05', endDate: '2027-01-05' }];
  const duas = uma.concat([{ id: 'b', type: 'falta', absenceKind: 'abonada',
    date: '2027-01-06', endDate: '2027-01-06' }]);
  const cfg = max => Object.assign({}, s, { abonadaMaxPerPeriod: max });
  /* Máximo 2: uma na vigência não avisa, duas avisam. */
  assert.deepStrictEqual(L.noteWarnings(uma, cfg(2), nova), []);
  assert.ok(L.noteWarnings(duas, cfg(2), nova)
    .some(m => m.includes('máximo de 2 abonadas')));
  /* Máximo 1: uma já avisa. */
  assert.ok(L.noteWarnings(uma, cfg(1), nova)
    .some(m => m.includes('máximo de 1 abonada')));
  /* Máximo 0 é configurável nos Ajustes (min=0): avisa sempre e a
     disponibilidade NÃO pode dizer "pode tirar" (bug pego neste teste). */
  assert.ok(L.noteWarnings([], cfg(0), nova)
    .some(m => m.includes('máximo de 0 abonadas')));
  const desc0 = L.typeAvailabilityDescription('falta', [], cfg(0),
    '2026-12-26', 'abonada');
  assert.ok(!desc0.includes('Pode tirar'), desc0);
  assert.ok(desc0.includes('0'), desc0);
});
test('edge: cota zerada, baseline maior que a cota e justificadas zeradas', () => {
  const s = L.defaultSettings();
  const semCota = Object.assign({}, s, { abonadaQuota: 0, justQuota: 0 });
  assert.strictEqual(L.typeAvailabilityDescription('falta', [], semCota,
    '2026-12-26', 'justificada'), 'Sem saldo em 2027');
  assert.ok(L.noteWarnings([], semCota, { id: null, type: 'falta',
    absenceKind: 'justificada', date: '2027-01-10',
    endDate: '2027-01-10' }).length >= 1);
  /* Saldo inicial já usado maior que a cota: restam trava em 0. */
  const estourado = Object.assign({}, s,
    { baselines: { abonada: { '2027': 9 }, justificada: { '2027': 6 } } });
  const bal = L.quotaBalance([], estourado, 'abonada', 2027, 17);
  assert.deepStrictEqual(
    { used: bal.used, remaining: bal.remaining, alert: bal.alert },
    { used: 9, remaining: 0, alert: 'esgotado' });
  const linhas = L.saldoLines(L.periodByKey('2027-01', 17), [],
    estourado, '2026-12-26');
  assert.ok(linhas[0].includes('restam 0 de 6 (usadas 9)'), linhas[0]);
  assert.ok(linhas[1].includes('restam 0 de 6 (usadas 6)'), linhas[1]);
  /* Justificada de vários dias atravessando o limite avisa uma vez. */
  const quase = Object.assign({}, s,
    { baselines: { abonada: {}, justificada: { '2027': 5 } } });
  const w = L.noteWarnings([], quase, { id: null, type: 'falta',
    absenceKind: 'justificada', date: '2027-01-10', endDate: '2027-01-12' });
  assert.strictEqual(w.length, 1);
});
test('edge: sanitizeSettings trava valores fora da faixa', () => {
  const s = L.sanitizeSettings({ closingDay: 0, justQuota: 9999,
    abonadaQuota: -1, abonadaMaxPerPeriod: 99, intervalMonths: 25,
    theme: 'nada', profile: 'nada', abonadaMode: 'nada',
    baselines: { abonada: { '1999': 3, '2101': 3, '2027': 9999 },
                 justificada: { '2027': -2 } } });
  assert.strictEqual(s.closingDay, 1);
  assert.strictEqual(s.justQuota, 366);
  assert.strictEqual(s.abonadaQuota, 0);
  assert.strictEqual(s.abonadaMaxPerPeriod, 31);
  assert.strictEqual(s.intervalMonths, 24);
  assert.strictEqual(s.theme, 'sistema');
  assert.strictEqual(s.profile, 'efetivo');
  assert.strictEqual(s.abonadaMode, 'anual');
  assert.deepStrictEqual(s.baselines.abonada, { '2027': 366 });
  assert.deepStrictEqual(s.baselines.justificada, { '2027': 0 });
  assert.strictEqual(L.sanitizeSettings({ closingDay: 'x' }).closingDay, 17);
  assert.strictEqual(L.sanitizeSettings(null).closingDay, 17);
});

/* ---------- edge cases: temporário (intervalo) ---------- */
test('edge: intervalo nas bordas de mês e ano (31/12, 29/02, gozo futuro)', () => {
  const cfg = extra => tempSettings(extra);
  /* Gozo 31/12 + 2 meses = fim de fevereiro (28 ou 29). */
  assert.strictEqual(L.abonadaIntervalStatus([], cfg({ lastTaken: '2026-12-31' }),
    '2027-02-27').nextRight, '2027-02-28');
  assert.strictEqual(L.abonadaIntervalStatus([], cfg({ lastTaken: '2027-12-31' }),
    '2028-02-28').nextRight, '2028-02-29');
  /* Gozo em 29/02 + 2 meses = 29/04. */
  assert.strictEqual(L.abonadaIntervalStatus([], cfg({ lastTaken: '2028-02-29' }),
    '2028-04-28').nextRight, '2028-04-29');
  /* Último gozo no futuro (campo preenchido errado/planejado): ainda
     não disponível, direito só depois do intervalo contado dele. */
  const futuro = L.abonadaIntervalStatus([], cfg({ lastTaken: '2027-06-01' }),
    '2026-12-26');
  assert.strictEqual(futuro.available, false);
  assert.strictEqual(futuro.nextRight, '2027-08-01');
  /* Início de contagem no futuro também não libera antes da hora. */
  const inicio = L.abonadaIntervalStatus([], cfg({ countStart: '2027-01-01' }),
    '2026-12-26');
  assert.strictEqual(inicio.available, false);
  assert.strictEqual(inicio.nextRight, '2027-03-01');
  /* Abonada antiga de vários dias: referência é o último dia do gozo. */
  const antiga = L.abonadaIntervalStatus(
    [{ id: 'a', type: 'abonada', date: '2026-12-10', endDate: '2026-12-12' }],
    cfg({}), '2026-12-26');
  assert.strictEqual(antiga.reference, '2026-12-12');
  /* Intervalo de 1 mês e de 12 meses na descrição (plural certo). */
  assert.ok(L.typeAvailabilityDescription('falta', [],
    cfg({ intervalMonths: 1, lastTaken: '2026-12-20' }),
    '2026-12-26', 'abonada').includes('1 a cada 1 mês'));
  assert.ok(L.typeAvailabilityDescription('falta', [],
    cfg({ intervalMonths: 12, lastTaken: '2026-12-20' }),
    '2026-12-26', 'abonada').includes('1 a cada 12 meses'));
  /* Aviso ao lançar antes do direito; no dia do direito, sem aviso. */
  const s = cfg({ lastTaken: '2026-11-20' }); /* direito em 20/01/2027 */
  assert.strictEqual(L.noteWarnings([], s, { id: null, type: 'falta',
    absenceKind: 'abonada', date: '2027-01-19', endDate: '2027-01-19' }).length, 1);
  assert.deepStrictEqual(L.noteWarnings([], s, { id: null, type: 'falta',
    absenceKind: 'abonada', date: '2027-01-20', endDate: '2027-01-20' }), []);
});

/* ---------- edge cases: folga aniversário e falta outra ---------- */
test('edge: folga aniversário na virada do ano e com duas no mesmo ano', () => {
  const s = L.defaultSettings();
  const dez = [{ id: 'f', type: 'falta', absenceKind: 'folga_aniversario',
    date: '2026-12-31', endDate: '2026-12-31' }];
  /* 01/01 do ano seguinte não avisa; outro dia de 2026 avisa. */
  assert.deepStrictEqual(L.noteWarnings(dez, s, { id: null, type: 'falta',
    absenceKind: 'folga_aniversario', date: '2027-01-01',
    endDate: '2027-01-01' }), []);
  assert.strictEqual(L.noteWarnings(dez, s, { id: null, type: 'falta',
    absenceKind: 'folga_aniversario', date: '2026-01-05',
    endDate: '2026-01-05' }).length, 1);
  /* Backup com folga de vários dias importa e colapsa (sem recusar). */
  const r = L.validateBackup({ app: 'anotacoes-do-ponto', version: 2,
    settings: s, notes: [{ id: 'f2', type: 'falta',
      absenceKind: 'folga_aniversario', date: '2027-05-10',
      endDate: '2027-05-12' }] });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.state.notes[0].endDate, '2027-05-10');
});
test('edge: falta outra com motivo só espaços, longo demais e subtipo inválido', () => {
  const hoje = '2026-12-26';
  ['   ', '\t\n ', ''].forEach(motivo => {
    assert.ok(L.validateNote({ type: 'falta', absenceKind: 'outra',
      absenceReason: motivo, date: '2027-01-10', endDate: '2027-01-10' },
      hoje).absenceReason, JSON.stringify(motivo));
  });
  /* Motivo muito longo: formulário aceita, leitura trava em 120. */
  const longo = 'x'.repeat(500);
  assert.deepStrictEqual(L.validateNote({ type: 'falta',
    absenceKind: 'outra', absenceReason: longo, date: '2027-01-10',
    endDate: '2027-01-10' }, hoje), {});
  const st = L.sanitizeState({ notes: [{ id: 'o', type: 'falta',
    absenceKind: 'outra', absenceReason: longo, date: '2027-01-10' }] });
  assert.strictEqual(st.notes[0].absenceReason.length, 120);
  /* Subtipo inventado: formulário e backup rejeitam nomeando a anotação. */
  assert.ok(L.validateNote({ type: 'falta', absenceKind: 'injustificada',
    date: '2027-01-10', endDate: '2027-01-10' }, hoje).absenceKind);
  const r = L.validateBackup({ app: 'anotacoes-do-ponto', version: 2,
    settings: L.defaultSettings(), notes: [
      { id: 'ok', type: 'digital', date: '2026-12-20' },
      { id: 'x', type: 'falta', date: '2027-01-10', endDate: '2027-01-10' }] });
  assert.strictEqual(r.ok, false);
  assert.ok(r.error.includes('anotação 2'), r.error);
});

/* ---------- edge cases: atestado ---------- */
test('edge: atestado todos os períodos, faixa de 1 min e vários dias com faixa', () => {
  const hoje = '2026-12-26';
  ['dia', 'manha', 'tarde', 'noite'].forEach(p => {
    assert.deepStrictEqual(L.validateNote({ type: 'atestado',
      atestadoPeriod: p, date: '2027-01-10', endDate: '2027-01-12' },
      hoje), {}, p);
  });
  assert.strictEqual(L.atestadoPeriodLabel({ atestadoPeriod: 'noite' }), 'Noite');
  /* Faixa cruzando a meia-noite por 1 minuto e faixa mínima no dia. */
  assert.deepStrictEqual(L.validateNote({ type: 'atestado',
    atestadoPeriod: 'faixa', date: '2027-01-10', endDate: '2027-01-10',
    startTime: '23:59', endTime: '00:00' }, hoje), {});
  assert.strictEqual(L.atestadoPeriodLabel({ atestadoPeriod: 'faixa',
    startTime: '23:59', endTime: '00:00' }), '23:59 às 00:00 (vira a noite)');
  assert.strictEqual(L.atestadoPeriodLabel({ atestadoPeriod: 'faixa',
    startTime: '00:00', endTime: '00:01' }), '00:00 às 00:01');
  /* Faixa sem horários e período inventado são erro de campo. */
  const semHora = L.validateNote({ type: 'atestado', atestadoPeriod: 'faixa',
    date: '2027-01-10', endDate: '2027-01-10' }, hoje);
  assert.ok(semHora.startTime && semHora.endTime);
  assert.ok(L.validateNote({ type: 'atestado', atestadoPeriod: 'madrugada',
    date: '2027-01-10', endDate: '2027-01-10' }, hoje).atestadoPeriod);
  /* Vários dias com faixa: conta os dias e a linha mostra os dois. */
  const nota = { type: 'atestado', atestadoPeriod: 'faixa',
    startTime: '22:00', endTime: '02:00', date: '2027-01-10',
    endDate: '2027-01-12', resolved: false };
  assert.strictEqual(L.noteDays(nota), 3);
  assert.ok(L.noteLine(nota).includes('(3 dias)'), L.noteLine(nota));
  assert.ok(L.noteLine(nota).includes('vira a noite'), L.noteLine(nota));
  /* Leitura tolerante: período inválido vira dia inteiro. */
  const st = L.sanitizeState({ notes: [{ id: 'a', type: 'atestado',
    atestadoPeriod: 'madrugada', date: '2027-01-10' }] });
  assert.strictEqual(st.notes[0].atestadoPeriod, 'dia');
});

/* ---------- edge cases: digital e horas ---------- */
test('edge: digital/hora extra hoje qualquer hora, amanhã bloqueado', () => {
  const hoje = '2026-12-26';
  assert.deepStrictEqual(L.validateNote({ type: 'digital', date: hoje,
    time: '23:59', moment: 'saida' }, hoje), {});
  assert.deepStrictEqual(L.validateNote({ type: 'digital',
    date: '2026-12-25', time: '00:00', moment: 'entrada' }, hoje), {});
  assert.ok(L.validateNote({ type: 'hora_extra', date: '2026-12-27',
    startTime: '22:00', endTime: '02:00' }, hoje).date,
    'virada de noite não salva hora extra futura');
  /* Hora compensada futura é planejamento: aceita, igual continua erro. */
  assert.deepStrictEqual(L.validateNote({ type: 'hora_compensada',
    date: '2027-06-01', startTime: '08:00', endTime: '12:00' }, hoje), {});
  assert.ok(L.validateNote({ type: 'hora_compensada', date: '2027-06-01',
    startTime: '08:00', endTime: '08:00' }, hoje).endTime);
  /* Horário fora do formato 24h com dois dígitos é erro. */
  ['24:00', '7:00', '07:60', 'ab:cd'].forEach(t => {
    assert.ok(L.validateNote({ type: 'digital', date: hoje, time: t,
      moment: 'entrada' }, hoje).time, t);
  });
  assert.ok(L.validateNote({ type: 'digital', date: hoje, time: '07:00',
    moment: 'cafe' }, hoje).moment);
});
test('edge: durações extremas e formatMinutes nas bordas', () => {
  assert.strictEqual(L.hoursMinutes('00:00', '00:01'), 1);
  assert.strictEqual(L.hoursMinutes('00:00', '23:59'), 1439);
  assert.strictEqual(L.hoursMinutes('23:59', '00:00'), 1);
  assert.strictEqual(L.formatMinutes(1), '1 min');
  assert.strictEqual(L.formatMinutes(59), '59 min');
  assert.strictEqual(L.formatMinutes(60), '1h');
  assert.strictEqual(L.formatMinutes(61), '1h01');
  assert.strictEqual(L.formatMinutes(119), '1h59');
  assert.strictEqual(L.formatMinutes(120), '2h');
  assert.strictEqual(L.formatMinutes(1439), '23h59');
  /* Intervalo de datas: exatamente um ano passa, um dia a mais não. */
  assert.deepStrictEqual(L.validateNote({ type: 'atestado',
    date: '2027-01-01', endDate: '2028-01-01' }, '2026-12-26'), {});
  assert.ok(L.validateNote({ type: 'atestado', date: '2027-01-01',
    endDate: '2028-01-02' }, '2026-12-26').endDate);
});

/* ---------- edge cases: backup e importação ---------- */
test('edge: backup com lixo, campos extras e versões nas bordas', () => {
  const base = { app: 'anotacoes-do-ponto', version: 2,
    settings: L.defaultSettings(), notes: [] };
  [null, undefined, 'texto', 42, [], true].forEach(lixo => {
    assert.strictEqual(L.validateBackup(lixo).ok, false, String(lixo));
  });
  assert.strictEqual(L.validateBackup(Object.assign({}, base,
    { app: 'outro-app' })).ok, false);
  assert.strictEqual(L.validateBackup(Object.assign({}, base,
    { version: '2' })).ok, false, 'versão como texto é ilegível');
  assert.strictEqual(L.validateBackup(Object.assign({}, base,
    { version: 2.5 })).ok, false, 'versão futura fracionária recusa');
  const semVersao = Object.assign({}, base); delete semVersao.version;
  assert.strictEqual(L.validateBackup(semVersao).ok, true);
  /* Campos extras (topo, anotação e configurações) são ignorados. */
  const extra = JSON.parse(JSON.stringify(base));
  extra.campoNovo = { qualquer: 1 };
  extra.settings.campoNovo = true;
  extra.notes = [{ id: 'a', type: 'digital', date: '2026-12-20',
    time: '07:00', moment: 'entrada', campoNovo: 'x' }];
  const r = L.validateBackup(extra);
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.state.notes[0].campoNovo, undefined);
  assert.strictEqual(r.state.settings.campoNovo, undefined);
  /* Lista vazia importa e zera as anotações (substituir, sem mesclar). */
  assert.deepStrictEqual(L.validateBackup(base).state.notes, []);
});
test('edge: backup ids duplicados, vazios, ausentes e muitas anotações', () => {
  const base = { app: 'anotacoes-do-ponto', version: 2,
    settings: L.defaultSettings(), notes: [] };
  const dup = Object.assign({}, base, { notes: [
    { id: 'mesmo', type: 'digital', date: '2026-12-20' },
    { id: 'mesmo', type: 'digital', date: '2026-12-21' }] });
  const rDup = L.validateBackup(dup);
  assert.strictEqual(rDup.ok, false);
  assert.ok(rDup.error.includes('anotação 2'), rDup.error);
  /* Id vazio ou ausente não é duplicado: ganha id novo e único. */
  const semId = Object.assign({}, base, { notes: [
    { id: '', type: 'digital', date: '2026-12-20' },
    { type: 'digital', date: '2026-12-21' },
    { id: '', type: 'digital', date: '2026-12-22' }] });
  const rSem = L.validateBackup(semId);
  assert.strictEqual(rSem.ok, true, rSem.error);
  const ids = rSem.state.notes.map(n => n.id);
  assert.strictEqual(new Set(ids).size, 3);
  assert.ok(ids.every(Boolean));
  /* Muitas anotações: importa tudo e a cota soma certo. */
  const muitas = Object.assign({}, base, { notes: [] });
  for (let i = 0; i < 500; i++) {
    muitas.notes.push({ id: 'n' + i, type: 'falta',
      absenceKind: 'justificada', date: '2027-01-10',
      endDate: '2027-01-10' });
  }
  const rMuitas = L.validateBackup(muitas);
  assert.strictEqual(rMuitas.ok, true, rMuitas.error);
  assert.strictEqual(rMuitas.state.notes.length, 500);
  assert.strictEqual(L.quotaUsage(rMuitas.state.notes,
    rMuitas.state.settings, 'justificada', 2027, 17).recorded, 500);
});
test('edge: backup estrutura quebrada nomeia a anotação e o motivo', () => {
  const base = { app: 'anotacoes-do-ponto', version: 2,
    settings: L.defaultSettings(), notes: [] };
  const casos = [
    [{ type: 'inventado', date: '2027-01-10' }, 'tipo desconhecido'],
    [{ type: 'atestado', date: '2027-01-10', endDate: '2027-01-09' },
      'data final anterior'],
    [{ type: 'atestado', date: '2027-01-01', endDate: '2028-06-01' },
      'maior que um ano'],
    [{ type: 'digital', date: '2026-12-20', time: '25:00' },
      'horário inválido'],
    [{ type: 'digital', date: '2026-12-20', resolved: 'sim' },
      'status'],
    [{ type: 'digital', date: '2026-12-20', createdAt: 'ontem' },
      'criação'],
    [{ type: 'falta', absenceKind: 'outra', absenceReason: 42,
      date: '2027-01-10' }, 'motivo da falta'],
    ['não é objeto', 'formato']
  ];
  casos.forEach(([nota, trecho]) => {
    const r = L.validateBackup(Object.assign({}, base, { notes: [
      { id: 'ok', type: 'digital', date: '2026-12-19' }, nota] }));
    assert.strictEqual(r.ok, false, JSON.stringify(nota));
    assert.ok(r.error.includes('anotação 2'), r.error);
    assert.ok(r.error.includes(trecho), r.error + ' sem "' + trecho + '"');
  });
  /* Configurações quebradas também recusam, dizendo o campo. */
  [{ closingDay: 17.5 }, { closingDay: '17' }, { justQuota: -1 },
   { theme: 'inventado' }, { profile: 'inventado' },
   { lastTaken: '2027-02-30' }].forEach(cfg => {
    const r = L.validateBackup(Object.assign({}, base,
      { settings: Object.assign(L.defaultSettings(), cfg) }));
    assert.strictEqual(r.ok, false, JSON.stringify(cfg));
    assert.ok(r.error.includes('Configurações'), r.error);
  });
  /* Configurações parciais (backup antigo) completam com o padrão. */
  const parcial = L.validateBackup({ version: 1,
    settings: { closingDay: 20 }, notes: [] });
  assert.strictEqual(parcial.ok, true, parcial.error);
  assert.strictEqual(parcial.state.settings.closingDay, 20);
  assert.strictEqual(parcial.state.settings.justQuota, 6);
});
test('edge: backup temporário com justificada antiga preserva e normaliza', () => {
  const r = L.validateBackup({ app: 'anotacoes-do-ponto', version: 2,
    settings: Object.assign(tempSettings(), { justEnabled: true }),
    notes: [{ id: 'j', type: 'justificada', date: '2026-12-21',
      endDate: '2026-12-21' }] });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.state.settings.justEnabled, false);
  assert.strictEqual(r.state.notes[0].absenceKind, 'justificada');
  /* A ocorrência antiga continua visível no compilado da aba Faltas. */
  const rows = L.faltasSummary(r.state.notes,
    L.periodByKey('2027-01', 17), r.state.settings);
  assert.ok(rows.some(row => row.kind === 'justificada' && row.count === 1));
});

/* ---------- edge cases: resumo, busca, ordenação ---------- */
test('edge: resumo vazio, uma pendência e tipos na ordem canônica', () => {
  const s = L.defaultSettings();
  const period = L.periodByKey('2027-01', 17);
  const vazio = L.summaryText(period, [], [], s, '2026-12-26');
  assert.ok(vazio.includes('Pendências: 0 de 0 anotações'), vazio);
  assert.ok(vazio.includes('Saldos:'), vazio);
  const notes = [
    { id: '1', type: 'hora_compensada', date: '2027-01-10',
      startTime: '08:00', endTime: '09:00', resolved: true },
    { id: '2', type: 'digital', date: '2027-01-10', time: '07:00',
      moment: 'entrada', resolved: false }
  ];
  const txt = L.summaryText(period, notes, notes, s, '2026-12-26');
  assert.ok(txt.includes('Pendências: 1 de 2 anotações'), txt);
  assert.ok(txt.indexOf('Registro de Digital') <
    txt.indexOf('Hora compensada'), 'ordem canônica dos tipos');
  /* Valores zerados do Nesta vigência com plural certo. */
  const rows = L.vigenciaSummary([], period, s);
  const by = {}; rows.forEach(r => { by[r.type] = r; });
  assert.strictEqual(by.digital.value, '0 registros');
  assert.strictEqual(by.falta.value, '0 dias');
  assert.strictEqual(by.hora_extra.value, '0 min');
  assert.ok(rows.every(r => r.priority === 2));
});
test('edge: busca com acento, caixa, termos fora de ordem e sem resultado', () => {
  const notes = [
    { id: '1', type: 'falta', absenceKind: 'licenca', date: '2027-01-10',
      note: 'Licença médica do joelho', resolved: false },
    { id: '2', type: 'atestado', atestadoPeriod: 'manha',
      date: '2027-01-11', note: '', resolved: true }
  ];
  assert.strictEqual(L.searchNotes(notes, 'LICENÇA MÉDICA').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'medica licenca').length, 1);
  assert.strictEqual(L.searchNotes(notes, '  joelho  ').length, 1);
  assert.strictEqual(L.searchNotes(notes, '2027-01-11').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'manha').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'resolvida').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'pendente').length, 1);
  assert.strictEqual(L.searchNotes(notes, 'inexistente').length, 0);
  assert.strictEqual(L.searchNotes(notes, '   ').length, 2);
  assert.strictEqual(L.normalizeText('Atestado ÇÃÕ'), 'atestado cao');
});
test('edge: ordenação com datas e createdAt iguais é estável', () => {
  const notes = [
    { id: 'a', date: '2027-01-10', resolved: false, createdAt: 5 },
    { id: 'b', date: '2027-01-10', resolved: false, createdAt: 5 },
    { id: 'c', date: '2027-01-10', resolved: true, createdAt: 99 },
    { id: 'd', date: '2027-01-10', resolved: false, createdAt: 9 }
  ];
  assert.deepStrictEqual(L.sortNotes(notes).map(n => n.id),
    ['d', 'a', 'b', 'c']);
  /* Duplicar é cópia profunda: mexer na cópia não toca a original. */
  const original = { id: 'x', type: 'falta', absenceKind: 'outra',
    absenceReason: 'motivo', date: '2027-01-10', resolved: true,
    createdAt: 1 };
  const copia = L.duplicateNote(original, 'y', 2);
  copia.absenceReason = 'outro motivo';
  assert.strictEqual(original.absenceReason, 'motivo');
  assert.strictEqual(copia.resolved, false);
});

/* ---------- edge cases: roda de meses ---------- */
test('edge: roda antes de jan/2027, futuro distante e fechamento 31', () => {
  /* Atual e exibida antes do início: roda começa em jan/2027 mesmo assim. */
  const antes = L.monthWheelOptions('2026-06', '2026-06', 17);
  assert.strictEqual(antes[0].key, '2027-01');
  assert.ok(!antes.some(o => o.isCurrent || o.isViewed));
  /* Exibida muito distante empurra o fim 5 anos além dela. */
  const longe = L.monthWheelOptions('2040-01', '2027-01', 17);
  assert.strictEqual(longe[longe.length - 1].key, '2045-01');
  assert.strictEqual(longe.filter(o => o.isViewed).length, 1);
  assert.strictEqual(longe.filter(o => o.isCurrent).length, 1);
  /* Chaves estritamente crescentes, sem duplicar. */
  const keys = longe.map(o => o.key);
  assert.strictEqual(new Set(keys).size, keys.length);
  for (let i = 1; i < keys.length; i++) assert.ok(keys[i] > keys[i - 1]);
  /* Fechamento 31: fevereiro da roda fecha no último dia. */
  const fev = L.monthWheelOptions('2027-01', '2027-01', 31)
    .find(o => o.key === '2027-02');
  assert.strictEqual(fev.start, '2027-02-01');
  assert.strictEqual(fev.end, '2027-02-28');
});
test('edge: wheelItemStyle âncoras exatas, fração simétrica e piso', () => {
  assert.deepStrictEqual(
    [0, 1, 2, 3].map(d => L.wheelItemStyle(d).fontSize),
    [31, 23.5, 19, 16]);
  assert.strictEqual(L.wheelItemStyle(0.5).fontSize,
    L.wheelItemStyle(-0.5).fontSize);
  assert.strictEqual(L.wheelItemStyle(0.5).tilt, -6.5);
  assert.strictEqual(L.wheelItemStyle(-0.5).tilt, 6.5);
  assert.strictEqual(L.wheelItemStyle(100).fontSize, 16);
  assert.strictEqual(L.wheelItemStyle(100).opacity, 0.12);
  assert.strictEqual(L.wheelItemStyle(100).tilt, -39);
  assert.strictEqual(L.wheelItemStyle(NaN).fontSize, 31);
});

console.log('\n' + passed + ' testes passaram' + (process.exitCode ? ' (com falhas acima)' : ''));
