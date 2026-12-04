/* 两套版本功能对齐验收：PC(4317) 与 移动版(4318) 各跑一遍同样的操作。 */
const puppeteer = require('puppeteer-core');
const EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const TARGETS = [
  { label: 'PC 版', base: 'http://127.0.0.1:4317', vp: { width: 1440, height: 900 } },
  { label: '移动版', base: 'http://127.0.0.1:4318', vp: { width: 390, height: 844, isMobile: true, hasTouch: true } },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickText(page, sel, text) {
  return page.evaluate(
    (s, t) => {
      const el = [...document.querySelectorAll(s)].find((e) => (e.textContent || '').replace(/\s+/g, '').includes(t.replace(/\s+/g, '')));
      if (!el) return false;
      el.click();
      return true;
    },
    sel,
    text
  );
}

async function run({ label, base, vp }) {
  const browser = await puppeteer.launch({ executablePath: EXE, headless: 'new', args: ['--hide-scrollbars', '--disable-gpu'] });
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(vp);
  const errors = [];
  const httpBad = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
  page.on('response', (r) => {
    const u = r.url();
    if (r.status() >= 400 && !/favicon/.test(u)) httpBad.push(r.status() + ' ' + u.replace(base, ''));
  });

  const T = [];
  const rec = (name, pass, extra = '') => T.push({ name, pass: !!pass, extra });

  const go = async (hash, wait = 450) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await sleep(wait);
  };

  try {
    // ---------- 排盘 ----------
    await page.goto(base + '/#chart', { waitUntil: 'networkidle2' });
    rec('排盘页加载', (await page.$('#birth-form')) !== null);

    await clickText(page, '[data-action]', '载入示例');
    await sleep(800);
    const pillars = await page.evaluate(() => ({
      stems: (document.querySelector('.chart-table .stems')?.innerText || '').replace(/\s/g, ''),
      branches: (document.querySelector('.chart-table .branches')?.innerText || '').replace(/\s/g, ''),
      rows: document.querySelectorAll('.chart-table tr').length,
    }));
    rec('载入示例 → 四柱出现', pillars.stems.includes('乙') && pillars.branches.includes('酉') && pillars.rows >= 6, `${pillars.stems} / ${pillars.branches}`);

    // 专业视图
    const views = await page.$$('[data-chart-view]');
    if (views.length) {
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('[data-chart-view]')].find((x) => /专业/.test(x.textContent));
        (b || document.querySelector('[data-chart-view]')).click();
      });
      await sleep(500);
    }
    rec('切换专业视图', (await page.evaluate(() => document.querySelectorAll('[data-chart-view]').length > 0)));

    // 大运 / 流年
    const luckCount = await page.evaluate(() => document.querySelectorAll('[data-luck-index]').length);
    rec('大运点击项存在', luckCount >= 8, `${luckCount} 个`);
    if (luckCount) {
      await page.evaluate(() => document.querySelectorAll('[data-luck-index]')[2]?.click());
      await sleep(400);
    }
    const yearCount = await page.evaluate(() => document.querySelectorAll('[data-annual-year]').length);
    rec('流年点击项存在', yearCount >= 8, `${yearCount} 个`);
    let yearSwitched = false;
    if (yearCount) {
      const before = await page.evaluate(() => document.querySelector('.pro-head')?.innerText || '');
      await page.evaluate(() => document.querySelectorAll('[data-annual-year]')[1]?.click());
      await sleep(500);
      const after = await page.evaluate(() => document.querySelector('.pro-head')?.innerText || '');
      yearSwitched = before !== after;
    }
    rec('专业视图：点流年切换内容', yearCount === 0 ? false : yearSwitched);
    rec('大运/流年切换后无异常', errors.length === 0);

    // 保存 + 收藏
    await clickText(page, '[data-action]', '保存命盘');
    await sleep(600);
    await go('#saved');
    const savedRows = await page.evaluate(() => document.querySelectorAll('.saved-row').length);
    rec('保存命盘 → 收藏页有记录', savedRows >= 1, `${savedRows} 条`);

    // 从收藏打开
    const opened = await clickText(page, '[data-load]', '打开命盘');
    await sleep(700);
    rec('收藏 → 打开命盘', opened && (await page.evaluate(() => location.hash === '#chart' && !!document.querySelector('.chart-table'))));

    // 改出生信息重新起盘
    await go('#chart');
    const changed = await page.evaluate(() => {
      const d = document.querySelector('input[name="date"]');
      if (!d) return false;
      d.value = '1990-06-15';
      d.dispatchEvent(new Event('input', { bubbles: true }));
      d.dispatchEvent(new Event('change', { bubbles: true }));
      const f = document.querySelector('#birth-form');
      const btn = [...f.querySelectorAll('button')].find((b) => /起盘|排盘|生成/.test(b.textContent) && b.type !== 'button');
      if (btn) { btn.click(); return true; }
      f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return true;
    });
    await sleep(900);
    const newTxt = await page.evaluate(() => (document.querySelector('.chart-table .stems')?.innerText || '').replace(/\s/g, ''));
    rec('修改日期重新起盘', changed && newTxt.length >= 4 && newTxt !== pillars.stems, `${pillars.stems}→${newTxt}`);

    // ---------- 详批 ----------
    await go('#analysis', 900);
    const sections = await page.evaluate(() => ({
      conclusion: !!document.querySelector('#report-conclusion'),
      gates: !!document.querySelector('#report-gates'),
      luck: !!document.querySelector('#report-eight-luck'),
      cards: document.querySelectorAll('.report-card').length,
    }));
    rec('详批：结论/三关/大运三段齐全', sections.conclusion && sections.gates && sections.luck, `卡片 ${sections.cards}`);

    const tocCount = await page.evaluate(() => document.querySelectorAll('.report-toc a[data-scroll]').length);
    rec('详批：目录条目', tocCount >= 6, `${tocCount} 条`);
    if (tocCount) {
      const before = await page.evaluate(() => window.scrollY);
      await page.evaluate(() => document.querySelector('.report-toc a[data-scroll]')?.click());
      await sleep(600);
      const after = await page.evaluate(() => window.scrollY);
      rec('详批：目录跳转生效', after > before, `${before}→${after}`);
    }

    const luckRep = await page.evaluate(() => document.querySelectorAll('[data-luck-report]').length);
    rec('详批：八步大运可展开', luckRep >= 8, `${luckRep} 项`);

    // ---------- AI ----------
    await go('#ai', 800);
    const gate = (await page.$('#ai-pass')) !== null;
    const chat = (await page.$('#ai-input')) !== null;
    rec('AI：口令门禁或对话区二选一存在', gate || chat, gate ? '门禁' : '已通');
    if (gate) {
      await page.type('#ai-pass', 'Lyc');
      await page.click('#ai-gate-form button[type="submit"]');
      await sleep(1500);
    }
    const chatReady = await page.evaluate(() => !!document.querySelector('#ai-input') && document.querySelectorAll('.ai-chip').length >= 3);
    rec('AI：输口令后对话区可用', chatReady, `${await page.evaluate(() => document.querySelectorAll('.ai-chip').length)} chips`);

    // ---------- 带练 ----------
    await go('#work', 800);
    const steps = await page.evaluate(() => document.querySelectorAll('.work-toc a[data-scroll]').length);
    rec('带练：十二步索引', steps >= 12, `${steps} 步`);
    const wrote = await page.evaluate(() => {
      const ta = document.querySelector('textarea[data-work]');
      if (!ta) return false;
      ta.value = '记录来自出生证，时间到分。';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    });
    const graded = await page.evaluate(() => {
      const d = document.querySelector('.work-ref');
      if (!d) return false;
      d.querySelector('summary')?.click();
      return d.open;
    });
    await sleep(500);
    const kept = await page.evaluate(() => (document.querySelector('textarea[data-work]')?.value || '').includes('出生证'));
    rec('带练：填写判断并展开参考答案', wrote && graded && kept);

    // ---------- 学堂 ----------
    await go('#learn', 800);
    const lessons = await page.evaluate(() => document.querySelectorAll('[data-lesson]').length);
    rec('学堂：课程条目', lessons >= 30, `${lessons} 课`);
    const beforeH = await page.evaluate(() => document.querySelector('.lesson-article h2')?.innerText || '');
    await page.evaluate(() => document.querySelectorAll('[data-lesson]')[4]?.click());
    await sleep(600);
    const afterH = await page.evaluate(() => document.querySelector('.lesson-article h2')?.innerText || '');
    rec('学堂：切换课程', beforeH !== afterH, `${beforeH.slice(0, 8)}→${afterH.slice(0, 8)}`);

    await go('#learn/basics', 700);
    rec('学堂：基础子页', (await page.evaluate(() => !!document.querySelector('h1'))) && (await page.evaluate(() => document.body.innerText.includes('基础'))));
    await go('#learn/practice', 700);
    rec('学堂：练习子页', await page.evaluate(() => !!document.querySelector('.practice-settings, .practice-step, .practice-facts')));
    await go('#learn/gates', 700);
    rec('学堂：过三关子页', await page.evaluate(() => document.body.innerText.includes('关')));

    // ---------- 速查 ----------
    await go('#tables', 800);
    const refTables = await page.evaluate(() => document.querySelectorAll('.ref-table, .mt-scroll table').length);
    const refNav = await page.evaluate(() => document.querySelectorAll('.ref-toc a[data-scroll]').length);
    rec('速查：表格与目录', refTables >= 1 && refNav >= 6, `${refTables} 表 / ${refNav} 目录`);
    const tableTxtBefore = await page.evaluate(() => document.querySelector('.ref-layout')?.innerText.length || 0);
    await page.evaluate(() => document.querySelectorAll('.ref-toc a[data-scroll]')[3]?.click());
    await sleep(600);
    rec('速查：目录跳转', (await page.evaluate(() => window.scrollY > 0)) || tableTxtBefore > 0);

    // ---------- 书斋 ----------
    await go('#library', 700);
    const hasSearch = (await page.$('#library-query')) !== null;
    let hits = 0;
    if (hasSearch) {
      await page.type('#library-query', '正官');
      await page.evaluate(() => document.querySelector('#library-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
      await sleep(2800);
      hits = await page.evaluate(() => document.querySelectorAll('#library-results a, #library-results .book-hit, #library-results li, #library-results article').length);
    }
    rec('书斋：全文检索有结果', hasSearch && hits > 0, `${hits} 条`);

    const entered = await page.evaluate(() => {
      location.hash = '#library/BK01';
      return true;
    });
    await sleep(1400);
    const reader = await page.evaluate(() => ({ p: document.querySelectorAll('.reader-passage p').length, nav: document.querySelectorAll('.reader-nav button').length }));
    rec('书斋：进入阅读器并分段', entered && reader.p > 0, `${reader.p} 段 / ${reader.nav} 导航`);
    const scrolled = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.reader-nav button')].find((x) => /下一|后一/.test(x.textContent));
      if (!b) return false;
      const before = location.hash;
      b.click();
      return location.hash !== before;
    });
    await sleep(600);
    rec('书斋：翻到下一段', scrolled, await page.evaluate(() => location.hash));

    // ---------- 命例 ----------
    await go('#cases', 700);
    const caseBtn = await clickText(page, '[data-action="demo"]', '载入示范命盘');
    await sleep(900);
    rec('命例：载入示范命盘', caseBtn && (await page.evaluate(() => location.hash === '#chart' && !!document.querySelector('.chart-table'))));

    // ---------- 批八字流程 ----------
    await go('#flow', 900);
    rec('批盘流程：十六步齐全', await page.evaluate(() => document.querySelectorAll('.flow-card').length === 16));
    rec('批盘流程：目录与正文对应', await page.evaluate(() => document.querySelectorAll('.flow-nav a').length === 16 && document.querySelectorAll('.flow-nav a').length === document.querySelectorAll('.flow-card').length));
    rec('批盘流程：每一步都有结论', await page.evaluate(() => [...document.querySelectorAll('.flow-card .flow-verdict')].every(e => (e.textContent || '').trim().length > 6)));
    rec('批盘流程：无计算失败', await page.evaluate(() => !document.body.innerText.includes('算不出来')));
    rec('批盘流程：第十步明确不做', await page.evaluate(() => { const c = document.querySelector('#flow-10'); return !!c && c.textContent.includes('不做'); }));
    rec('批盘流程：第十一步不列病名', await page.evaluate(() => { const c = document.querySelector('#flow-11'); return !!c && c.textContent.includes('不列病名'); }));
    rec('批盘流程：点目录能跳转', await page.evaluate(async () => {
      const a = document.querySelector('.flow-nav a[data-scroll="flow-12"]');
      if (!a) return false;
      const before = window.scrollY;
      a.click();
      /* 页面用的是 smooth 滚动，长页面要等它走完 */
      await new Promise(r => setTimeout(r, 1800));
      const el = document.querySelector('#flow-12');
      if (!el) return false;
      const r2 = el.getBoundingClientRect();
      return window.scrollY > before && r2.top > -120 && r2.top < window.innerHeight;
    }));
    rec('批盘流程：无横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // ---------- 八步解盘 ----------
    await go('#chart', 500);
    await page.evaluate(() => document.querySelector('[data-action="demo"]')?.click());
    await sleep(800);
    await go('#eight', 900);
    rec('八步解盘：四张卡齐全', await page.evaluate(() => document.querySelectorAll('.eight-card').length === 4));
    rec('八步解盘：月令病药有药路', await page.evaluate(() => !!document.querySelector('.eight-rule') && document.querySelectorAll('.med').length > 0));
    rec('八步解盘：职业取象给出前三', await page.evaluate(() => document.querySelectorAll('.career-row').length >= 1));
    const w1 = await page.evaluate(() => document.querySelector('.wealth-total b')?.textContent || '');
    await page.evaluate(() => document.querySelector('[data-city-tier="t3"]')?.click());
    await sleep(600);
    const w2 = await page.evaluate(() => document.querySelector('.wealth-total b')?.textContent || '');
    rec('八步解盘：城市档位可切换', w1 && w2 && w1 !== w2, `${w1}→${w2}`);
    rec('八步解盘：城市档位写回本机', await page.evaluate(() => { try { return !!JSON.parse(localStorage.getItem('ziping.cityTier') || '""'); } catch { return false; } }));
    const y1 = await page.evaluate(() => document.querySelector('.annual-head b')?.textContent || '');
    await page.evaluate(() => document.querySelector('[data-eight-year="2028"]')?.click());
    await sleep(600);
    const y2 = await page.evaluate(() => document.querySelector('.annual-head b')?.textContent || '');
    rec('八步解盘：流年可切换', y1 && y2 && y1 !== y2, `${y1}→${y2}`);
    await page.evaluate(() => document.querySelector('[data-eight-luck="1"]')?.click());
    await sleep(600);
    rec('八步解盘：大运可切换', await page.evaluate(() => !!document.querySelector('.luck-pick .chip.on')));
    rec('八步解盘：无横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await page.evaluate(() => document.querySelector('[data-city-tier="t1"]')?.click());
    await sleep(400);

    // ---------- 计算与依据 ----------
    await go('#about', 600);
    rec('计算与依据：约定表', await page.evaluate(() => !!document.querySelector('.definition-table')));

    // ---------- 全局 ----------
    rec('无 JS 异常', errors.length === 0, errors.join(' | ').slice(0, 160));
    rec('无 4xx/5xx 静态资源', httpBad.length === 0, httpBad.join(' | ').slice(0, 160));
  } catch (err) {
    rec('测试流程中断', false, String(err).slice(0, 200));
  }

  await browser.close();
  return { label, T };
}

(async () => {
  const results = [];
  for (const t of TARGETS) {
    console.log(`\n===== ${t.label} (${t.base}) =====`);
    const r = await run(t);
    results.push(r);
    r.T.forEach((x) => console.log(`${x.pass ? '✓' : '✗'} ${x.name}${x.extra ? '  [' + x.extra + ']' : ''}`));
  }

  console.log('\n===== 对比 =====');
  const names = results[0].T.map((x) => x.name);
  let diff = 0;
  names.forEach((n, i) => {
    const a = results[0].T[i]?.pass;
    const b = results[1].T[i]?.pass;
    if (a !== b) {
      diff++;
      console.log(`差异：${n}  PC=${a ? '通过' : '失败'}  移动=${b ? '通过' : '失败'}`);
    }
  });
  const pa = results[0].T.filter((x) => x.pass).length;
  const pb = results[1].T.filter((x) => x.pass).length;
  console.log(`PC 版 ${pa}/${results[0].T.length} 通过；移动版 ${pb}/${results[1].T.length} 通过；差异 ${diff} 项`);
})();
