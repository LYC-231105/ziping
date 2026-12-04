/* 批八字流程：把民间流传的十六步落成一条可走的流程。
   每步只做三件事：给出这一盘的事实、给一句可反驳的判断、说清这一步不能回答什么。
   第 10 步（风水摆件）与第 11 步（病症）按本站边界处理：
   摆件不给，病症只给结构提示与就医提醒。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./extra.js'), require('./deep.js'), require('./eightstep.js'));
  else root.ZipingFlow = factory(root.Ziping, root.ZipingExtra, root.ZipingDeep, root.ZipingEight);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Z, X, D, E) {
  'use strict';

  const POS = ['年', '月', '日', '时'];
  const GOD_EL = { 正印: '印', 偏印: '印', 正官: '官', 七杀: '杀', 正财: '财', 偏财: '财', 食神: '食', 伤官: '伤', 比肩: '比', 劫财: '劫' };
  const STORE_KIND = { 辰: '水库', 戌: '火库', 丑: '金库', 未: '木库' };
  const ZANG = { 木: '肝胆', 火: '心血', 土: '脾胃', 金: '肺与皮肤', 水: '肾与泌尿' };

  const pos = (i) => POS[i] || '';
  const pct = (v) => Math.max(0, Math.min(100, Math.round(v)));

  /* ---------- 公共取数 ---------- */
  function base(c) {
    const ys = D.yongshen(c);
    const sc = X.strengthScore(c);
    const en = X.tenGodEnergy(c).list;
    const ge = X.geju(c);
    const tm = X.threeMethods(c);
    return { ys, sc, en, ge, tm };
  }
  function energyOf(en, gods) {
    const set = new Set(gods);
    return en.filter((x) => set.has(x.god)).reduce((a, x) => a + x.val, 0);
  }
  const sum = (en) => en.reduce((a, x) => a + x.val, 0) || 1;
  function godAt(c, i) {
    const d = c.details[i];
    const main = (d.hidden && d.hidden[0]) || null;
    return { stemGod: d.god, branchGod: main ? main.god : '', stem: d.stem, branch: d.branch, hidden: d.hidden || [] };
  }

  /* ================= 第 1 步 · 过三关 ================= */
  function stepGates(c) {
    const g = D.gates(c);
    const past = g.past || [];
    const tally = { 顺: 0, 平: 0, 逆: 0 };
    past.forEach((p) => { if (tally[p.luck.verdict] !== undefined) tally[p.luck.verdict] += 1; });
    const probes = past.slice(-2).map((p) => {
      const first = p.years && p.years[0] && p.years[0].y ? p.years[0].y.year : '';
      const last = p.years && p.years[p.years.length - 1] && p.years[p.years.length - 1].y ? p.years[p.years.length - 1].y.year : '';
      return {
        title: `${p.number ? '第' + p.number + '运' : '本运'} ${p.pillar}${first ? ' · ' + first + '—' + last : ''}`,
        verdict: p.luck.verdict,
        lines: (p.luck.lines || []).slice(0, 2),
      };
    });
    return {
      n: 1, key: 'gates', title: '排盘后过三关', tag: '可算', kind: 'calc',
      verdict: past.length
        ? `已走过的 ${past.length} 步运里，顺 ${tally.顺} 步、平 ${tally.平} 步、逆 ${tally.逆} 步；先拿这些年份去对一遍真事。`
        : '还没有走完的大运：这张盘太年轻，三关要用流年和家庭情况先顶一半。',
      facts: [
        { k: '过三关做什么', v: '用已经发生的年份，验证「喜忌」这套口径在你身上灵不灵；对得上再谈以后。' },
        { k: '验证方法', v: '挑 2—3 个刻骨铭心的年份，看那一年的十神与冲合是否正好落在你说的事上。' },
      ],
      probes,
      caveat: '三关不是走过场：如果过去 3 个关键年份都对不上，后面的推断就应当降级，而不是硬套。',
      links: [{ label: '看详批里的过三关', href: '#analysis' }],
    };
  }

  /* ================= 第 2 步 · 日元强弱 ================= */
  function stepStrength(c) {
    const { ys, sc } = base(c);
    return {
      n: 2, key: 'strength', title: '分清日元强弱', tag: '可算', kind: 'calc',
      verdict: `${c.dayMaster}${Z.element(c.dayMaster)}生于${c.pillars[1][1]}月，得 ${sc.total} 分，判「${ys.level}」。`,
      facts: sc.items.map((it) => ({ k: it.label, v: `${it.score} / ${it.max}`, detail: it.detail })),
      caveat: `权重是本页自定的（40／35／25），不是传统定论。分数只用来把月令、通根、明干三件事放在同一把尺上比，不作唯一标准。（${ys.total} 分，超过 52 判强、低于 44 判弱）`,
      links: [{ label: '详批 · 身强身弱', href: '#analysis' }],
    };
  }

  /* ================= 第 3 步 · 喜用与忌神 ================= */
  function stepFavor(c) {
    const { ys, tm } = base(c);
    return {
      n: 3, key: 'favor', title: '取喜用与忌凶之神', tag: '可算', kind: 'calc',
      verdict: ys.climateEl ? `调候先取${ys.climateEl}，扶抑取${ys.favorGods}；忌${ys.avoidGods || '—'}。` : `扶抑取${ys.favorGods}，忌${ys.avoidGods || '—'}。`,
      facts: [
        { k: '喜用十神', v: ys.favorGods || '—', detail: ys.favor },
        { k: '忌神', v: ys.avoidGods || '—', detail: ys.avoid },
        { k: '喜用五行', v: (ys.favEls || []).join('、') || '—' },
        { k: '调候', v: tm.climate + '局', detail: tm.tiaohou },
      ],
      caveat: ys.conflict || '扶抑、调候、格局三种语境可能指向不同五行，本页给的是扶抑＋调候下的方向，不是唯一答案。',
      links: [{ label: '八步 · 月令病药', href: '#eight' }],
    };
  }

  /* ================= 第 4 步 · 格局与性格 ================= */
  /* 八正格的成格喜忌与头号破格：取通行说法（《渊海子平》《三命通会》《子平真诠》一路），
     只列这一格最要紧的一条喜与一条破，不做全备。 */
  const GE_KEYS = {
    正官格: { xi: '喜财生官、印护官', po: '最怕伤官见官、官杀混杂', checks: [['伤官见官', ['伤官', '正官']], ['官杀混杂', ['正官', '七杀']]] },
    七杀格: { xi: '喜印化杀、食伤制杀', po: '最怕杀旺无制、财再生杀', checks: [['杀无制（无印无食伤）', null], ['财生杀', ['正财', '七杀']]] },
    正财格: { xi: '喜食伤生财、官杀护财', po: '最怕比劫夺财、财多身弱', checks: [['比劫夺财', ['比肩', '正财']], ['财多身弱', null]] },
    偏财格: { xi: '喜食伤生财、官杀护财', po: '最怕比劫夺财、财生杀攻身', checks: [['比劫夺财', ['劫财', '偏财']], ['财生杀', ['偏财', '七杀']]] },
    正印格: { xi: '喜官杀生印；身弱更喜印', po: '最怕财星破印、印多埋食伤', checks: [['财星破印', ['正财', '正印']], ['印重', null]] },
    偏印格: { xi: '喜官杀生印；身弱更喜印', po: '最怕财来破印、枭神夺食', checks: [['枭神夺食', ['偏印', '食神']], ['财星破印', ['偏财', '偏印']]] },
    食神格: { xi: '喜财泄食神秀气；身强为宜', po: '最怕枭神夺食、官杀混杂攻身', checks: [['枭神夺食', ['偏印', '食神']], ['官杀混杂', ['正官', '七杀']]] },
    伤官格: { xi: '喜伤官生财、伤官配印、伤官合杀', po: '最怕伤官见官、印重克伤', checks: [['伤官见官', ['伤官', '正官']], ['印重克伤', null]] },
  };

  function stepGeju(c) {
    const { ge, en } = base(c);
    const first = ge.primary;
    const top = [...en].sort((a, b) => b.val - a.val).slice(0, 2);
    const isBiJie = first && (first.god === '比肩' || first.god === '劫财');
    const name = first ? first.name : '未取到格';
    const key = GE_KEYS[name] || null;
    /* 破格因素：只看天干同透（阴阳两干都算），藏干不算「见」 */
    const stems = c.details.map((d) => d.god).filter((_, i) => i !== 2);
    const hasAll = (gods) => gods.every((g) => stems.includes(g));
    const hits = [];
    if (key) {
      key.checks.forEach(([label, pair]) => {
        if (!pair) return;
        if (hasAll(pair)) hits.push(label);
      });
      if (name === '七杀格' && !stems.includes('正印') && !stems.includes('偏印') && !stems.includes('食神') && !stems.includes('伤官')) hits.push('杀无制（无印无食伤）');
      if ((name === '正印格' || name === '偏印格') && stems.filter((g) => g === '正印' || g === '偏印').length >= 2) hits.push('印重');
      if (name === '伤官格' && stems.filter((g) => g === '正印' || g === '偏印').length >= 2) hits.push('印重克伤');
    }
    return {
      n: 4, key: 'geju', title: '断格局，分析性格和一生的追求', tag: '结构', kind: 'structure',
      verdict: `${name}${isBiJie ? '（比劫当令不入八正格，按建禄／月劫另论）' : ''}。性格的主线由${top.map((x) => x.god).join('、')}这两个十神拉着。`,
      facts: [
        { k: '取格依据', v: ge.basis },
        { k: '成格与破格', v: ge.status, detail: ge.note },
        { k: '性格主线', v: top.map((x) => `${x.god} ${x.val}`).join('　'), detail: '同一张盘的两股力，谁大谁说话；两者相左时，人往往也拧。' },
        { k: '一生的追求', v: `按格看：${first ? first.god : '—'}这条路先要什么`, detail: first ? `「${first.god}」当令的人，最在意的是这一类事能不能立得住；这条只是格里的话，具体到人还要看大运给不给。` : '' },
        ...(key ? [{ k: '成格喜忌', v: `${key.xi}；${key.po}`, detail: '这一格的喜忌来自通行说法，只列最要紧的一条，不作全备。' }] : []),
        ...(key ? [{ k: '本盘破格检出', v: hits.length ? hits.join('、') + '（天干同透）' : '未见主要破格因素', detail: hits.length ? '破格不等于格坏：有救应（如印制伤、财通关）还能救回来，要逐条看。' : '只看天干同透，藏干里有的不算「见」；所以「未见」是这一层未见，不是全无。' }] : []),
      ],
      caveat: '八正格（正印、正官、食神、伤官、七杀、枭印、正财、偏财）只认月令所出；劫财比肩不入格。成格破格要逐条核全局，程序不自动认证。',
      links: [{ label: '详批 · 格局材料', href: '#analysis' }],
    };
  }

  /* ================= 第 5 步 · 层次与平衡 ================= */
  function stepLevel(c) {
    const { ys, sc, en, tm } = base(c);
    const counts = c.counts || {};
    const vals = Object.values(counts);
    const spread = Math.max(...vals) - Math.min(...vals);
    const wuxing = pct(100 - (spread / 8) * 100);
    const strong = pct(100 - Math.abs(sc.total - 50) * 2);
    const yin = c.pillars.join('').split('').filter((ch) => Z.polar(ch) === '阴').length;
    const yang = 8 - yin;
    const yinyang = pct(100 - (Math.abs(yin - yang) / 8) * 100);
    const fire = (counts['火'] || 0), water = (counts['水'] || 0);
    const wet = pct(100 - (Math.abs(fire - water) / 8) * 100);
    const w = E.wealth(c, 't1');
    const luckRatio = pct((w.goodWaves.length / 8) * 100);
    const favGods = (ys.favGroups || []).flatMap((g) => ({ peer: ['比肩', '劫财'], output: ['食神', '伤官'], wealth: ['正财', '偏财'], power: ['正官', '七杀'], resource: ['正印', '偏印'] }[g] || []));
    const favShare = pct((energyOf(en, favGods) / sum(en)) * 100);
    const idx = Math.round(yinyang * 0.22 + wuxing * 0.24 + strong * 0.2 + wet * 0.16 + luckRatio * 0.18);
    const band = idx >= 78 ? '偏厚' : idx >= 64 ? '中上' : idx >= 48 ? '中' : idx >= 34 ? '中下' : '偏薄';
    const bars = [
      { k: '阴阳平衡', v: yinyang, detail: `阳 ${yang} / 阴 ${yin}` },
      { k: '五行平衡', v: wuxing, detail: Object.entries(counts).map(([k, v]) => k + v).join(' ') },
      { k: '强弱平衡', v: strong, detail: `${sc.total} 分，离中线（50）${Math.abs(sc.total - 50)} 分` },
      { k: '燥湿平衡', v: wet, detail: `${tm.climate}局，火 ${fire} / 水 ${water}` },
      { k: '运程好运比例', v: luckRatio, detail: `八步运里干支同顺 ${w.goodWaves.length} 步` },
      { k: '喜用十神占比', v: favShare, detail: '喜用一组在十神能量里的份额' },
    ];
    return {
      n: 5, key: 'level', title: '分层次，断命格高低', tag: '结构', kind: 'structure',
      verdict: `结构平衡指数 ${idx} / 100，落在「${band}」档。`,
      facts: bars.map((b) => ({ k: b.k, v: `${b.v} / 100`, detail: b.detail })),
      bars,
      caveat: '这一档算的是「结构平衡度」，不是命格高低，更不是一生的成就。平衡的盘不一定成事，偏枯的盘常常因为偏得狠而成事——传统所谓高低，多半是后人拿结果倒推出来的，本页不接这个结论。',
      links: [{ label: '八步 · 433 定量', href: '#eight' }],
    };
  }

  /* ================= 第 6 步 · 日柱空亡 ================= */
  function stepVoid(c) {
    const v = (c.details[2] && c.details[2].void) || '';
    const list = String(v).split('');
    const hits = [];
    c.details.forEach((d, i) => {
      if (list.includes(d.branch)) {
        const main = (d.hidden && d.hidden[0]) || null;
        hits.push({ pos: pos(i) + '支', branch: d.branch, god: main ? main.god : '', pillar: d.text });
      }
    });
    /* 旬名：找到日柱在六十甲子里的位置，取它所在旬的旬首（甲X） */
    let xun = '';
    for (let i = 0; i < 60; i++) {
      if (Z.GAN[i % 10] + Z.ZHI[i % 12] === c.pillars[2]) { xun = Z.GAN[(i - (i % 10)) % 10] + Z.ZHI[(i - (i % 10)) % 12]; break; }
    }
    return {
      n: 6, key: 'void', title: '看日柱空亡是什么十神', tag: '可算', kind: 'calc',
      verdict: list.length
        ? `日柱${c.pillars[2]}属${xun ? xun + '旬' : '本旬'}，空亡在「${list.join('、')}」，${hits.length ? '这盘有 ' + hits.length + ' 柱落在空亡上' : '四柱未落空亡'}。`
        : '本盘未取到日柱空亡。',
      facts: hits.length
        ? hits.map((h) => ({ k: `${h.pos}${h.branch}（${h.pillar}）`, v: `空亡 · ${h.god}`, detail: '这一宫的事「看得见、抓不实」：不是没有，是使不上劲，要等冲空或填实。' }))
        : [{ k: '四柱', v: '未落空亡', detail: '空亡只按日柱起；年柱空亡另有一套说法，本页不混用。' }],
      caveat: '空亡是「旬空」的位置关系，不是「这一柱没用」。传统用法要分真空与假空（有冲、有合、有填实即不空），本页只标位置，不下断语。',
      links: [{ label: '详批 · 结构与空亡', href: '#analysis' }],
    };
  }

  /* ================= 第 7 步 · 墓库属性 ================= */
  function stepStore(c) {
    const rows = [];
    c.details.forEach((d, i) => {
      const kind = STORE_KIND[d.branch];
      if (!kind) return;
      const clash = { 辰: '戌', 戌: '辰', 丑: '未', 未: '丑' }[d.branch];
      const opened = c.pillars.some((p, j) => j !== i && p[1] === clash);
      rows.push({
        k: `${pos(i)}支${d.branch}（${kind}）`,
        v: opened ? '库门开' : '库门闭',
        detail: `藏 ${(d.hidden || []).map((h) => h.stem + '（' + h.god + '）').join('、')}；${opened ? '有' + clash + '来冲，里面的东西能动，也容易冲散。' : '无冲，要等运年冲开或透干自己走出来。'}`,
      });
    });
    return {
      n: 7, key: 'store', title: '看墓库属性', tag: '可算', kind: 'calc',
      verdict: rows.length ? `四支里有 ${rows.length} 个库：${rows.map((r) => r.k.split('（')[1].replace('）', '')).join('、')}。` : '四支无辰戌丑未，本盘不涉及墓库。',
      facts: rows.length ? rows : [{ k: '四支', v: '无库', detail: '没有库，就不谈开库、入墓这一路。' }],
      caveat: '见库不等于财库，也不等于「有东西存着」。库要先看透不透、冲不冲、是不是日主所需，才谈得上用。若是辰戌丑未月出生（杂气月），取格另有先后：先看库中藏干谁透干，透什么立什么格；都不透再看会不会成局；仍不成，取本气。',
      links: [{ label: '八步 · 墓库月取用', href: '#eight' }],
    };
  }

  /* ================= 第 8 步 · 六亲 ================= */
  function stepKin(c) {
    const male = c.input.gender === 'male';
    const where = (group) => {
      const out = [];
      c.details.forEach((d, i) => {
        const g = GOD_EL[d.god];
        const inGroup = { 印: ['正印', '偏印'], 官: ['正官'], 杀: ['七杀'], 财: ['正财', '偏财'], 比: ['比肩', '劫财'], 食: ['食神'], 伤: ['伤官'] }[g] || [];
        if (inGroup.includes(d.god)) out.push(pos(i) + '干' + d.stem);
      });
      return out;
    };
    const rows = [
      { k: '母 · 印星', v: where('印').join('、') || '不透', detail: '印为生我者，主母亲、学历、庇护。薄弱不必然母亲缘薄，也可能只是早自立。' },
      { k: '父 · 财星', v: where('财').join('、') || '不透', detail: '以财为父是男命通用的取法；女命父星另有一说，本页不混用。' },
      male
        ? { k: '妻 · 财星', v: where('财').join('、') || '不透', detail: '男命以财为妻星，日支为夫妻宫；两处要合看。' }
        : { k: '夫 · 官杀', v: [...where('官'), ...where('杀')].join('、') || '不透', detail: '女命以官杀为夫星，日支为夫妻宫；官杀混杂另论。' },
      { k: '兄弟 · 比劫', v: where('比').join('、') || '不透', detail: '比劫为同辈；太旺则争，太弱则少助。' },
      male
        ? { k: '子女 · 官杀', v: [...where('官'), ...where('杀')].join('、') || '不透', detail: '男命以官杀为子女星；子女缘看星也看时柱。' }
        : { k: '子女 · 食伤', v: [...where('食'), ...where('伤')].join('、') || '不透', detail: '女命以食伤为子女星；时柱是子女宫。' },
    ];
    return {
      n: 8, key: 'kin', title: '看六亲关系', tag: '结构', kind: 'structure',
      verdict: `六亲按十神取：${rows.map((r) => r.k.split(' · ')[0]).join('、')}。这一盘 ${rows.filter((r) => r.v !== '不透').length} 处有着落。`,
      facts: rows,
      caveat: '六亲取星是固定对应，不是对人的评价。星不透不等于缘薄；同一个星在不同宫，所指的人也不同。历史六亲约定不能用来断定配偶品德、婚次或子女性别。',
      links: [{ label: '详批 · 六亲与人生议题', href: '#analysis' }],
    };
  }

  /* ================= 第 9 步 · 年龄段运程 ================= */
  function stepAges(c) {
    const ys = D.yongshen(c);
    const rows = (c.luck.rows || []).map((r, i) => {
      const y = D.luckOne(c, r, ys);
      const verdict = (y && y.verdict) || '';
      const stage = (y && y.stage && y.stage.name) || '';
      return { k: `第${i + 1}运 ${r.pillar}`, v: `${r.age} 岁起 · ${r.year} 年`, detail: `${verdict ? '判「' + verdict + '」' : ''}${stage ? ' · ' + stage : ''}` };
    });
    return {
      n: 9, key: 'ages', title: '看各个年龄段的运程', tag: '可算', kind: 'calc',
      verdict: `八步运从 ${c.luck.rows[0].age} 岁排到 ${c.luck.rows[7] ? c.luck.rows[7].age + 9 : c.luck.rows[6].age + 9} 岁上下，每步十年。`,
      facts: rows,
      caveat: '年龄段只分「这十年走什么气」，不指具体事件。同一个十年里，各人做的事不同，命理只描述气压，不描述剧本。',
      links: [{ label: '详批 · 八步大运', href: '#analysis' }],
    };
  }

  /* ================= 第 10 步 · 风水摆件（不做） ================= */
  function stepFengshui(c) {
    return {
      n: 10, key: 'fengshui', title: '看八字风水，家中摆放的物品', tag: '不做', kind: 'refuse',
      verdict: '这一步本页不做，也不建议照做。',
      facts: [
        { k: '为什么不给', v: '喜用是结构判断，不是「缺什么补什么」。由喜用推出颜色、摆件、方位，是把命理当商品卖的第一步。' },
        { k: '常见的错误推法', v: '「缺水摆鱼缸」「缺火挂红画」——这类说法既不符合子平的原意，也没有可验证的对应关系。' },
        { k: '可以做什么', v: '真要在环境上用力，用常识：采光、通风、整洁、噪音、动线。这些和五行无关，但确实影响状态。' },
      ],
      caveat: '本站不提供摆件、饰品、方位、颜色改运的结论，也不做付费改运。',
      links: [],
    };
  }

  /* ================= 第 11 步 · 病症（只给结构） ================= */
  function stepHealth(c) {
    const counts = c.counts || {};
    const weak = Object.entries(counts).sort((a, b) => a[1] - b[1])[0];
    const strong = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const { ys } = base(c);
    return {
      n: 11, key: 'health', title: '看病症', tag: '仅结构', kind: 'structure',
      verdict: `本页不列病名。只看结构：五行里 ${weak[0]} 最少（${weak[1]} 处）、${strong[0]} 最多（${strong[1]} 处）。`,
      facts: [
        { k: '传统类比', v: `${weak[0]}少 → 传统上对应${ZANG[weak[0]] || '—'}；${strong[0]}多 → 传统上对应${ZANG[strong[0]] || '—'}这一路`, detail: '这是五行与脏腑的固定对应，属于传统类比，不是医学判断。' },
        { k: '要留意的时间窗', v: (ys.avoidEls || []).join('、') + ' 当值的年份', detail: '忌神当值的年份，结构上会紧一些；紧不等于病。' },
        { k: '真正该做的', v: '有症状就去医院。命理不能替代检查，也不能替代治疗。' },
      ],
      caveat: '本站不输出病名、不判断病灶、不建议停药或用替代疗法。',
      links: [],
    };
  }

  /* ================= 第 12 步 · 财富 ================= */
  function stepWealth(c) {
    const w = E.wealth(c, 't1');
    return {
      n: 12, key: 'wealth', title: '看财富', tag: '结构', kind: 'structure',
      verdict: `原局层次 ${w.fatePct}/10、大运应期 ${w.luckPct}/30、城市上限 30/30，合计 ${w.total}%（该法满分 70%）。`,
      facts: [
        { k: '原局四项', v: w.rows.map((r) => `${r.k} ${r.v.toFixed(1)}`).join('　'), detail: w.rows.map((r) => r.k + '：' + r.txt).join('；') },
        { k: '顺运波数', v: `${w.goodWaves.length} 波（干支同顺才算）` },
        { k: '换算', v: `按 1000 万基点 ≈ ${w.money} 万`, detail: '1000 万这个基点没有经得起核的依据，只能算民间口径：坊间另有「一个财库一千万」的说法，量级相近。换基点数结果等比例变，所以这个数字只能当相对刻度看。' },
      ],
      caveat: '财是结构不是数字。同分不同命，时代、地域与选择的影响远大于命理；本站不给金额结论。',
      links: [{ label: '八步 · 433 定量（可切城市档）', href: '#eight' }],
    };
  }

  /* ================= 第 13 步 · 官运 ================= */
  function stepCareer(c) {
    const guan = c.details.filter((d) => d.god === '正官').length;
    const sha = c.details.filter((d) => d.god === '七杀').length;
    const yin = c.details.filter((d) => d.god === '正印' || d.god === '偏印').length;
    const shi = c.details.filter((d) => d.god === '食神' || d.god === '伤官').length;
    const posOf = (gods) => c.details.map((d, i) => (gods.includes(d.god) ? pos(i) + '干' + d.stem : '')).filter(Boolean);
    const hasYin = yin > 0, hasShi = shi > 0;
    const hiddenGuan = c.details.reduce((a, d) => a + (d.hidden || []).filter((h) => h.god === '正官' || h.god === '七杀').length, 0);
    return {
      n: 13, key: 'career', title: '看官运', tag: '结构', kind: 'structure',
      verdict: guan + sha === 0
        ? (hiddenGuan ? `官杀不透，只在藏干里有 ${hiddenGuan} 处：位置这条路要靠运把它透出来，原局不显。` : '官杀全无：这盘不走「位置」这条路，规矩与职级不是它的主战场。')
        : `官杀共 ${guan + sha} 处（正官 ${guan}、七杀 ${sha}），${hasYin ? '有印制' : '无印化'}、${hasShi ? '有食伤制' : '无食伤制'}。`,
      facts: [
        { k: '官星位置', v: posOf(['正官']).join('、') || '不透' },
        { k: '杀星位置', v: posOf(['七杀']).join('、') || '不透' },
        { k: '能不能坐稳', v: hasYin ? '有印：权能转成制度，位置坐得住' : '无印：有位置也容易被推着走', detail: hasShi ? '另有食伤：能靠本事说话，但伤官见官要防与规矩顶牛。' : '' },
      ],
      caveat: '官运看的是「与规则、组织、职位的关系」，不等于一定进体制，也不预测升迁时间。',
      links: [{ label: '八步 · 职业取象', href: '#eight' }],
    };
  }

  /* ================= 第 14 步 · 夫妻 ================= */
  function stepMarriage(c) {
    const male = c.input.gender === 'male';
    const day = c.details[2];
    const spouseGods = male ? ['正财', '偏财'] : ['正官', '七杀'];
    const starPos = c.details.map((d, i) => (spouseGods.includes(d.god) ? pos(i) + '干' + d.stem : '')).filter(Boolean);
    const chong = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' }[day.branch];
    const chongAt = c.details.map((d, i) => (i !== 2 && d.branch === chong ? pos(i) + '支' + d.branch : '')).filter(Boolean);
    return {
      n: 14, key: 'marriage', title: '看夫妻关系', tag: '结构', kind: 'structure',
      verdict: `夫妻宫为日支「${day.branch}」${chongAt.length ? '，被' + chongAt.join('、') + '冲' : '，原局无冲'}；${male ? '妻星' : '夫星'}${starPos.length ? '透在' + starPos.join('、') : '不透'}。`,
      facts: [
        { k: '夫妻宫（日支）', v: `${day.branch}（${(day.hidden || []).map((h) => h.god).join('、')}）` },
        { k: male ? '妻星（财）' : '夫星（官杀）', v: starPos.join('、') || '不透', detail: '星与宫要合看：星透而宫静，是有人但少波折；宫动而星弱，多半是关系里外力大于内因。' },
        { k: '宫位关系', v: chongAt.length ? `与${chongAt.join('、')}相冲` : '无冲无合', detail: '冲不必然散，合不必然成；只说明这一层容易被牵动。' },
      ],
      caveat: '夫妻关系只谈结构，不谈聚散早晚、配偶长相品行、婚次，更不预测离婚。',
      links: [{ label: '详批 · 六亲与婚恋议题', href: '#analysis' }],
    };
  }

  /* ================= 第 15 步 · 大运流年（不预断灾祸） ================= */
  function stepRisks(c) {
    const g = D.gates(c);
    const future = (g.future || []).filter((y) => y.tone !== '顺').slice(0, 5);
    let rows = future.map((y) => ({
      k: `${y.year} ${y.pillar}`,
      v: `判${y.tone} · 流年干为${y.god}`,
      detail: (y.lines || []).slice(1, 3).join(' '),
    }));
    /* 运上没有偏紧的年份时，退一步按关系扫未来八年：冲、刑、害落在哪一宫 */
    if (!rows.length) {
      const start = new Date().getFullYear();
      for (let y = start; y < start + 8 && rows.length < 4; y++) {
        const a = E.annual(c, y);
        const hard = (a.items || []).filter((it) => it.rel === '地支六冲' || it.rel === '地支相刑' || it.rel === '天干相冲' || it.rel === '地支相破');
        if (!hard.length) continue;
        rows.push({
          k: `${y} ${a.pillar}`,
          v: `结构偏紧 ${hard.length} 处`,
          detail: hard.slice(0, 2).map((h) => h.rel.replace('地支', '') + '·' + h.palace.name).join('；'),
        });
      }
    }
    const luck = c.luck.rows[g.now && g.now.number ? g.now.number - 1 : 0] || c.luck.rows[0];
    return {
      n: 15, key: 'risk', title: '看大运流年灾祸', tag: '仅结构', kind: 'structure',
      verdict: rows.length ? `未来几年里结构偏紧的有 ${rows.length} 年：${rows.map((r) => r.k.split(' ')[0]).join('、')}。` : '未来八年没有明显的冲刑结构。',
      facts: rows.length ? rows : [{ k: '未来几年', v: '未见明显偏紧', detail: '这不等于平安无事，只说明这几年的关系结构没有大的牵动。' }],
      caveat: '「灾祸」二字本页不接：命理能说的只是哪一年结构更紧（冲、刑、忌神当值），说不了会不会出事、出什么事。真正要防的是同一类事反复出现，不是某个年份。',
      links: [{ label: '详批 · 逐运逐年', href: '#analysis' }],
    };
  }

  /* ================= 第 16 步 · 十神缺憾 ================= */
  function stepGaps(c) {
    const en = X.tenGodEnergy(c).list;
    const all = ['正印', '偏印', '正官', '七杀', '正财', '偏财', '食神', '伤官', '比肩', '劫财'];
    const have = new Set(en.filter((x) => x.val > 0).map((x) => x.god));
    const missing = all.filter((g) => !have.has(g));
    const low = [...en].sort((a, b) => a.val - b.val).slice(0, 2);
    const MEAN = {
      正印: '庇护、学历、被扶', 偏印: '偏门学问、直觉、独处', 正官: '规矩、职位、上级', 七杀: '压力、竞争、硬仗',
      正财: '稳定收入、实务', 偏财: '机会财、外向、父亲', 食神: '表达、口福、从容', 伤官: '才华、不服管、创造',
      比肩: '同辈、自立、并肩', 劫财: '竞争、合作、分利',
    };
    return {
      n: 16, key: 'gaps', title: '看十神的缺憾', tag: '可算', kind: 'calc',
      verdict: missing.length ? `十神里完全不见的有 ${missing.length} 个：${missing.join('、')}。` : '十神俱全，没有完全缺失的一位。',
      facts: [
        ...(missing.length ? [{ k: '缺的十神', v: missing.join('、'), detail: missing.map((g) => `${g}（${MEAN[g]}）`).join('；') }] : []),
        { k: '最弱的一位', v: `${low[0].god} ${low[0].val}`, detail: `${MEAN[low[0].god]}这一路，通常要后天补，或者靠大运补。` },
        { k: '缺了怎么办', v: '缺不等于不好。十神是关系，不是器官：缺正官的人未必没出息，常常是不靠组织也能立住。', detail: '真正要看的是「缺的那一位，是不是你非用它不可」——这是人生选择，不是命盘能替你定的。' },
      ],
      caveat: '十神能量是本页按透干与藏干加权算的，权重自定；「缺」只表示这个关系在盘里没有明面落点。',
      links: [{ label: '八步 · 职业取象', href: '#eight' }],
    };
  }

  /* ---------- 汇总 ---------- */
  const STEPS = [stepGates, stepStrength, stepFavor, stepGeju, stepLevel, stepVoid, stepStore, stepKin, stepAges, stepFengshui, stepHealth, stepWealth, stepCareer, stepMarriage, stepRisks, stepGaps];

  function build(c) {
    return STEPS.map((fn) => {
      try { return fn(c); } catch (err) { return { n: 0, key: 'err', title: '这一步算不出来', tag: '异常', kind: 'refuse', verdict: String(err && err.message || err), facts: [], caveat: '', links: [] }; }
    }).map((s, i) => ({ ...s, n: i + 1 }));
  }

  return { build, STEPS, stepGates, stepStrength, stepFavor, stepGeju, stepLevel, stepVoid, stepStore, stepKin, stepAges, stepFengshui, stepHealth, stepWealth, stepCareer, stepMarriage, stepRisks, stepGaps };
});
