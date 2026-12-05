/* AI 批盘：只走本站托管。
   密钥只存在服务端 ai.config.json，浏览器拿不到，页面上也没有任何「填自己的密钥」入口——
   站长配好一次，任何手机电脑打开、输对口令就能直接问。

   红线：生死寿元、重大疾病、子女数量与堕胎、投资标的、诉讼胜负、他人隐私，一律拒答。 */
(function (root) {
  'use strict';
  const KEY = 'ziping.ai';
  const TOKEN_KEY = 'ziping.ai.token';
  const THREAD_KEY = 'ziping.ai.thread';

  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  };
  const write = (v) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  };
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* GitHub Pages 这类纯静态托管没有后端：本页自己的 /api/ai/* 会 404。
     这时把请求转到带服务端的线上版本，口令门禁照旧（X-Ziping-Token），密钥仍留在服务端。 */
  const REMOTE_AI = {
    base: 'https://ziping-desktop.app.workbuddy.host',
    code: '3AEMY5KXIM',
    home: 'https://ziping-desktop.app.workbuddy.host/?sharecode=3AEMY5KXIM',
    mobile: 'https://ziping-mobile.app.workbuddy.host/?sharecode=2XYHACQPBC',
  };
  let useRemote = false;
  function apiURL(path) {
    if (!useRemote) return path;
    return REMOTE_AI.base + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + REMOTE_AI.code;
  }
  function probeRemote() {
    useRemote = true;
    return fetch(apiURL('/api/ai/status'), { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { hosted: false, configured: false, reason: 'static' }))
      .catch(() => ({ hosted: false, configured: false, reason: 'static' }));
  }

  /* 探测结果缓存：{ hosted, configured, model, options, needsToken, limits } */
  const S = { status: null, probing: false, chart: null, busy: false, msgs: [], tk: '', ctrl: null, draft: '', ctx: null };

  const SYSTEM = `你是一位严谨的子平八字研习顾问，服务于一个排盘网站。规则：
1) 只依据用户给出的命盘数据（四柱、十神、藏干、旺衰分数、格局、喜忌、大运流年）解读，不得自行编造干支或改盘；
2) 先说结论，再说依据，依据要能指回具体某柱、某字；
3) 不要给生死寿元、重大疾病诊断、子女数量/堕胎、股票具体标的、诉讼胜负、他人隐私的结论，遇到就说明不在此范围内；
4) 不用"一定、必然、肯定"这类绝对断言，用"倾向于、可以理解为、建议观察"；
5) 涉及金额、职位、婚期这类算不出来的事，直接说算不出来，只给观察方向；
6) 中文回答，短句，说人话；不确定的地方要标"存疑"。
7) 结尾给一句可证伪的观察点：明年之内，看哪一件事发生与否，就能验证这次判断。
8) 这是一段连续对话：用户会追问，你要接着上文说，不要每轮都把整张盘重新讲一遍；用户只问一点就只答那一点，篇幅跟着问题走。
9) 用短段落和小标题分节，不要通篇一段；不要用表格，不要输出 HTML。`;

  function brief(c) {
    if (!c) return '';
    const X = root.ZipingExtra;
    const D = root.ZipingDeep;
    const ys = D ? D.yongshen(c) : null;
    const sc = X.strengthScore(c);
    const gj = X.geju(c);
    const ss = X.shensha(c).map((r) => r.name + '(' + r.found.map((f) => f.pos).join('/') + ')');
    const rows = c.details.map(
      (p, i) => `${['年', '月', '日', '时'][i]}柱 ${p.stem}${p.branch}（${i === 2 ? '日主' : p.god}）藏 ${p.hidden.map((h) => h.stem + h.god).join('、')}`
    );
    const luck = c.luck.rows
      .slice(0, 8)
      .map((r) => `${r.number || ''}${r.pillar}（${r.year}起，${r.age}岁）`)
      .join('、');
    return [
      `称谓：${c.input.name}；${c.input.gender === 'male' ? '乾造（男）' : '坤造（女）'}`,
      `出生：${c.civil}（${c.input.place}，${c.input.timezone}，${c.input.clock === 'civil' ? '钟表时' : c.input.clock === 'mean' ? '平太阳时' : '真太阳时'}）`,
      `四柱：${c.pillars.join(' ')}${c.hourUnknown ? '　时柱不详（只立年、月、日三柱）' : ''}`,
      rows.join('；'),
      `旺衰：得令 ${sc.items[0].score}/40、得地 ${sc.items[1].score}/35、得势 ${sc.items[2].score}/25，合计 ${sc.total}（${sc.grade}）`,
      ys ? `判定：${ys.level}；喜 ${ys.favorGods}；忌 ${ys.avoidGods}；${ys.elements}；调候 ${ys.climate}` : '',
      `格局：${gj.primary.name}（${gj.primary.condition}）`,
      `神煞：${ss.join('、') || '本页表未命中'}`,
      `大运：${luck}`,
      `起运：出生后 ${c.luck.years} 年 ${c.luck.months} 月 ${c.luck.days} 天 ${c.luck.hours} 时，${c.luck.forward ? '顺行' : '逆行'}`,
      c.hourUnknown
        ? '时柱口径：出生时刻不详，本盘只有年、月、日三柱。不得虚构时柱、时干十神、时支神煞或子女宫；谈到这些要明确说「时柱不详，此处不下结论」，并把话题收回三柱能支持的范围。'
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  /* ---------- 模式判定：只有托管一种 ---------- */
  function hosted() {
    return Boolean(S.status && S.status.hosted && S.status.configured);
  }
  /* 访客通行证：本机没存过口令时自动带上，任何人打开这个网址就能直接提问，
     不必再向访客派发口令。站长在 ai.config.json 改掉 shareToken 时，这一处要同步，
     否则所有人都会停在门禁上（门禁会照常出现，不会崩）。 */
  const GUEST_TOKEN = 'Lyc';
  function token() {
    try {
      const saved = localStorage.getItem(TOKEN_KEY) || '';
      if (saved) return saved;
    } catch {}
    return GUEST_TOKEN;
  }

  /* ---------- 模型选项：列表由服务端下发，配几档就显示几档 ---------- */
  function optionList() {
    const st = S.status;
    return st && Array.isArray(st.options) ? st.options : [];
  }
  function currentProvider() {
    const opts = optionList();
    if (!opts.length) return '';
    const want = read().provider;
    if (opts.some((o) => o.id === want)) return want;
    const st = S.status;
    if (st && st.defaultModel && opts.some((o) => o.id === st.defaultModel)) return st.defaultModel;
    return opts[0].id;
  }
  function modelRowInner() {
    const opts = optionList();
    const cur = currentProvider();
    if (!opts.length) {
      return '<span class="ai-model-label">模型</span><span class="ai-model-only">未配置</span>';
    }
    if (opts.length < 2) {
      return `<span class="ai-model-label">模型</span><span class="ai-model-only">${esc(opts[0].label)}</span><span class="micro-note ai-model-note">本站托管 · 密钥留在服务端</span>`;
    }
    return `<span class="ai-model-label">模型</span><div class="segmented" role="group" aria-label="选择模型">${opts
      .map((o) => `<button type="button" data-ai-model="${esc(o.id)}" class="${o.id === cur ? 'selected' : ''}" aria-pressed="${o.id === cur}">${esc(o.label)}</button>`)
      .join('')}</div><span class="micro-note ai-model-note">本站托管 · 密钥留在服务端</span>`;
  }
  function modelRowHTML() {
    return `<div class="ai-model" id="ai-model-row">${modelRowInner()}</div>`;
  }

  function probe(force) {
    if (S.probing) return S.probing;
    if (S.status && !force) return Promise.resolve(S.status);
    const own = () => fetch('/api/ai/status', { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const isJson = (r) => /json/i.test(r.headers.get('content-type') || '');
    S.probing = own()
      .then((r) => {
        if (r.ok && isJson(r)) return r.json();
        // 本页没有后端（静态托管 / file://）：改走线上后端
        return probeRemote();
      })
      .catch(() => probeRemote())
      .then(async (j) => {
        S.status = j;
        S.probing = false;
        // 配了口令就先拿本机记住的口令去核一次：对就直开，不对就停在门禁上
        S.verified = j && j.configured && j.needsToken ? await verify() : true;
        paint();
        return j;
      });
    return S.probing;
  }

  /* ---------- 面板 ---------- */
  function modeBadge() {
    if (!S.status) return '<span class="ai-badge wait">正在检查…</span>';
    if (locked()) return '<span class="ai-badge wait">要口令</span>';
    if (hosted()) {
      const opt = optionList().find((o) => o.id === currentProvider());
      return `<span class="ai-badge ok">本站已托管 · ${esc(opt ? opt.label : S.status.model || '模型')}</span>`;
    }
    if (S.status.hosted) return '<span class="ai-badge wait">本站尚未配置模型</span>';
    return '<span class="ai-badge wait">页面没有后端服务</span>';
  }

  function quotaLine() {
    const lim = S.status && S.status.limits;
    if (!hosted() || !lim) return '';
    // perMinute 为 null 时服务端不按分钟设闸，只在每天总额度上收口
    const txt = lim.perMinute
      ? `每人每分钟 ${lim.perMinute} 次 · 每天 ${lim.daily} 次`
      : `每天 ${lim.daily} 次 · 每分钟不限次数`;
    return `<span class="ai-quota">${txt}</span>`;
  }

  function entryHint() {
    if (!S.status) return '正在检查本站的模型…';
    if (locked()) return '这一页的 AI 加了口令：输对一次就能提问，之后这台设备记住。';
    if (hosted()) {
      const opt = optionList().find((o) => o.id === currentProvider());
      return `模型已经接好（${opt ? opt.label : S.status.model || '默认'}），不用填任何东西，直接问就行。它读的是这张盘的结构数据。`;
    }
    if (S.status.hosted) return '本站的模型还没接上，等服务端配好就能用。';
    return '这个页面没有后端服务，AI 用不了。';
  }

  function entryHTML() {
    return `<section class="card ai-entry" id="ai-entry"><div class="ai-entry-in">
      <div class="ai-entry-main">
        <span class="ai-entry-tag">AI · 就这张盘提问</span>
        <h3>看完判断，还想追问？</h3>
        <p id="ai-entry-hint">${esc(entryHint())}</p>
      </div>
      <a class="ai-entry-go" href="#ai">打开 AI 批盘页 →</a>
    </div></section>`;
  }

  /* ---------- 口令门禁 ----------
     口令真伪由服务端 ai.config.json 的 shareToken 决定，浏览器只负责记住它。
     拦的是接口不是页面：没带对口令时 /api/ai/chat、/api/ai/models、/api/ai/verify 一律 401。 */
  function locked() {
    return Boolean(S.status && S.status.configured && S.status.needsToken && !S.verified);
  }
  function lockState() {
    if (!S.status) return 'checking';
    return locked() ? 'locked' : 'open';
  }

  async function verify() {
    if (!S.status) return false;
    if (!S.status.configured) return false;
    if (!S.status.needsToken) {
      S.verified = true;
      return true;
    }
    const call = async (tk) => {
      if (!tk) return { ok: false, note: '口令不对。' };
      try {
        const r = await fetch(apiURL('/api/ai/verify'), { headers: { 'X-Ziping-Token': tk }, cache: 'no-store' });
        let j = {};
        try {
          j = await r.json();
        } catch {}
        return { ok: r.ok && j.ok === true, note: r.ok && j.ok === true ? '' : j.error || '口令不对。' };
      } catch {
        return { ok: false, net: true, note: '连不上本站服务，检查窗口里的 node 是否还在跑。' };
      }
    };
    let tk = token();
    let res = await call(tk);
    // 本机可能记着旧口令：丢掉它，改用内置访客口令再核一次
    if (!res.ok && !res.net && tk !== GUEST_TOKEN) {
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {}
      res = await call(GUEST_TOKEN);
    }
    S.verified = res.ok;
    S.verifyNote = res.ok ? '' : res.note;
    return S.verified;
  }

  function gateInner() {
    return `<div class="ai-gate">
      <span class="ai-gate-tag">LOCKED · 需要口令</span>
      <h3>这一页的 AI 现在需要口令</h3>
      <p>正常情况下打开就能直接提问，不必输口令。看到这一页，说明站内的通行口令刚被换过，自动凭证还没跟上；向站长要一句新的填进去即可。</p>
      <form class="ai-gate-form" id="ai-gate-form" novalidate>
        <label for="ai-pass">口令<input id="ai-pass" type="password" autocomplete="current-password" placeholder="输入口令"></label>
        <button class="button primary" type="submit">进入 →</button>
      </form>
      <p class="ai-state" id="ai-gate-state" aria-live="polite"></p>
      <p class="micro-note">口令只发给本站服务换一次调用，不写进网址、不下发到别的地方。输错太多次会被临时锁住，等几分钟再试。</p>
      </div>`;
  }

  /* 场景提示：同一个模型，在详批页、带练页、学堂页要用不同的口径说话。
     不带这一段，它会一律按「批这张盘」来答，在带练页就会把答案直接说完，等于替他写作业。 */
  function ctxPrompt() {
    const x = S.ctx;
    if (!x) return '';
    if (x.mode === 'work') {
      const list = (x.steps || []).map((s, i) => i + 1 + '.' + s).join('、');
      return (
        '\n\n【当前场景：批盘带练】用户正在「批盘带练」页，对着这张盘做十二步作业' +
        (list ? '，十二步依次是：' + list : '') +
        '。回答口径：①先判断他写的那一段合格在哪里、不合格在哪里，指到具体缺的要素；②再给一句可以直接抄下来的写法；' +
        '③他还没写就只给"该写哪几项"，不要替他把十二步全写完；④他问的是哪一步没听清时先反问一句，不要假定。' +
        '不要跳步，也不要把十二步整体重讲一遍。' +
        (x.progress ? '\n他已经填下的作业原文如下（可能不完整）：\n' + x.progress : '\n他目前还没有填写任何一步。')
      );
    }
    if (x.mode === 'learn') {
      return (
        '\n\n【当前场景：子平学堂】用户正在读第 ' + x.n + ' 讲《' + x.title + '》' +
        (x.points ? '，本讲要点：' + x.points : '') +
        '。回答口径：①先复述本讲对这个概念的定义，不要换成别的门派的说法；②再说它在这张盘上具体落在哪一柱哪个字；' +
        '③引用古籍要标书名，记不清就说不确定，不要编原文；④课程之外的说法可以讲，但要先标明"另一派"，不能用它否定本讲。' +
        '他若问的是这一讲的作业或小测，就按本讲标准讲，不要超纲。'
      );
    }
    return '';
  }

  /* ---------- 对话线程 ----------
     一段对话属于一张盘：换盘就换线程，同一张盘刷新页面还能接着聊。
     存 localStorage，只存文字，不上传。 */
  function threadKey(c) {
    if (!c) return '';
    return [c.pillars.join(''), c.input.gender, c.input.name || '', c.civil || '', ctxKey()].join('|');
  }
  /* 同一张盘在不同页面各留一段对话：带练页问的是「这一步怎么写」，
     学堂页问的是「这一讲怎么理解」，混在一起会互相带偏。 */
  function ctxKey() {
    const x = S.ctx;
    if (!x) return '';
    return x.mode + ':' + (x.id || '');
  }
  function loadThread(c) {
    if (!c) return [];
    try {
      const raw = JSON.parse(localStorage.getItem(THREAD_KEY) || 'null');
      if (raw && raw.key === threadKey(c) && Array.isArray(raw.msgs)) {
        return raw.msgs.filter((m) => m && typeof m.content === 'string' && m.content.trim());
      }
    } catch {}
    return [];
  }
  function saveThread() {
    if (!S.chart) return;
    try {
      localStorage.setItem(THREAD_KEY, JSON.stringify({ key: threadKey(S.chart), msgs: S.msgs.slice(-24), at: Date.now() }));
    } catch {}
  }

  /* 极简排版：只认小标题、列表、粗体、行内代码。先转义再上标记，避免注入。 */
  function inline(s) {
    return s.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  }
  function md(text) {
    const lines = esc(String(text || '')).replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    const isH = (l) => /^#{1,4}\s+/.test(l);
    const isU = (l) => /^\s*[-*•]\s+/.test(l);
    const isO = (l) => /^\s*\d+[.、)]\s+/.test(l);
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i++;
        continue;
      }
      let m;
      if ((m = line.match(/^#{1,4}\s+(.*)$/))) {
        out.push('<h4>' + inline(m[1]) + '</h4>');
        i++;
        continue;
      }
      if (isU(line)) {
        const items = [];
        while (i < lines.length && isU(lines[i])) items.push('<li>' + inline(lines[i++].replace(/^\s*[-*•]\s+/, '')) + '</li>');
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }
      if (isO(line)) {
        const items = [];
        while (i < lines.length && isO(lines[i])) items.push('<li>' + inline(lines[i++].replace(/^\s*\d+[.、)]\s+/, '')) + '</li>');
        out.push('<ol>' + items.join('') + '</ol>');
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !isH(lines[i]) && !isU(lines[i]) && !isO(lines[i])) para.push(lines[i++]);
      out.push('<p>' + inline(para.join('<br>')) + '</p>');
    }
    return out.join('');
  }

  /* 推理型模型会先吐 reasoning_content 再吐正文。
     思考阶段给一句进度，正文到了就把思考收进可展开的块里，不占版面。 */
  function bubbleBody(m) {
    if (m.role === 'user') return esc(m.content).replace(/\n/g, '<br>');
    if (!m.content && m.live) {
      return m.reason
        ? `<span class="ai-thinking">正在推理… 已 ${m.reason.length} 字</span>`
        : '<span class="ai-typing"><i></i><i></i><i></i></span>';
    }
    const think =
      m.reason && m.reason.trim()
        ? `<details class="ai-reason"><summary>思考过程 · ${m.reason.length} 字</summary><div class="ai-reason-body">${esc(m.reason).replace(/\n/g, '<br>')}</div></details>`
        : '';
    if (!m.content) return think || '<span class="ai-typing"><i></i><i></i><i></i></span>';
    return think + md(m.content);
  }

  function bubbleHTML(m, i) {
    const isUser = m.role === 'user';
    // 回答下面挂「复制」「重新生成」，与常见对话式 AI 一致；用户自己的提问不挂
    const acts =
      !isUser && !m.live && m.content
        ? `<div class="ai-acts"><button type="button" class="ai-act" data-ai-copy="${i}">复制</button>${
            i === S.msgs.length - 1 && !S.busy ? `<button type="button" class="ai-act" data-ai-retry="${i}">重新生成</button>` : ''
          }</div>`
        : '';
    return `<div class="ai-msg ${isUser ? 'user' : 'bot'}" data-i="${i}"${m.live ? ' data-live' : ''}><span class="ai-who">${isUser ? '你' : 'AI'}</span><div class="ai-bubble${m.bad ? ' bad' : ''}">${bubbleBody(m)}</div>${acts}</div>`;
  }

  const CHIPS = [
    { label: '先整盘批一遍', q: '请按这张盘先给一段完整批盘：身强身弱与依据、喜用忌神、格局层次、性格与六亲、事业财运婚恋、当前大运与未来三年的关键点；最后指出你最不确定的两处。' },
    { label: '事业与财运', q: '按这张盘，事业适合什么类型的工作？财运的节奏和风险点在哪里？请指回具体哪一柱、哪一个字。' },
    { label: '婚恋与六亲', q: '按这张盘看婚恋：配偶星与夫妻宫的状态、容易遇到什么类型的人、要注意什么；再说与父母兄弟的缘分厚薄。' },
    { label: '今年与明年', q: '这张盘在今年和明年，哪几件事值得留意？请按流年干支说清是助力还是阻力，并给出可以验证的观察点。' },
    { label: '最不确定的地方', q: '这张盘里你觉得判读最不确定的是哪两处？为什么不确定？还需要补什么信息才能定下来？' },
  ];
  /* 带练页问的是「这一步怎么写」，学堂页问的是「这一讲怎么理解」，
     用批盘的现成问题会把它带成"直接给答案"，那就把练习做废了。 */
  const CHIPS_WORK = [
    { label: '这一步该写哪几项', q: '我正在做这一步作业，不确定该写哪几项。请按合格标准列出必须写到的要素，先不要直接给我答案。' },
    { label: '我写的有哪些毛病', q: '请看我这一步写下的判断，指出合格在哪里、不合格在哪里，并给一句可以照着写的范例。' },
    { label: '这一步常见错法', q: '这一步最容易错在哪里？请用我这张盘举一个具体的错法例子，再说怎么避免。' },
    { label: '这一步不能回答什么', q: '按方法边界，这一步不能回答什么问题？为什么不能？' },
  ];
  const CHIPS_LEARN = [
    { label: '这一讲的核心定义', q: '用三句话说清本讲的核心定义，并指出最容易和它混淆的另一个概念。' },
    { label: '在这张盘上怎么用', q: '本讲的方法落到我这张盘上，具体该看哪一柱、哪一个字？请逐一指出来。' },
    { label: '原文依据在哪', q: '本讲的依据出自哪几部古籍？请标出书名，记不清就直说记不清，不要编原文。' },
    { label: '出一道练习题', q: '按本讲内容，给我出一道可以用这张盘做的练习题，先不要给答案。' },
  ];
  const chipList = () => (S.ctx && S.ctx.mode === 'work' ? CHIPS_WORK : S.ctx && S.ctx.mode === 'learn' ? CHIPS_LEARN : CHIPS);

  function threadHTML() {
    if (!S.msgs.length) {
      const mode = S.ctx && S.ctx.mode;
      const empty =
        mode === 'work'
          ? [
              '把你这一步写下的判断贴进来，或者说清卡在哪。',
              '它会指出合格标准差在哪个要素上，再给一句可以照着写的范例；但不会替你把作业写完。',
            ]
          : mode === 'learn'
            ? [
                '这一讲讲不通的地方，直接问。',
                '它按本讲的讲法解释，也会指出这个概念在这张盘上落在哪一柱；记不清的原文它会说记不清，不会编。',
              ]
            : [
                '这张盘的基本判读在「八字详批」里已经有了。这里是往下追问的地方——可以连着问，它记得住前面说过的话。',
                '问什么都行：为什么是身弱、2027 年换工作合不合适、官杀重对我意味着什么。也可以直接点下面的现成问题。',
              ];
      return `<div class="ai-empty"><span class="ai-empty-tag">开始一段对话</span>
        <p>${empty[0]}</p>
        <p class="ai-empty-sub">${empty[1]}</p></div>`;
    }
    return S.msgs.map(bubbleHTML).join('');
  }

  function renderThread(scroll) {
    const el = document.getElementById('ai-thread');
    if (!el) return;
    el.innerHTML = threadHTML();
    if (scroll !== false) el.scrollTop = el.scrollHeight;
  }
  function paintLive(full, reason) {
    const el = document.querySelector('#ai-thread [data-live] .ai-bubble');
    if (el) el.innerHTML = bubbleBody({ role: 'assistant', content: full, reason, live: true });
    const th = document.getElementById('ai-thread');
    if (th) th.scrollTop = th.scrollHeight;
  }

  function setBusy(on) {
    S.busy = on;
    const btn = document.querySelector('[data-ai-send]') || document.querySelector('[data-ai-stop]');
    if (!btn) return;
    btn.disabled = false;
    btn.textContent = on ? '停止' : '发送';
    if (on) {
      btn.setAttribute('data-ai-stop', '');
      btn.removeAttribute('data-ai-send');
      btn.classList.remove('primary');
    } else {
      btn.setAttribute('data-ai-send', '');
      btn.removeAttribute('data-ai-stop');
      btn.classList.add('primary');
    }
  }

  /* 一轮问答：把历史整段发过去；服务端只认短 id 与白名单字段 */
  async function send(text) {
    if (S.busy) return;
    const chart = S.chart;
    const q = String(text || '').trim();
    if (!q) return;
    if (!canAsk(chart)) {
      status('先起一张盘', 'bad');
      return;
    }
    if (!hosted()) {
      status('本站的 AI 还没接上（服务端缺少模型配置）', 'bad');
      return;
    }
    S.msgs.push({ role: 'user', content: q });
    S.msgs.push({ role: 'assistant', content: '', live: true });
    // 发出即清空：输入框、草稿、行高一起复位。草稿不清空的话，之后任何一次重绘都会把
    // 已经发出去的问题重新填回输入框，看起来像“AI 答完了提示词还在”。
    const box = document.getElementById('ai-input');
    if (box) {
      box.value = '';
      box.style.height = 'auto';
    }
    S.draft = '';
    saveThread();
    renderThread();
    setBusy(true);
    status('思考中…');
    const hist = S.msgs.slice(0, -1).filter((m) => m.content).slice(-16);
    const chartPart = chart
      ? '\n\n【本张命盘的结构数据】\n' + brief(chart)
      : '\n\n【本张命盘的结构数据】用户当前没有排盘，只讨论课程概念本身；不要引用或编造任何具体命盘，需要落到盘面时提醒他先去排盘。';
    const messages = [{ role: 'system', content: SYSTEM + ctxPrompt() + chartPart }, ...hist];
    const ctrl = new AbortController();
    S.ctrl = ctrl;
    const live = S.msgs[S.msgs.length - 1];
    try {
      await callHosted(
        messages,
        (full, reason) => {
          live.content = full;
          if (reason) live.reason = reason;
          paintLive(full, reason);
        },
        currentProvider(),
        ctrl.signal
      );
      live.live = false;
      if (!live.content.trim()) {
        live.content = '（模型没有返回内容，可能被上游截断了，再发一次试试。）';
        live.bad = true;
      }
      status('');
    } catch (err) {
      const aborted = err && (err.name === 'AbortError' || /abort/i.test(err.message || ''));
      live.live = false;
      if (aborted) {
        if (!live.content.trim()) live.content = '（已停止）';
        status('已停止', '');
      } else {
        live.content = (live.content ? live.content + '\n\n' : '') + '⚠ ' + (err.message || '请求失败');
        live.bad = true;
        status('失败：' + (err.message || ''), 'bad');
      }
    } finally {
      S.ctrl = null;
      setBusy(false);
      saveThread();
      renderThread();
      const ta = document.getElementById('ai-input');
      if (ta && !locked()) ta.focus();
    }
  }

  /* 没有盘时：详批/带练页不能问，但学堂页问的是概念，不该被盘卡住 */
  function canAsk(c) {
    return Boolean(c || (S.ctx && S.ctx.mode === 'learn'));
  }

  function chatInner(c) {
    if (!hosted()) {
      if (useRemote) {
        return `<p class="ai-lead" id="ai-lead">这一页是静态镜像（如 GitHub Pages），本身没有服务端，AI 需要转发到线上版本；刚才转发没连上。</p>
        <p class="ai-state" id="ai-status" aria-live="polite">可以直接打开下面带服务端的版本，功能完全一样。</p>
        <div class="ai-fallback">
          <a class="button primary" href="${REMOTE_AI.home}" target="_blank" rel="noopener">打开电脑版（带 AI）</a>
          <a class="button" href="${REMOTE_AI.mobile}" target="_blank" rel="noopener">手机版</a>
        </div>`;
      }
      return `<p class="ai-lead" id="ai-lead">本站的 AI 还没接上。等服务端在 ai.config.json 里配好模型，这里就能直接提问。</p>
      <p class="ai-state" id="ai-status" aria-live="polite">${S.status && S.status.hosted === false ? '页面没有后端服务。' : ''}</p>`;
    }
    const mode = S.ctx && S.ctx.mode;
    const lead = c
      ? mode === 'work'
        ? '模型读的是<b>这张盘的结构数据</b>和你在这一步写下的作业。它不会替你把作业写完，只会指出缺什么、该怎么补。'
        : mode === 'learn'
          ? '模型读的是<b>这一讲的要点</b>，有盘时也会读盘。它按本讲口径讲，不换门派。'
          : '模型已经接好，密钥留在服务端，不会下发到浏览器。请求只带<b>这张盘的结构数据</b>（四柱、藏干、分数、喜忌、大运），不带你的浏览记录。'
      : mode === 'learn'
        ? '还没排盘也能问：这一页只讨论<b>本讲的概念与方法</b>，不涉及任何具体命盘。想看自己的盘，先去排盘页起一张。'
        : '模型已经接好，但还没有命盘可读。先去排盘页起一张，再回来提问。';
    return `<p class="ai-lead" id="ai-lead">${lead}</p>
    <p class="ai-state" id="ai-status" aria-live="polite"></p>
    ${modelRowHTML()}
    <div class="ai-chat">
      <div class="ai-thread" id="ai-thread" role="log" aria-live="polite">${threadHTML()}</div>
      <div class="ai-chips" id="ai-chips">${chipList().map(
        (x, i) => `<button type="button" class="ai-chip" data-ai-chip="${i}">${esc(x.label)}</button>`
      ).join('')}</div>
      <div class="ai-compose">
        <label class="ai-sr" for="ai-input">想问什么</label>
        <textarea id="ai-input" rows="2" placeholder="${
          mode === 'work' ? '比如：第五步我写「偏弱，用印」，缺了什么？'
            : mode === 'learn' ? '比如：食神和伤官在这一讲里怎么区分？'
              : '接着问：这张盘我 2027 年换工作合适吗？'
        }">${esc(S.draft || '')}</textarea>
        <div class="ai-compose-act">
          <span class="ai-compose-hint">Enter 发送 · Shift + Enter 换行</span>
          <span class="micro-note" id="ai-quota">${quotaLine()}</span>
          <button class="button small" data-ai-clear>清空</button>
          <button class="button primary" data-ai-send ${canAsk(c) ? '' : 'disabled'}>${S.msgs.length ? '发送' : '开始对话'}</button>
        </div>
      </div>
    </div>
    <p class="micro-note">AI 的输出可能与本站判读不一致——不一致时以可复核的盘面事实为准。命理只作参考，不替代医疗、法律、投资建议。</p>`;
  }

  function bodyInner(c) {
    const st = lockState();
    if (st === 'checking') return '<p class="ai-thinking">正在检查这台设备有没有通行口令…</p>';
    if (st === 'locked') return gateInner();
    return chatInner(c);
  }

  function maybeOpenNew(c) {
    if (!c) return;
    const k = threadKey(c);
    if (k !== S.tk) {
      S.tk = k;
      S.msgs = loadThread(c);
    }
  }

  function panelHTML(c, ctx) {
    /* ctx 决定这段对话挂在哪一页：{mode:'work', steps, progress} / {mode:'learn', id, n, title, points} */
    S.ctx = ctx || null;
    if (!S.status) probe();
    maybeOpenNew(c);
    S.painted = lockState();
    S.paintedHosted = hosted();
    const title = S.ctx && S.ctx.mode === 'work' ? '这一步怎么写，问它' : S.ctx && S.ctx.mode === 'learn' ? '这一讲不懂，问它' : '对着这张盘提问';
    return `<section class="card ai-card" id="ai-panel"><div class="card-head"><h2 class="card-title">${title}</h2><span class="card-kicker" id="ai-mode">${modeBadge()}</span></div><div class="ai-body" id="ai-body">${bodyInner(c)}</div></section>`;
  }

  /* 探测结果回来后只改状态相关的几处，不动输入框内容。
     详批页只有入口卡、没有对话框，所以不能因为找不到 #ai-panel 就整段跳过。 */
  function paint() {
    const mode = document.getElementById('ai-mode');
    if (mode) mode.innerHTML = modeBadge();
    const hint = document.getElementById('ai-entry-hint');
    if (hint) hint.textContent = entryHint();
    const card = document.getElementById('ai-panel');
    if (!card) return;
    // 门禁或「有没有接上模型」一变，整块身子换掉；平时不动，免得吞掉已输入的问题
    if (lockState() !== S.painted || hosted() !== S.paintedHosted) {
      S.painted = lockState();
      S.paintedHosted = hosted();
      const body = document.getElementById('ai-body');
      if (body) body.innerHTML = bodyInner(S.chart);
      return;
    }
    const q = document.getElementById('ai-quota');
    if (q) q.innerHTML = quotaLine();
    const row = document.getElementById('ai-model-row');
    if (row) row.innerHTML = modelRowInner();
  }

  function gateSay(msg, tone) {
    const el = document.getElementById('ai-gate-state');
    if (!el) return;
    el.textContent = msg;
    el.className = 'ai-state' + (msg ? ' on' : '') + (tone === 'bad' ? ' bad' : '') + (tone === 'ok' ? ' ok' : '');
  }

  async function unlock() {
    const input = document.getElementById('ai-pass');
    const pass = (input && input.value.trim()) || '';
    if (!pass) {
      gateSay('先输入口令', 'bad');
      if (input) input.focus();
      return;
    }
    const btn = document.querySelector('#ai-gate-form button');
    if (btn) btn.disabled = true;
    gateSay('正在核对…');
    try {
      localStorage.setItem(TOKEN_KEY, pass);
    } catch {}
    const ok = await verify();
    if (btn) btn.disabled = false;
    if (ok) {
      S.painted = null;
      paint();
      const ta = document.getElementById('ai-input');
      if (ta) ta.focus();
      return;
    }
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
    gateSay(S.verifyNote || '口令不对。', 'bad');
    if (input) {
      input.value = '';
      input.focus();
    }
  }

  /* ---------- 请求 ---------- */
  function parseStream(res, onChunk) {
    if (!res.body || !onChunk) {
      return res.json().then((j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let full = '';
    let reason = '';
    return (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n');
        buf = parts.pop();
        for (const line of parts) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const payload = t.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const j = JSON.parse(payload);
            if (j.error) throw new Error(typeof j.error === 'string' ? j.error : '上游报错');
            const d = (j.choices && j.choices[0] && j.choices[0].delta) || {};
            if (d && d.content) full += d.content;
            if (d && d.reasoning_content) reason += d.reasoning_content;
            if (d && (d.content || d.reasoning_content)) onChunk(full, reason);
          } catch (err) {
            if (err && err.message && err.message !== 'Unexpected end of JSON input') throw err;
          }
        }
      }
      return full;
    })();
  }

  async function callHosted(messages, onChunk, provider, signal) {
    const res = await fetch(apiURL('/api/ai/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token() ? { 'X-Ziping-Token': token() } : {}) },
      // 只发模型短 id：模型名、密钥、温度都由服务端决定
      body: JSON.stringify({ messages, provider: provider || currentProvider() }),
      signal,
    });
    if (!res.ok) {
      let msg = 'HTTP ' + res.status;
      try {
        const j = await res.json();
        msg = j.error || msg;
        if (j.code === 'need-token') msg += '（口令不对或已更换，需重新输入）';
      } catch {}
      if (res.status === 401) {
        // 口令被换了或输错了：忘掉本机这一份，退回门禁重输
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch {}
        S.verified = false;
        S.painted = null;
        paint();
      }
      throw new Error(msg);
    }
    return parseStream(res, onChunk);
  }

  function status(msg, tone) {
    const el = document.getElementById('ai-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'ai-state' + (msg ? ' on' : '') + (tone === 'bad' ? ' bad' : '') + (tone === 'ok' ? ' ok' : '');
  }

  function bind(c) {
    S.chart = c || S.chart;
    probe();
    if (S.bound) return;
    S.bound = true;
    document.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-ai-send],[data-ai-stop],[data-ai-clear],[data-ai-model],[data-ai-chip],[data-ai-copy],[data-ai-retry]');
      if (!t) return;

      if (t.dataset.aiCopy !== undefined) {
        const m = S.msgs[Number(t.dataset.aiCopy)];
        if (!m || !m.content) return;
        const done = () => {
          t.textContent = '已复制';
          setTimeout(() => (t.textContent = '复制'), 1400);
        };
        const fallback = () => {
          const ta = document.createElement('textarea');
          ta.value = m.content;
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand('copy');
            done();
          } catch {}
          ta.remove();
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(m.content).then(done, fallback);
        } else {
          fallback();
        }
        return;
      }
      if (t.dataset.aiRetry !== undefined) {
        if (S.busy) return;
        // 回退到这条回答对应的提问之前，再原样重发一次
        let j = Number(t.dataset.aiRetry);
        while (j > 0 && S.msgs[j].role !== 'user') j--;
        const q = (S.msgs[j] && S.msgs[j].content) || '';
        if (!q) return;
        S.msgs = S.msgs.slice(0, j);
        saveThread();
        renderThread(false);
        send(q);
        return;
      }

      if (t.dataset.aiModel) {
        write({ ...read(), provider: t.dataset.aiModel });
        document.querySelectorAll('[data-ai-model]').forEach((b) => {
          const on = b.dataset.aiModel === t.dataset.aiModel;
          b.classList.toggle('selected', on);
          b.setAttribute('aria-pressed', on);
        });
        const badge = document.getElementById('ai-mode');
        if (badge) badge.innerHTML = modeBadge();
        return;
      }

      if (t.hasAttribute('data-ai-clear')) {
        if (S.busy) return;
        S.msgs = [];
        S.draft = '';
        saveThread();
        renderThread(false);
        const ta = document.getElementById('ai-input');
        if (ta) {
          ta.value = '';
          ta.style.height = 'auto';
          ta.focus({ preventScroll: true });
        }
        const btn = document.querySelector('[data-ai-send]');
        if (btn) btn.textContent = '开始对话';
        status('已清空这段对话', '');
        return;
      }
      if (t.dataset.aiChip !== undefined) {
        const chip = chipList()[Number(t.dataset.aiChip)];
        if (!chip) return;
        const ta = document.getElementById('ai-input');
        if (ta) ta.value = chip.q;
        send(chip.q);
        return;
      }
      if (t.hasAttribute('data-ai-stop')) {
        if (S.ctrl) S.ctrl.abort();
        return;
      }
      if (t.hasAttribute('data-ai-send')) {
        if (S.busy) return;
        const input = document.getElementById('ai-input');
        const q = (input && input.value.trim()) || '';
        if (!q) {
          if (input) input.focus();
          status('先写一句想问的，或点下面的现成问题', '');
          return;
        }
        if (input) input.value = '';
        await send(q);
      }
    });
    document.addEventListener('submit', (e) => {
      if (e.target && e.target.id === 'ai-gate-form') {
        e.preventDefault();
        unlock();
      }
    });
    // 输入框：Enter 直接发（输入法组合中不拦），Shift+Enter 换行，随内容长高
    const grow = (ta) => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 180) + 'px';
    };
    document.addEventListener('input', (e) => {
      const ta = e.target;
      if (!ta || ta.id !== 'ai-input') return;
      S.draft = ta.value;
      grow(ta);
    });
    document.addEventListener('keydown', (e) => {
      const ta = e.target;
      if (!ta || ta.id !== 'ai-input') return;
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      const q = ta.value.trim();
      if (!q || S.busy) return;
      ta.value = '';
      S.draft = '';
      grow(ta);
      send(q);
    });
  }

  root.ZipingAI = { panelHTML, entryHTML, bind, brief, read, probe, verify, unlock, send, status: () => S.status };
})(typeof window !== 'undefined' ? window : globalThis);
