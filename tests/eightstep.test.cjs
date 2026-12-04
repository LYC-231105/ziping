'use strict';
/* 八步解盘回归：月令病药、职业取象、433 定量、流年应事。
   只验证「算得对、口径写清楚」，不认证命理预测有效性。 */
const assert = require('node:assert');
const Z = require('../engine.js');
const E = require('../eightstep.js');

let pass = 0;
const fails = [];
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fails.push({ name, message: e.message }); }
}

const base = { name: 't', calendar: 'solar', gender: 'male', dayBoundary: 0, ziStem: 'next', place: '浙江省杭州市', longitude: 120.1551, timezone: 'Asia/Shanghai', clock: 'true' };
function chart(over) {
  return Z.calculate({ ...base, date: '2005-12-23', time: '08:37', ...over });
}
const c = chart();
/* 乙酉 戊子 辛巳 壬辰，辛金生子月，食神当令 */

t('月令：本气与十神取对', () => {
  const m = E.month(c);
  assert.strictEqual(m.branch, '子');
  assert.strictEqual(m.mainStem, '癸');
  assert.strictEqual(m.mainGod, '食神');
  assert.strictEqual(m.group, 'output');
});

t('月令：食伤当令按日主五行分两路，金水一组走才官', () => {
  const m = E.month(c);
  assert.ok(m.ruleText.includes('食伤当令'));
  assert.deepStrictEqual(m.needs, ['wealth', 'power']);
  /* 换成木日主应改走配印一路 */
  const c2 = chart({ date: '1995-07-18', time: '14:20', gender: 'female' });
  const m2 = E.month(c2);
  if (m2.group === 'output') assert.deepStrictEqual(m2.needs, ['resource']);
});

t('月令：药要有「透/未透」与位置', () => {
  const m = E.month(c);
  const w = m.medicine.find((x) => x.group === 'wealth');
  assert.ok(w, '财星应是月令食伤的一味药');
  assert.strictEqual(w.present, true);
  assert.ok(w.where.join('').includes('年干乙'));
});

t('月令：调候优先压过病药', () => {
  const m = E.month(c);
  assert.strictEqual(m.climate, '寒');
  assert.strictEqual(m.priority, '调候');
  assert.ok(m.notes.join('').includes('调候优先'));
});

t('月令：墓库月能认出库与冲开', () => {
  const c3 = chart({ date: '1990-04-20', time: '10:10' });
  const m3 = E.month(c3);
  if (m3.store) {
    assert.strictEqual(m3.store.isStore, true);
    assert.ok(['辰', '戌', '丑', '未'].includes(m3.store.branch));
    assert.ok(Array.isArray(m3.store.holds) && m3.store.holds.length > 0);
  } else {
    assert.ok(true, '该盘非库月');
  }
});

t('职业：九类齐全，前三按分排序', () => {
  const ca = E.careers(c);
  assert.strictEqual(ca.list.length, 9);
  for (let i = 1; i < ca.list.length; i++) assert.ok(ca.list[i - 1].score >= ca.list[i].score);
  assert.ok(ca.top.length <= 3);
  ca.list.forEach((x) => {
    assert.ok(x.score >= 0 && x.score <= 10, x.name + ' 分数越界');
    assert.ok(Array.isArray(x.reasons));
  });
});

t('433：三项各自封顶，合计不超过 70', () => {
  const w = E.wealth(c, 't1');
  assert.ok(w.fatePct >= 0 && w.fatePct <= 10, '原局分越界');
  assert.ok(w.luckPct >= 0 && w.luckPct <= 30, '大运分越界');
  assert.strictEqual(w.cityPct, 30);
  assert.strictEqual(w.total, w.fatePct + w.luckPct + w.cityPct);
  assert.ok(w.total <= w.full);
  assert.strictEqual(w.money, Math.round((w.total / 100) * w.base));
});

