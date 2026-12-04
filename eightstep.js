/* 八步解盘心法：把民间「八步」里能落到盘面上的四块，做成可复核的检查表。
   一、月令病药取用（调候优先 / 十神月令取用 / 墓库月）
   二、职业取象（九类）
   三、433 财富定量法（原局 10% + 大运 30% + 城市 30%）
   四、流年应事（天干合冲、地支刑冲合害破、宫位、十神）
   只做结构推演，不预断吉凶；每一条都给出可反驳的条件。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./deep.js'));
  else root.ZipingEight = factory(root.Ziping, root.ZipingDeep);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Z, D) {
  'use strict';

  const POS = ['年', '月', '日', '时'];
  const PALACE = [
    { name: '年柱', mean: '祖辈、童年、外地与出身' },
    { name: '月柱', mean: '父母兄弟、工作单位、青年' },
    { name: '日柱', mean: '自身、配偶、身体' },
    { name: '时柱', mean: '子女、下属、投资、晚年' },
  ];
  const GROUP = { 比肩: 'peer', 劫财: 'peer', 食神: 'output', 伤官: 'output', 正财: 'wealth', 偏财: 'wealth', 正官: 'power', 七杀: 'power', 正印: 'resource', 偏印: 'resource' };
  const GNAME = { peer: '比劫', output: '食伤', wealth: '财星', power: '官杀', resource: '印星' };
  const GODS = { peer: ['比肩', '劫财'], output: ['食神', '伤官'], wealth: ['正财', '偏财'], power: ['正官', '七杀'], resource: ['正印', '偏印'] };
  const STORE = ['辰', '戌', '丑', '未'];
  const groupOf = (g) => GROUP[g] || '';
  const gname = (g) => GNAME[g] || g;

  /* ---------- 盘面统计：透干 / 藏干 / 位置 ---------- */
  function scan(c) {
    const stems = [], branches = [];
    const trans = { peer: 0, output: 0, wealth: 0, power: 0, resource: 0 };
    const hid = { peer: 0, output: 0, wealth: 0, power: 0, resource: 0 };
    const where = { peer: [], output: [], wealth: [], power: [], resource: [] };
    c.details.forEach((d, i) => {
      stems.push(d.stem);
      branches.push(d.branch);
      if (i !== 2) {
        const g = groupOf(d.god);
        if (g) {
          trans[g] += 1;
          where[g].push(POS[i] + '干' + d.stem);
        }
      }
      (d.hidden || []).forEach((h) => {
        const g = groupOf(h.god);
        if (g) hid[g] += 1;
      });
    });
    return { stems, branches, trans, hid, where, dayEl: Z.element(c.dayMaster), monthBranch: branches[1] };
  }

  /* ========== 一、月令病药取用 ========== */
  /* 十神月令取用的五条口诀（图中原文），食伤一条按日主五行分两路。 */
  const MONTH_RULE = {
    peer: { needs: ['power', 'output', 'wealth'], text: '比劫当令：以官杀制之、食伤泄之、财星耗之，取其一为药' },
    wealth: { needs: ['resource', 'peer'], text: '财星当令：身要担得起财，以印护身、比劫帮身' },
    power: { needs: ['resource', 'output', 'peer'], text: '官杀当令：印化杀为上，食伤制杀次之，比劫分担再次' },
    resource: { needs: ['wealth', 'peer'], text: '印星当令：印重身懒，以财破印、比劫流通' },
  };

  function storeInfo(c, s) {
    const mb = s.monthBranch;
    const idx = Z.ZHI.indexOf(mb);
    const hidStems = String(Z.HIDDEN[idx] || '').split('');
    const holds = hidStems.map((st) => ({ stem: st, element: Z.element(st), god: Z.god(c.dayMaster, st) }));
    const clashPair = { 辰: '戌', 戌: '辰', 丑: '未', 未: '丑' }[mb];
    const openedAt = s.branches.map((b, i) => (b === clashPair ? POS[i] + '支' + b : '')).filter(Boolean);
    const transHeld = holds.filter((h) => s.stems.includes(h.stem)).map((h) => h.stem);
    return { isStore: true, branch: mb, holds, clashPair, opened: openedAt, transHeld, hidStems };
  }

  function month(c) {
    const s = scan(c);
    const y = D.yongshen(c);
    const mb = s.monthBranch;
    const mainStem = String(Z.HIDDEN[Z.ZHI.indexOf(mb)] || '')[0] || '';
    const mainGod = mainStem ? Z.god(c.dayMaster, mainStem) : '';
    const mg = groupOf(mainGod);

    let needs = [], ruleText = '', branch = '';
    if (mg === 'output') {
      const toWealth = ['金', '水', '木'].includes(s.dayEl);
      needs = toWealth ? ['wealth', 'power'] : ['resource'];
      branch = toWealth ? '金水／水木' : '木火／土金';
      ruleText = `食伤当令（${branch}）：${toWealth ? '喜财官，走「才官」一路，以财承泄、以官立规' : '喜配印，先护住日主再泄秀，否则才华泄尽'}`;
    } else if (MONTH_RULE[mg]) {
      needs = MONTH_RULE[mg].needs.slice();
      ruleText = MONTH_RULE[mg].text;
    }

    const medicine = needs.map((g) => ({
      group: g,
      name: gname(g),
      trans: s.trans[g],
      hidden: s.hid[g],
      where: s.where[g],
      present: s.trans[g] > 0,
      inFavor: (y.favGroups || []).includes(g),
    }));

    /* 调候优先：寒局先暖、燥热先润，这一条压过十神病药 */
    const climate = (y.tm && y.tm.climate) || '';
    const climateEl = y.climateEl || '';
    const climateFirst = Boolean(climateEl) && /寒|燥|热/.test(climate);
    const priority = climateFirst ? '调候' : '病药';

    /* 病：当令之神过重即成病；药：能制化它的一组 */
    const heavy = mg && (s.trans[mg] + s.hid[mg]) >= 4;
    const disease = mainGod
      ? `${mainGod}（${gname(mg)}）当令${heavy ? '且透藏偏重' : ''}，${mg === 'peer' ? '身旺无所泄则争' : mg === 'wealth' ? '财重身轻则劳' : mg === 'power' ? '官杀攻身则压' : mg === 'resource' ? '印重则滞' : '食伤泄身则耗'}`
      : '月令无本气可判';
    const hasMedicine = medicine.some((m) => m.present);
    const store = STORE.includes(mb) ? storeInfo(c, s) : null;

    const notes = [];
    if (climateFirst) notes.push(`调候优先：${y.tm.tiaohou || climate}`);
    if (medicine.length && !hasMedicine) notes.push('药不在原局透干：只能等大运流年补，或退而用藏干与邻柱');
    const clash = climateFirst && climateEl && !(y.favGroups || []).includes(groupOf(Z.god(c.dayMaster, climateEl === '火' ? '丙' : climateEl === '水' ? '壬' : '戊')));
    return {
      branch: mb, mainStem, mainGod, group: mg, groupName: gname(mg), ruleText, needs,
      medicine, priority, climate, climateEl, climateFirst, disease, hasMedicine, store,
      notes, level: y.level, total: y.total, favGroups: y.favGroups || [], avoidGroups: y.avoidGroups || [],
    };
  }

  /* ========== 二、职业取象 ========== */
  /* 九类取象不是行业指南，是把「十神结构」翻成人话说一遍；
     同一张盘常常同时像几类，所以给分排序，不给唯一答案。 */
  const CAREERS = [
    {
      key: 'biz', name: '做生意',
      test: (s, y) => {
        let n = s.trans.wealth * 2.2 + s.trans.output * 1.4 + (s.hid.wealth >= 2 ? 1.2 : 0);
        const rs = [];
        if (s.trans.wealth) rs.push(`财星透 ${s.trans.wealth} 处（${s.where.wealth.join('、')}）`);
        if (s.trans.output) rs.push(`食伤透 ${s.trans.output} 处，有货可卖`);
        if (y.total >= 44) rs.push(`身 ${y.level}，担得起财`);
        else rs.push(`身 ${y.level}，财重则须合伙或借力`);
        return { n, rs };
      },
    },
    {
      key: 'team', name: '带团队',
      test: (s, y) => {
        let n = s.trans.power * 2 + s.trans.resource * 1.6 + (s.trans.peer ? 0.8 : 0);
        const rs = [];
        if (s.trans.power) rs.push(`官杀透 ${s.trans.power} 处，有位的入口`);
        if (s.trans.resource) rs.push(`印透 ${s.trans.resource} 处，能把权转成制度`);
        if (s.trans.power && s.trans.resource) rs.push('官印相生，是典型的「有位置也有台阶」');
        return { n, rs };
      },
    },
    {
      key: 'job', name: '打工人',
      test: (s, y) => {
        let n = s.trans.power * 1.6 + s.trans.resource * 1.4 + (s.trans.output === 0 ? 1.2 : 0);
        const rs = [];
        if (s.trans.power && s.trans.resource) rs.push('官印成对：适合按规矩、按流程吃饭');
        if (!s.trans.output) rs.push('食伤不透，不爱自己造规则，跟着体系走更顺');
        if (y.total <= 44) rs.push('身不强，先借平台再谈自立');
        return { n, rs };
      },
    },
    {
      key: 'teach', name: '教育 / 技艺',
      test: (s, y) => {
        let n = s.trans.output * 2.1 + s.trans.resource * 1.1 + (s.hid.output >= 2 ? 0.8 : 0);
        const rs = [];
        if (s.trans.output) rs.push(`食伤透 ${s.trans.output} 处：有可输出的东西`);
        if (s.trans.resource) rs.push('印在旁边：能讲清楚、也能带人');
        if (!s.trans.wealth) rs.push('财不显，做作品比做生意自在');
        return { n, rs };
      },
    },
    {
      key: 'gov', name: '吃公家饭',
      test: (s, y) => {
        const zheng = (c) => c;
        let n = 0; const rs = [];
        if (s.trans.power) { n += 2.2; rs.push(`官杀透 ${s.trans.power} 处`); }
        if (s.trans.resource) { n += 1.4; rs.push('印护官，正途有靠'); }
        if (s.trans.output) { n -= 1.4; rs.push('食伤透，伤官见官之嫌，须看有无印制'); }
        return { n: Math.max(0, n), rs };
      },
    },
    {
      key: 'edge', name: '偏门行业（存疑）',
      test: (s, y) => {
        let n = 0; const rs = [];
        if (s.trans.power && !s.trans.resource) { n += 2; rs.push('七杀类透而印不透：杀无制，压力与风险同来'); }
        if (s.trans.wealth && s.trans.power) { n += 1.2; rs.push('财杀同现：以财养势、以势取财的路数'); }
        if (s.trans.output) { n -= 0.8; rs.push('食伤能制杀，风险被化掉一部分'); }
        return { n: Math.max(0, n), rs };
      },
    },
    {
      key: 'shop', name: '开店',
      test: (s, y) => {
        let n = s.trans.wealth * 1.5 + s.trans.output * 1.1;
        const rs = [];
        const storeAt = [2, 3].filter((i) => STORE.includes(s.branches[i]));
        if (storeAt.length) { n += 2; rs.push(`日／时支见库（${storeAt.map((i) => POS[i] + '支' + s.branches[i]).join('、')}）：能囤货、能守摊`); }
        if (s.trans.wealth) rs.push(`财透 ${s.trans.wealth} 处，明处的生意`);
        if (s.trans.output) rs.push('食伤生财，货能自己说话');
        return { n, rs };
      },
    },
    {
      key: 'invest', name: '投资 / 得祖荫',
      test: (s, y) => {
        let n = 0; const rs = [];
        const yearHas = c0(s, 0);
        if (s.trans.wealth) { n += 1.2; rs.push('财星透，与钱打交道'); }
        if (yearHas.length) { n += 1.8; rs.push(`年柱见${yearHas.join('、')}：出身处有可继的资源`); }
        if (s.trans.resource) { n += 0.8; rs.push('印在：守得住比赚得快更重要'); }
        return { n, rs };
      },
    },
    {
      key: 'boss', name: '当老板（库在家里）',
      test: (s, y) => {
        let n = 0; const rs = [];
        const storeAt = [2, 3].filter((i) => STORE.includes(s.branches[i]));
        if (storeAt.length) { n += 2.4; rs.push(`日／时支为库（${storeAt.map((i) => POS[i] + s.branches[i]).join('、')}）：「库在家里」，产业在自己名下`); }
        if (s.trans.wealth) { n += 1.2; rs.push('财透，钱要过自己手'); }
        if (s.trans.peer) { n += 0.6; rs.push('比劫在，摊子要有人一起扛'); }
        return { n, rs };
      },
    },
  ];
  /* 年柱上的财官：祖荫与出身的入口 */
  function c0(s, i) {
    const out = [];
    if (s.trans.wealth && s.where.wealth.some((w) => w.startsWith('年'))) out.push('财');
    if (s.trans.power && s.where.power.some((w) => w.startsWith('年'))) out.push('官');
    return out;
  }

  function careers(c) {
    const s = scan(c);
    const y = D.yongshen(c);
    const list = CAREERS.map((k) => {
      const r = k.test(s, y);
      return { key: k.key, name: k.name, score: Math.max(0, Math.min(10, Math.round(r.n * 10) / 10)), reasons: r.rs };
    }).sort((a, b) => b.score - a.score);
    const top = list.filter((x) => x.score >= 3).slice(0, 3);
    return { list, top, scan: s, level: y.level };
  }

  /* ========== 三、433 财富定量法 ========== */
  const TIERS = [
    { key: 't1', name: '一二线城市', pct: 30 },
    { key: 't2', name: '三四线城市', pct: 20 },
    { key: 't3', name: '县城及以下', pct: 10 },
  ];
  function wealth(c, tierKey) {
    const s = scan(c);
    const y = D.yongshen(c);
    const tier = TIERS.find((t) => t.key === tierKey) || TIERS[0];

    /* 1) 原局定层次：财官位置、能否拿到用神、组合、根气 */
    const rows = [];
    let fate = 0;
    const posScore = (s.trans.wealth ? 1.2 : 0) + (s.trans.power ? 1.2 : 0) + (s.hid.wealth >= 2 ? 0.8 : 0);
    fate += posScore;
    rows.push({ k: '财官位置', v: posScore, txt: `财透 ${s.trans.wealth} 处、官透 ${s.trans.power} 处，藏干财 ${s.hid.wealth} 处` });
    const favorHit = (y.favGroups || []).filter((g) => s.trans[g] > 0);
    const favorScore = Math.min(2.4, favorHit.length * 1.2);
    fate += favorScore;
    rows.push({ k: '能否拿到用神', v: favorScore, txt: favorHit.length ? `喜用中的${favorHit.map(gname).join('、')}在局中有透` : '喜用不透，须等运来' });
    const combo = (s.trans.output && s.trans.wealth ? 1.3 : 0) + (s.trans.wealth && s.trans.power ? 0.9 : 0);
    fate += combo;
    rows.push({ k: '组合', v: combo, txt: combo ? (s.trans.output && s.trans.wealth ? '食伤生财成链' : '财官相续') : '财、官、食伤未见成链' });
    const roots = (s.hid.wealth >= 1 ? 0.9 : 0) + (s.hid.power >= 1 ? 0.7 : 0);
    fate += roots;
    rows.push({ k: '根气', v: roots, txt: `藏干里财${s.hid.wealth ? '有' : '无'}根、官${s.hid.power ? '有' : '无'}根` });
    const fatePct = Math.max(0, Math.min(10, Math.round(fate)));

    /* 2) 大运看应期：每得一波好运 10%，最多 30% */
    const waves = [];
    (c.luck.rows || []).forEach((r, i) => {
      const stemGod = Z.god(c.dayMaster, r.pillar[0]);
      const mainQ = String(Z.HIDDEN[Z.ZHI.indexOf(r.pillar[1])] || '')[0];
      const branchGod = mainQ ? Z.god(c.dayMaster, mainQ) : '';
      const gs = groupOf(stemGod), gb = groupOf(branchGod);
      const favS = (y.favGroups || []).includes(gs), favB = (y.favGroups || []).includes(gb);
      const badS = (y.avoidGroups || []).includes(gs), badB = (y.avoidGroups || []).includes(gb);
      /* 「一波好运」按干支同顺算：干顺支逆的运，事到一半会打折 */
      const kind = favS && favB ? '顺' : badS && badB ? '逆' : '平';
      waves.push({ index: i, pillar: r.pillar, year: r.year, stemGod, branchGod, kind, favS, favB });
    });
    const goodWaves = waves.filter((w) => w.kind === '顺');
    const flatWaves = waves.filter((w) => w.kind === '平');
    const luckPct = Math.min(30, goodWaves.length * 10);

    const total = fatePct + luckPct + tier.pct;
    return {
      fatePct, luckPct, cityPct: tier.pct, tier, total, rows,
      waves, goodWaves, flatWaves,
      base: 1000,
      money: Math.round((total / 100) * 1000),
      full: 70,
    };
  }

  /* ========== 四、流年应事 ========== */
  const HE6 = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']];
  const CHONG = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']];
  const HAI = [['子', '未'], ['丑', '午'], ['寅', '巳'], ['卯', '辰'], ['申', '亥'], ['酉', '戌']];
  const PO = [['子', '酉'], ['丑', '辰'], ['寅', '亥'], ['卯', '午'], ['巳', '申'], ['未', '戌']];
  const XING = [['子', '卯'], ['寅', '巳'], ['巳', '申'], ['寅', '申'], ['丑', '戌'], ['戌', '未'], ['丑', '未']];
  const SANHE = [['申', '子', '辰', '水'], ['亥', '卯', '未', '木'], ['寅', '午', '戌', '火'], ['巳', '酉', '丑', '金']];
  const GAN_HE = [['甲', '己'], ['乙', '庚'], ['丙', '辛'], ['丁', '壬'], ['戊', '癸']];
  const GAN_CHONG = [['甲', '庚'], ['乙', '辛'], ['丙', '壬'], ['丁', '癸']];

  const pairHas = (list, a, b) => list.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  const KIND_TEXT = {
    天干五合: '合＝牵连与绑定：合作、契约、被人拉进一件事',
    天干相冲: '冲＝动与变：岗位、住处、关系的调整',
    地支六合: '六合＝聚：走近、定下来、成局',
    地支六冲: '六冲＝开与散：挪位置、拆旧局、动身',
    地支相害: '相害＝暗损：不吵但别扭，小损耗累积',
    地支相破: '相破＝旧账：破了又补，事不大但反复',
    地支相刑: '相刑＝缠：程序、纠纷、身体小恙，多是自己跟自己较劲',
    地支自刑: '自刑＝内耗：同一件事反复想、反复做',
    地支半合: '半合＝半个局：机会来了但还差一角',
    地支三合: '三合＝成局：三支齐见，合力最大，也最需要条件',
  };

  function annual(c, year) {
    const s = scan(c);
    const idx = ((year - 4) % 60 + 60) % 60;
    const gs = Z.GAN[idx % 10];
    const bz = Z.ZHI[idx % 12];
    const y = D.yongshen(c);
    const god = Z.god(c.dayMaster, gs);
    const grp = groupOf(god);
    const favor = (y.favGroups || []).includes(grp) ? '喜' : (y.avoidGroups || []).includes(grp) ? '忌' : '平';
    const items = [];

    /* 天干：只认合与冲，其余忽略（图中「天干无合冲则忽略」） */
    c.pillars.forEach((p, i) => {
      const st = p[0];
      if (st === gs) return;
      if (pairHas(GAN_HE, gs, st)) {
        items.push({ kind: '天干', rel: '天干五合', with: `${gs}${st}`, palace: PALACE[i], note: KIND_TEXT['天干五合'] });
      } else if (pairHas(GAN_CHONG, gs, st)) {
        items.push({ kind: '天干', rel: '天干相冲', with: `${gs}${st}`, palace: PALACE[i], note: KIND_TEXT['天干相冲'] });
      }
    });

    /* 地支：冲、合、害、破、刑、半合，逐柱比对 */
    c.pillars.forEach((p, i) => {
      const br = p[1];
      const push = (rel) => items.push({ kind: '地支', rel, with: `${bz}${br}`, palace: PALACE[i], note: KIND_TEXT[rel] || '' });
      if (br === bz) { if ('辰午酉亥'.includes(bz)) push('地支自刑'); return; }
      if (pairHas(CHONG, bz, br)) push('地支六冲');
      if (pairHas(HE6, bz, br)) push('地支六合');
      if (pairHas(HAI, bz, br)) push('地支相害');
      if (pairHas(PO, bz, br)) push('地支相破');
      if (pairHas(XING, bz, br)) push('地支相刑');
      /* 半合：与流年支同属一个三合局，且局中另一支在原局出现 */
      SANHE.forEach((g) => {
        const trio = g.slice(0, 3);
        if (!trio.includes(bz) || !trio.includes(br)) return;
        const need = trio.filter((x) => x !== bz && x !== br)[0];
        if (need && !s.branches.includes(need)) push('地支半合');
      });
    });

    /* 三合齐见：流年补上缺的那一角 */
    SANHE.forEach((g) => {
      const trio = g.slice(0, 3);
      if (!trio.includes(bz)) return;
      const need = trio.filter((x) => x !== bz);
      if (!need.every((x) => s.branches.includes(x))) return;
      items.push({ kind: '地支', rel: '地支三合', with: `${trio.join('')}`, palace: { name: '全局', mean: '整盘的合力' }, note: `${trio.join('')}齐见，${g[3]}局成形：这是一年里最重的一处结构，成不成还要看透干与月令` });
    });

    const stemItems = items.filter((it) => it.kind === '天干');
    const stemNote = stemItems.length ? '' : '天干无合冲：按图中说法可忽略，表象不动，事从地支来。';

    return {
      year, pillar: gs + bz, god, group: grp, favor, stemNote,
      items, notes: items.map((it) => it.note),
      tips: items.length ? [] : ['这一年与原局天干无合冲、地支无刑冲合害破：按图中所说「无合冲则忽略」，以当年十神与喜忌为主。'],
    };
  }

  return { month, careers, wealth, annual, TIERS, PALACE, GNAME, gname, groupOf, scan, KIND_TEXT };
});
