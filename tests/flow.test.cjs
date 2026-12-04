'use strict';
/* 批八字流程回归：十六步能否都算出来、口径与边界是否守得住。 */
const assert = require('node:assert');
const Z = require('../engine.js');
const F = require('../flow.js');

let pass = 0;
const fails = [];
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fails.push({ name, message: e.message }); }
}

const base = { name: 't', calendar: 'solar', gender: 'male', dayBoundary: 0, ziStem: 'next', place: '浙江省杭州市', longitude: 120.1551, timezone: 'Asia/Shanghai', clock: 'true' };
const chart = (over) => Z.calculate({ ...base, date: '2005-12-23', time: '08:37', ...over });
const c = chart();

t('十六步齐全且顺序固定', () => {
  const steps = F.build(c);
  assert.strictEqual(steps.length, 16);
  steps.forEach((s, i) => assert.strictEqual(s.n, i + 1));
  const keys = steps.map((s) => s.key);
  assert.deepStrictEqual(keys.slice(0, 5), ['gates', 'strength', 'favor', 'geju', 'level']);
  assert.deepStrictEqual(keys.slice(-4), ['career', 'marriage', 'risk', 'gaps']);
});

t('每步都有结论与性质标签，且没有一步抛错', () => {
  F.build(c).forEach((s) => {
    assert.ok(s.verdict && s.verdict.length > 4, s.title + ' 缺结论');
    assert.ok(['可算', '结构', '仅结构', '不做'].includes(s.tag), s.title + ' 标签异常：' + s.tag);
    assert.ok(!s.verdict.includes('算不出来'), s.title + ' 计算失败');
    assert.ok(Array.isArray(s.facts));
  });
});

t('第二步强弱与引擎口径一致', () => {
  const s = F.build(c)[1];
  assert.ok(s.verdict.includes('36') || s.verdict.includes('分'));
  const sc = require('../extra.js').strengthScore(c);
  assert.ok(s.verdict.includes(String(sc.total)));
});

t('第四步用八正格，比劫当令要说清不入格', () => {
  const s = F.build(c)[3];
  assert.ok(/格/.test(s.verdict));
  assert.ok(s.caveat.includes('劫财比肩不入格'));
});

t('第五步给出六项平衡与指数，且不宣称命格高低', () => {
  const s = F.build(c)[4];
  assert.strictEqual(s.bars.length, 6);
  s.bars.forEach((b) => assert.ok(b.v >= 0 && b.v <= 100, b.k + ' 越界'));
  assert.ok(/结构平衡指数/.test(s.verdict));
  assert.ok(s.caveat.includes('不是命格高低'));
});

t('第六步空亡按日柱起，落宫要能对上', () => {
  const s = F.build(c)[5];
  const voidBranches = String(c.details[2].void).split('');
  voidBranches.forEach((b) => assert.ok(s.verdict.includes(b), '空亡支 ' + b + ' 未出现在结论里'));
  assert.ok(/旬/.test(s.verdict));
});

t('第十步风水摆件明确不做，且给理由', () => {
  const s = F.build(c)[9];
  assert.strictEqual(s.tag, '不做');
  assert.ok(s.verdict.includes('不做'));
  assert.ok(s.caveat.includes('不提供摆件'));
});

t('第十一步不列病名，只给结构并提示就医', () => {
  const s = F.build(c)[10];
  assert.ok(s.verdict.includes('不列病名'));
  const txt = s.facts.map((f) => f.v + (f.detail || '')).join(' ');
  assert.ok(/医院/.test(txt));
});

t('第十五步不接「灾祸」二字，只列结构偏紧的年份', () => {
  const s = F.build(c)[14];
  assert.ok(s.caveat.includes('不接'));
  if (s.facts.length && s.facts[0].k !== '未来几年') {
    s.facts.forEach((f) => assert.ok(/^\d{4}\s/.test(f.k), '应给出年份：' + f.k));
  }
});

t('第十六步缺的十神与能量表一致', () => {
  const X = require('../extra.js');
  const en = X.tenGodEnergy(c).list;
  const have = new Set(en.filter((x) => x.val > 0).map((x) => x.god));
  const all = ['正印', '偏印', '正官', '七杀', '正财', '偏财', '食神', '伤官', '比肩', '劫财'];
  const missing = all.filter((g) => !have.has(g));
  const s = F.build(c)[15];
  if (missing.length) missing.forEach((g) => assert.ok(s.verdict.includes(g)));
  else assert.ok(s.verdict.includes('俱全'));
});

t('女命夫妻星走官杀，男命走财', () => {
  const m = F.build(chart({ gender: 'male' }))[13];
  const f = F.build(chart({ gender: 'female' }))[13];
  assert.ok(m.facts.some((x) => x.k.includes('妻星')));
  assert.ok(f.facts.some((x) => x.k.includes('夫星')));
});

t('跨盘稳定：四张盘十六步都不抛错', () => {
  ['1981-01-05', '1995-07-18', '2003-11-02', '2012-02-29'].forEach((date) => {
    const steps = F.build(chart({ date, time: '09:00' }));
    assert.strictEqual(steps.length, 16);
    steps.forEach((s) => assert.ok(!s.verdict.includes('算不出来'), date + ' 第' + s.n + '步失败：' + s.verdict));
  });
});

const summary = { passed: pass, failed: fails.length, failures: fails, node: process.version };
console.log(JSON.stringify(summary, null, 1));
process.exitCode = fails.length ? 1 : 0;
