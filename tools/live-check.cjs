/* 线上真机等价验收：模拟近 5 年安卓机（Chrome/WebView 内核）打开两个 GitHub Pages 站，
   检查 1) 不白屏、2) 排盘出四柱、3) AI 面板不出现口令门禁、4) 真发一句话能拿到模型回复。
   用法：node tools/live-check.cjs
   前置：需先在本机装 playwright（不写进 package.json 的 dependencies——托管沙箱会拒绝拉远程包，
   导致发布失败）。装法：npm i playwright --no-save
   注意：判「AI 回答」必须读 .ai-msg.bot .ai-bubble 的气泡文本，
   不要读 #ai-body 外层容器——那里是固定引导文案，会给出假阳性。 */
const { chromium } = require('playwright');
const fs = require('fs');

const SITES = [
  { name: '电脑版', url: 'https://lyc-231105.github.io/ziping/' },
  { name: '手机版', url: 'https://lyc-231105.github.io/zingping_MT/' },
];

const UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

async function one(browser, site) {
  const ctx = await browser.newContext({
    userAgent: UA_ANDROID,
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160));
  });
  const apiCalls = [];
  page.on('response', (r) => {
    const u = r.url();
    if (/\/api\/ai\//.test(u)) apiCalls.push(r.status() + ' ' + u.replace(/sharecode=\w+/, 'sc=…').slice(0, 70));
  });

  const out = { name: site.name, ok: false, steps: [], apiCalls };
  try {
    await page.goto(site.url + '#chart', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(2500);

    const bodyLen = (await page.evaluate(() => document.body.innerText.trim().length)) || 0;
    out.steps.push(['页面有内容', bodyLen > 200, bodyLen + ' 字']);

    const dateInput = page.locator('input[name="date"]');
    if (await dateInput.count()) {
      await dateInput.fill('1990-05-12');
      const submit = page.locator('#birth-form button[type="submit"]').first();
      if (await submit.count()) await submit.click();
      await page.waitForTimeout(2200);
    }
    const pillars = await page.evaluate(() =>
      /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/.test(document.body.innerText)
    );
    out.steps.push(['排出四柱', pillars, pillars ? '干支已渲染' : '未看到干支']);

    await page.goto(site.url + '#ai', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5000);
    const gate = await page.locator('#ai-gate-form').count();
    const input = page.locator('#ai-input');
    out.steps.push(['无口令门禁', gate === 0, gate === 0 ? '直接进对话' : '仍停在门禁']);
    out.steps.push(['有输入框', (await input.count()) > 0, (await input.count()) > 0 ? '可输入' : '没找到 #ai-input']);

    if (gate === 0 && (await input.count()) > 0) {
      const before = await page.locator('#ai-thread .ai-msg').count();
      await input.fill('庚金日主，用一句话说这个盘最该先看什么。');
      await page.locator('[data-ai-send]').first().click();

      let bubble = '';
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(2000);
        bubble = await page.evaluate(() => {
          const list = document.querySelectorAll('#ai-thread .ai-msg.bot .ai-bubble');
          return list.length ? list[list.length - 1].innerText.trim() : '';
        });
        if (bubble.length > 60) break;
      }
      const status = await page.evaluate(() => (document.querySelector('#ai-status') || {}).innerText || '');
      const bad = /请求太频繁|次数.*用完|口令不对|连不上|出错了/.test(status + bubble);
      const after = await page.locator('#ai-thread .ai-msg').count();
      out.steps.push(['新增消息', after > before, before + ' → ' + after + ' 条']);
      out.steps.push([
        'AI 真回答',
        bubble.length > 60 && !bad,
        bubble.length > 60 && !bad ? bubble.length + ' 字：' + bubble.slice(0, 60).replace(/\s+/g, ' ') + '…' : '未拿到：' + (status || bubble).slice(0, 100),
      ]);
    }

    out.errors = errors.filter((e) => !/favicon|404|Failed to load resource/i.test(e));
    out.ok = out.steps.every((s) => s[1]);
  } catch (e) {
    out.fatal = e.message.slice(0, 200);
  }
  await ctx.close();
  return out;
}

(async () => {
  const local =
    process.env.LOCAL_CHROME ||
    'C:\\Users\\LUCKS\\AppData\\Local\\ms-playwright\\chromium-1243\\chrome-win64\\chrome.exe';
  const browser = await chromium.launch(fs.existsSync(local) ? { executablePath: local } : {});
  const results = [];
  for (const s of SITES) results.push(await one(browser, s));
  await browser.close();
  for (const r of results) {
    console.log('\n=== ' + r.name + ' ===');
    for (const [k, pass, note] of r.steps) console.log((pass ? '  ✅ ' : '  ❌ ') + k + ' — ' + note);
    if (r.apiCalls.length) console.log('  接口：' + r.apiCalls.join(' | '));
    if (r.errors && r.errors.length) console.log('  ⚠ 控制台：' + r.errors.slice(0, 3).join(' | '));
    if (r.fatal) console.log('  ✗ 中断：' + r.fatal);
    console.log('  结论：' + (r.ok ? '通过' : '未通过'));
  }
  const allOk = results.every((r) => r.ok);
  console.log('\n总计：' + (allOk ? '两站全部通过' : '存在未通过项'));
  process.exit(allOk ? 0 : 1);
})();