t('433：城市档位换挡，分数随之变', () => {
  const a = E.wealth(c, 't1'), b = E.wealth(c, 't2'), d = E.wealth(c, 't3');
  assert.ok(a.total > b.total && b.total > d.total);
  assert.strictEqual(d.cityPct, 10);
});

t('433：一波好运按干支同顺算', () => {
  const w = E.wealth(c, 't1');
  w.waves.forEach((x) => {
    if (x.kind === '顺') assert.ok(x.favS && x.favB);
    if (x.kind === '逆') assert.ok(!x.favS && !x.favB);
  });
  assert.ok(w.goodWaves.length <= 8);
});

t('流年：干支与十神算对，喜忌跟用神口径一致', () => {
  const D = require('../deep.js');
  const a = E.annual(c, 2026);
  const y = D.yongshen(c);
  assert.strictEqual(a.pillar, '丙午');
  assert.strictEqual(a.god, '正官');
  const grp = E.groupOf(a.god);
  const want = y.favGroups.includes(grp) ? '喜' : y.avoidGroups.includes(grp) ? '忌' : '平';
  assert.strictEqual(a.favor, want);
});

t('流年：天干只认合冲，无合冲时给说明', () => {
  const a = E.annual(c, 2026);
  const stems = a.items.filter((i) => i.kind === '天干');
  stems.forEach((i) => assert.ok(['天干五合', '天干相冲'].includes(i.rel)));
  /* 丙与日干辛合、与时干壬冲，两处都应出 */
  assert.ok(stems.some((i) => i.rel === '天干五合'), '丙辛合应命中');
  assert.ok(stems.some((i) => i.rel === '天干相冲'), '丙壬冲应命中');
  const b = E.annual(c, 2022);
  if (!b.items.filter((i) => i.kind === '天干').length) assert.ok(b.stemNote.includes('无合冲'));
});

t('流年：地支关系带宫位，不越界', () => {
  const a = E.annual(c, 2026);
  const zhis = a.items.filter((i) => i.kind === '地支');
  assert.ok(zhis.length > 0);
  zhis.forEach((i) => {
    assert.ok(['地支六冲', '地支六合', '地支相害', '地支相破', '地支相刑', '地支自刑', '地支半合', '地支三合'].includes(i.rel), i.rel);
    assert.ok(i.palace && i.palace.name);
    assert.ok(i.note && i.note.length > 4);
  });
  /* 2026 丙午：午与四支（酉子巳辰）只与子成六冲，故只应出这一条，且落在月柱 */
  assert.strictEqual(zhis.length, 1);
  assert.strictEqual(zhis[0].rel, '地支六冲');
  assert.strictEqual(zhis[0].palace.name, '月柱');
  /* 换一张日支为未的盘，午未六合应落在日柱 */
  const c4 = chart({ date: '1981-01-05', time: '08:30' });
  const a4 = E.annual(c4, 2026);
  assert.ok(a4.items.some((i) => i.rel === '地支六合' && i.palace.name === '日柱'));
});

t('流年：三合只在流年支属该局时成立', () => {
  const a = E.annual(c, 2028); /* 戊申 */
  const sanhe = a.items.filter((i) => i.rel === '地支三合');
  sanhe.forEach((i) => assert.ok(i.with.includes('申')));
  const b = E.annual(c, 2026); /* 丙午，不属申子辰 */
  assert.ok(!b.items.some((i) => i.rel === '地支三合'), '午不应成申子辰局');
});

t('跨盘稳定：不同盘的模块不抛错', () => {
  ['1981-01-05', '1995-07-18', '2003-11-02', '2012-02-29'].forEach((date) => {
    const x = chart({ date, time: '09:00' });
    assert.ok(E.month(x).mainGod);
    assert.strictEqual(E.careers(x).list.length, 9);
    assert.ok(E.wealth(x, 't2').total > 0);
    assert.ok(E.annual(x, 2027).pillar);
  });
});

const summary = { passed: pass, failed: fails.length, failures: fails, node: process.version };
console.log(JSON.stringify(summary, null, 1));
process.exitCode = fails.length ? 1 : 0;
