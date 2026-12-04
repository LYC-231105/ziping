'use strict';
/* 本站资料检索（给 AI 用）。
   目的：让托管模型回答时和站内课程、术语、命例的口径一致，而不是凭它自己的通用知识。
   做法：启动时把 content.js / academy*.js / lessons-deep.js / cases*.js / tables.js
        里的文本切成小块，建字符双字索引；提问时按问题关键词取回最相关的几块，
        拼进 system 提示。纯本地、无外部依赖、不上传任何东西。

   注意：这里只做「检索」，不做「训练」。模型的权重不会被改动，
        它每次回答时多看到几段本站原文而已。 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE_FILES = [
  'vendor/lunar.js',
  'content.js',
  'academy.js',
  'academy-advanced.js',
  'lessons-deep.js',
  'lessons-order.js',
  'cases-deep.js',
  'cases-more.js',
  'case-map.js',
  'tables.js',
];

const STOP = new Set(('什么 怎么 怎样 如何 为什 么样 可以 是否 这个 那个 就是 不是 有没有 一下 请问 帮我 看看 说说 讲讲 关于 以及 还有 但是 因为 所以 如果 那么 这样 那样 一些 这些 那些 我们 你们 他们 自己 时候 一个 两个 多少 哪些 哪个 应该 需要 能不能 会不会 对不对 简单 详细 具体 解释 说明').split(' '));

const MAX_BLOCK = 1400;  // 单块字符数，超过截断
const MIN_BLOCK = 24;    // 太短的碎片不要

let state = null;        // { blocks, index, builtAt, ms }

/* ---------- 1. 在沙箱里跑一遍前端资料脚本，拿到 ZIPING_CONTENT ---------- */
function loadContent(root) {
  const sandbox = { console: { log() {}, warn() {}, error() {}, info() {} } };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = {
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    body: {},
  };
  vm.createContext(sandbox);
  for (const f of SOURCE_FILES) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) continue;
    try {
      vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f, timeout: 8000 });
    } catch (err) {
      // 单个文件失败不影响其余资料
    }
  }
  return sandbox.ZIPING_CONTENT || {};
}

/* ---------- 2. 切块 ---------- */
function tidy(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
}

function buildBlocks(C) {
  const blocks = [];
  const seen = new Set();
  const push = (kind, title, text, tags) => {
    const t = tidy(text);
    if (t.length < MIN_BLOCK) return;
    const key = kind + '|' + title + '|' + t.slice(0, 40);
    if (seen.has(key)) return;
    seen.add(key);
    blocks.push({ kind, title: tidy(title).slice(0, 60), text: t.slice(0, MAX_BLOCK), tags: tidy(tags).slice(0, 120) });
  };

  // 一课一块：课程本身的段落都很短，拆开检索只会拿回 30 字的碎片，
  // 合起来才有完整的论证，模型也才用得上。
  (C.lessons || []).forEach((l) => {
    if (!l || !l.title) return;
    const base = `${l.id || ''} ${l.title}`.trim();
    const tag = `${l.id || ''} ${l.title} ${l.deep_heading || ''}`;
    const parts = [l.body, l.objective ? '目标：' + l.objective : '']
      .concat(l.paragraphs || [])
      .concat([l.example ? '例：' + (typeof l.example === 'string' ? l.example : JSON.stringify(l.example)) : ''])
      .concat((l.steps || []).map((x, i) => `步骤${i + 1}：` + (typeof x === 'string' ? x : JSON.stringify(x))))
      .concat([l.practice ? '练习：' + l.practice : ''])
      .concat([Array.isArray(l.pass_criteria) ? '合格标准：' + l.pass_criteria.join('；') : '']);
    push('课程', base, parts.filter(Boolean).join(' '), tag);
  });

  (C.glossary || []).forEach((g) => {
    if (!g || !g.term) return;
    push('术语', g.term, g.definition, `${g.term} ${g.group || ''}`);
  });

  (C.teachingCases || []).forEach((c) => {
    if (!c || !c.name) return;
    const tag = `${c.name} ${(c.tags || []).join(' ')} ${c.kind || ''}`;
    const text = [c.reading, c.chain ? '推演链：' + c.chain : ''].filter(Boolean).join(' ');
    push('命例', c.name, text, tag);
  });

  (C.research || []).forEach((r, i) => {
    if (!r) return;
    const t = r.title || r.name || '研究说明' + (i + 1);
    const text = [r.summary, r.text, r.body, r.conclusion, r.limits && r.limits.join(' ')].filter(Boolean).join(' ');
    push('研究', t, text, t);
  });

  (C.genderChecks || []).forEach((g, i) => {
    if (!g) return;
    const q = g.question || '';
    const text = [q, g.answer ? '答：' + g.answer : '', g.explanation || ''].filter(Boolean).join(' ');
    push('男女命', (g.lesson ? g.lesson + ' ' : '') + (q.slice(0, 20) || '男女命差异' + (i + 1)), text, '男女命 乾坤 ' + (g.lesson || ''));
  });

  return blocks;
}

/* ---------- 3. 双字索引 ---------- */
function grams(s) {
  const t = String(s || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
  const out = new Set();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    if (!STOP.has(g)) out.add(g);
  }
  if (t.length === 1) out.add(t);
  return out;
}

function buildIndex(blocks) {
  const index = new Map();
  blocks.forEach((b, i) => {
    const text = b.title + ' ' + b.tags + ' ' + b.text;
    grams(text).forEach((g) => {
      let arr = index.get(g);
      if (!arr) index.set(g, (arr = []));
      arr.push(i);
    });
  });
  return index;
}

/* ---------- 4. 构建（幂等，只做一次） ---------- */
function ensure(root) {
  if (state) return state;
  const t0 = Date.now();
  const C = loadContent(root);
  const blocks = buildBlocks(C);
  const index = buildIndex(blocks);
  state = { blocks, index, ms: Date.now() - t0, builtAt: new Date().toISOString() };
  return state;
}

/* ---------- 5. 检索 ---------- */
function search(root, query, top = 6, maxChars = 3000) {
  const s = ensure(root);
  if (!s.blocks.length) return [];
  const qg = grams(query);
  if (!qg.size) return [];
  const KIND_W = { 术语: 1.25, 课程: 1.15, 研究: 1.05, 命例: 1, 男女命: 1 };
  const score = new Map();
  qg.forEach((g) => {
    const arr = s.index.get(g);
    if (!arr) return;
    // 常见字（出现在很多块里）权重低：简化的 idf
    const w = 1 / Math.log(2 + arr.length);
    arr.forEach((i) => {
      const blk = s.blocks[i];
      // 标题命中比正文命中更能说明主题
      const titleHit = (blk.title + ' ' + blk.tags).includes(g) ? 2.2 : 1;
      score.set(i, (score.get(i) || 0) + w * titleHit * (KIND_W[blk.kind] || 1));
    });
  });
  if (!score.size) return [];
  const ranked = [...score.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top * 3)
    .map(([i, sc]) => ({ ...s.blocks[i], score: Math.round(sc * 100) / 100 }));

  // 去重（同标题只留最靠前的一条），再按字数截断
  const out = [];
  let used = 0;
  const titles = new Set();
  for (const r of ranked) {
    if (titles.has(r.title)) continue;
    if (used + r.text.length > maxChars) continue;
    titles.add(r.title);
    out.push(r);
    used += r.text.length;
    if (out.length >= top) break;
  }
  return out;
}

function stats(root) {
  const s = ensure(root);
  return { blocks: s.blocks.length, grams: s.index.size, buildMs: s.ms, builtAt: s.builtAt };
}

module.exports = { search, stats, ensure };
