/**
 * Regression checks for the public Gemini assistant's free-tier budget.
 * These checks intentionally pin the UI and Worker limits that prevent a single
 * broad question from sending the full WikiNB corpus or requesting a long answer.
 *
 * Run: node scripts/test-gemini-budget.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { billableTokens, siteTokensToday } from '../worker/llm.js';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import workerHandler from '../worker/index.js';

const [
  workerSource,
  chatPolicy,
  wrangler,
  page,
  guestClient,
  zhText,
  enText,
  sourcesText,
  wikiIndex,
  softwareProfile,
  projectOverview,
  workWithKaine,
] = await Promise.all([
  readFile(new URL('../worker/index.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/chat-policy.js', import.meta.url), 'utf8'),
  readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/gemini.astro', import.meta.url), 'utf8'),
  readFile(new URL('../src/scripts/guest-gemini-client.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/locales/zh-TW.json', import.meta.url), 'utf8'),
  readFile(new URL('../src/locales/en.json', import.meta.url), 'utf8'),
  readFile(new URL('../config/project-knowledge-sources.json', import.meta.url), 'utf8'),
  readFile(new URL('../wiki/index.md', import.meta.url), 'utf8'),
  readFile(new URL('../wiki/AboutMe/02-software-development.md', import.meta.url), 'utf8'),
  readFile(new URL('../wiki/Projects/project-overview.md', import.meta.url), 'utf8'),
  readFile(new URL('../wiki/AboutMe/work-with-kaine.md', import.meta.url), 'utf8'),
]);

const worker = workerSource + '\n' + await readFile(new URL('../worker/visitor-policy.js', import.meta.url), 'utf8');
const catalog = await readFile(new URL('../worker/wiki-catalog.js', import.meta.url), 'utf8');
const zh = JSON.parse(zhText);
const en = JSON.parse(enText);
const sources = JSON.parse(sourcesText);

assert.match(worker, /function buildRelevantCorpus\(pages, question, maxChars = 9000, intent = visitorIntent\(question\), preferredSlugs = \[\]\)/);
assert.match(worker, /selected\.length >= 4/);
assert.match(worker, /overview \? 4000 : 2200/);
assert.match(worker, /overview \? 1800 : 1300/);
assert.match(worker, /\.slice\(-4\)/);
assert.doesNotMatch(worker, /maxOutputTokens:/);
assert.match(worker, /thinkingLevel: 'minimal'/);
assert.match(worker, /env\.GEMINI_MODEL \|\| 'gemini-3\.1-flash-lite'/);
assert.match(wrangler, /"GEMINI_MODEL": "gemini-3\.1-flash-lite"/);
assert.match(worker, /const retryable = \[500, 502, 503, 504\]/);
assert.match(worker, /你是介紹 Kaine 的 AI 助理/);
assert.doesNotMatch(worker + zhText + enText, /小迷妹|fangirl/i);
assert.match(worker, /不要冒充 Kaine、不要用第一人稱代替 Kaine 發言/);
assert.match(worker, /可分析可行的合作方法，但所有建議須連回 Kaine 的已知能力/);
assert.match(worker, /語氣自然、客觀且專業/);
assert.match(worker, /const PUBLIC_SAFE_STYLE/);
assert.doesNotMatch(worker, /KAINE_PERSONA_PROMPT|personaPrompt/);
assert.match(worker, /節省免費 API 額度是必要限制/);
assert.match(worker, /完整性優先於字數/);
assert.match(worker, /REPRESENTATIVE_PROJECT_SLUGS/);
assert.match(worker, /BROAD_PROFILE_PRIORITY_SLUGS/);
assert.match(worker, /COLLABORATION_SLUG = 'AboutMe\/work-with-kaine'/);
assert.match(worker, /function asksForCollaboration\(question\)/);
assert.match(chatPolicy, /function ensureCollaborationContact\(/);
assert.match(worker, /ensureCollaborationContact,/);
assert.doesNotMatch(worker, /conciseCollaborationRequested|本次泛用合作詢問格式/);
assert.match(worker, /ryanzhu@kainnne\.com/);
assert.doesNotMatch(worker, /'KCIS\/WikiNB-KCIS'/);
assert.match(worker, /'Learning\/kuse-ai-practical-course'/);
assert.match(catalog, /EXCLUDED_PUBLIC_SLUGS/);
assert.match(catalog, /projects\/products\/musicmatch/);
assert.match(catalog, /projects\/products\/ambient-ai/);
assert.match(catalog, /projects\/machine-learning\/house-price-regression/);
assert.match(catalog, /projects\/creative\/moonbase-contractor/);
assert.match(catalog, /projects\/2026-08-03-zhuxi-reincarnation-renpy/);
assert.match(worker, /只介紹 LumaReader/);
assert.match(worker, /Kaine 主要專案與能力總覽/);
assert.match(worker, /WikiNB 與 GEO 目前沒有自動排程/);
assert.match(worker, /wiki-pages-v10/);
assert.match(worker, /function requestsExpandedDetail\(text\)/);
assert.match(worker, /我要\.\{0,4\}更詳細/);
assert.match(worker, /function retrievalQuestion\(message, history\)/);
assert.match(worker, /function systemPrompt\(corpus, expandedDetailRequested = false, message = ''\)/);
assert.match(worker, /最相關的 1–3 份 WikiNB 文件/);
assert.match(worker, /https:\/\/api\.resend\.com\/emails/);
assert.match(worker, /env\.RESEND_API_KEY/);
assert.match(wrangler, /"EMAIL_FROM": "Kain³e AI <login@auth\.kainnne\.com>"/);
assert.doesNotMatch(worker, /cloudflare-smtp|env\.SMTP_/);
assert.doesNotMatch(wrangler, /SMTP_|chaos60649@gmail\.com/);
assert.match(worker, /systemPrompt\(corpus, expandedDetailRequested, message\)/);
assert.match(worker, /url\.pathname === '\/api\/guest-ai\/continue'/);
assert.match(worker, /ON CONFLICT\(rate_key\) DO UPDATE SET count = rate_limits\.count \+ 1/);
assert.match(worker, /kind: 'out_of_scope'/);
assert.match(worker, /conversationEnded/);
assert.match(worker, /ANONYMOUS_USAGE_IDENTITY = '__anonymous_shared__'/);
assert.match(worker, /const history = Array\.isArray\(body\.history\) \? body\.history : \[\]/);
assert.match(chatPolicy, /isKaineScopeQuestion/);
assert.match(chatPolicy, /outOfScopeMessage/);
assert.match(chatPolicy, /PROJECT_DISCUSSION/);
assert.match(chatPolicy, /OPEN_ENDED_EXTENSION/);
assert.match(chatPolicy, /模糊問題交給 Gemini 依公開 WikiNB 與系統規則判斷/);
assert.match(guestClient, /askGuestGeminiAnonymous\(\{ message, history, originalMessage = message \}\)/);
assert.match(page, /askGuestGeminiAnonymous\(\{ message: requestMessage, history, originalMessage: message \}\)/);
assert.match(worker, /不要因為問題沒有命中特定專案名稱或固定關鍵字就拒答/);

const retiredSourceIds = new Set([
  'musicmatch',
  'house-price-regression',
  'ambient-ai',
  'moonbase-contractor',
]);
assert.equal(sources.sources.some((source) => retiredSourceIds.has(source.id)), false);
for (const slug of ['AboutMe/current-focus', 'Projects/Products/zwy-tech', 'Projects/Products/airlock', 'Projects/Products/zwy-compute-platform', 'Projects/Workflow/loop-engineering']) {
  assert.ok(wikiIndex.includes(`[[${slug}]]`), `Current profile index includes ${slug}`);
}
assert.doesNotMatch(wikiIndex, /MusicMatch|house-price-regression|ambient-ai|moonbase|朱璽轉生/);
assert.match(softwareProfile, /共同創辦人暨產品長/);
assert.match(softwareProfile, /LumaReader/);
assert.match(projectOverview, /\*\*康橋 AI 導入\*\*/);
assert.match(projectOverview, /\*\*Kuse AI 教育訓練\*\*/);
assert.match(projectOverview, /## 完整產品能力/);
assert.match(projectOverview, /\*\*CodexRules／agents CLI\*\*/);
assert.match(projectOverview, /\*\*LumaReader\*\*/);
assert.match(projectOverview, /\*\*音樂能力\*\*/);
assert.match(wikiIndex, /\[\[AboutMe\/work-with-kaine\]\]/);
assert.match(workWithKaine, /Kainnne Studio/);
assert.match(workWithKaine, /MusicMatch/);
assert.match(workWithKaine, /哲威揚科技（ZWY TECH）共同創辦人暨產品長/);
assert.match(workWithKaine, /zheweiyang1999@gmail\.com/);
assert.match(workWithKaine, /早期合作構想/);
assert.match(workWithKaine, /ryanzhu@kainnne\.com/);

assert.match(page, /maxlength="1200"/);
assert.doesNotMatch(page, /ANONYMOUS_QUESTION_LIMIT|anonymousQuestionsUsed|gemini\.anonymousLimit|openUnlock/);
assert.doesNotMatch(page, /requestGuestAiCode|verifyGuestAiCode|fetchGuestAiMe|continueGuestGemini/);
assert.match(page, /result\.kind === 'answer'/);
assert.match(page, /randomize \? discoveryTopics : GEMINI_INITIAL_TOPICS/);
assert.match(page, /submitChoice\(`gemini\.entry\.\$\{topic\}\.question`\)/);
assert.match(page, /prepareVisitorRequest\(message, t\('gemini\.plainPreference'\), selectedQuestion, history, getLocale\(\) === 'en'\)/);
assert.doesNotMatch(page, /gemini\.unlockHint|gemini\.home/);
assert.doesNotMatch(page, /gemini-quota|remainingPercent|gemini\.remaining/);
assert.match(guestClient, /\['請等待 1 分鐘後再重新寄送', 'gemini\.errorResendWait'\]/);
assert.doesNotMatch(guestClient, /'\/api\/guest-ai\/continue'/);
assert.match(guestClient, /function askGuestGeminiAnonymous/);
assert.match(guestClient, /function describeGuestAiMessage/);
assert.match(page, /describeGuestAiMessage\(raw\)/);
assert.equal(zh['gemini.errorResendWait'], '請等待 1 分鐘後再重新寄送');
assert.equal(en['gemini.errorResendWait'], 'Please wait 1 minute before requesting another code.');

assert.equal('gemini.connected' in zh, false);
assert.match(zh['gemini.welcomeMessage'], /Kaine/);
assert.equal('gemini.anonymousIdentity' in zh, false);
assert.doesNotMatch(zh['gemini.welcomeMessage'], /第一個問題|第一題|免驗證/);
assert.doesNotMatch(zh['gemini.welcomeMessage'], /數位助理|分身/);
assert.equal('gemini.connected' in en, false);
assert.match(en['gemini.welcomeMessage'], /Kaine/);
assert.equal('gemini.anonymousIdentity' in en, false);
assert.doesNotMatch(en['gemini.welcomeMessage'], /first question|no sign-in|without verification/i);
assert.doesNotMatch(en['gemini.welcomeMessage'], /digital assistant|digital twin/i);
assert.equal('gemini.unlockHint' in zh, false);
assert.equal('gemini.unlockHint' in en, false);
assert.equal('gemini.home' in zh, false);
assert.equal('gemini.home' in en, false);
assert.equal('gemini.remaining' in zh, false);
assert.equal('gemini.remaining' in en, false);

assert.doesNotMatch(worker, /reserveChatTurn|chat-continuation:|訪客要求續聊|appendContinuationPrompt/);
assert.doesNotMatch(page, /continuationRequired|continueGuestGemini|gemini-scroll-latest|gemini-contact|gemini-unlock-contact/);
assert.doesNotMatch(wrangler, /MAX_CHAT_TURNS/);

// Issue guest requests through the public route and persist its actual D1 queries.
const directory = await mkdtemp(join(tmpdir(), 'wikinb-visitor-usage-'));
const database = join(directory, 'usage.sqlite');
const sqlite = `
import json, sqlite3, sys
statement = json.load(sys.stdin)
with sqlite3.connect(sys.argv[1]) as db:
    db.row_factory = sqlite3.Row
    if statement['script']:
        db.executescript(statement['query'])
        rows = []
    else:
        rows = db.execute(statement['query'], statement['params']).fetchall()
    print(json.dumps({'rows': [dict(row) for row in rows], 'meta': {'changes': db.total_changes}}))
`;
function execute(query, params = [], script = false) {
  return JSON.parse(execFileSync('python3', ['-c', sqlite, database], {
    input: JSON.stringify({ query, params, script }), encoding: 'utf8',
  }));
}
const guestEnv = {
  DB: { prepare(query) { return { bind(...params) { return {
    first: () => execute(query, params).rows[0] ?? null,
    run: () => execute(query, params),
  }; } }; } },
  OWNER_EMAIL: 'owner@example.test', RESEND_API_KEY: 'test', GEMINI_API_KEY: 'test',
  DAILY_TOKEN_LIMIT: '1000', AI_SITE_DAY_TOKENS: '2000',
};
const mail = [];
const nativeFetch = globalThis.fetch;
const nativeCaches = globalThis.caches;
try {
  // Old and current log schemas must count selector and answer rows with a per-row cache discount.
  execute(await readFile(new URL('../worker/migrations/0005_ai_logs.sql', import.meta.url), 'utf8'), [], true);
  const now = new Date().toISOString();
  const insertLog = 'INSERT INTO ai_logs(trace, time, input, output, cached) VALUES (?, ?, ?, ?, ?)';
  execute(insertLog, ['past', '2000-01-01', 9000, 0, 0]);
  execute(insertLog, ['same-trace', now, 1000, 50, 800]);
  execute(insertLog, ['same-trace-S', now, 300, 50, 281]);
  assert.equal(billableTokens({ input: 300, output: 50, cached: 281 }), 98);
  assert.equal(billableTokens({ input: 1000, output: 50, cached: 800 }), 330);
  assert.equal(await siteTokensToday(guestEnv), 98 + 330);
  execute('DELETE FROM ai_logs');
  execute(await readFile(new URL('../worker/schema.sql', import.meta.url), 'utf8'), [], true);
  globalThis.caches = { default: { match: async () => Response.json([
    { slug: 'Projects/project-overview', title: 'Kaine', tags: [], bodyText: 'Kaine 的專案' },
  ]) } };
  let finishDelivery;
  globalThis.fetch = async (url, options) => {
    if (url === 'https://api.resend.com/emails') {
      mail.push(JSON.parse(options.body));
      if (finishDelivery) await finishDelivery.promise;
      return new Response('', { status: 503 }); // Delivery errors must not affect answers.
    }
    assert.match(String(url), /^https:\/\/generativelanguage.googleapis.com\//);
    return Response.json({ candidates: [{ content: { parts: [{ text: '測試回答' }] } }],
      usageMetadata: { totalTokenCount: 40 } });
  };
  async function askVisitor(expectedEmails, { background = true, ip = '192.0.2.1' } = {}) {
    // Simulate four seconds elapsing for the same network without resetting its daily counts.
    execute("UPDATE rate_limits SET window_start = window_start - 4000 WHERE rate_key LIKE 'chat:%'");
    const pending = [];
    const ctx = background ? { waitUntil(task) { pending.push(task); } } : undefined;
    if (background) {
      let resolve;
      const promise = new Promise(done => { resolve = done; });
      finishDelivery = { promise, resolve };
    }
    const response = await workerHandler.fetch(new Request('https://local.test/api/guest-ai/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify({ message: '請介紹 Kaine' }),
    }), guestEnv, ctx);
    finishDelivery?.resolve();
    finishDelivery = undefined;
    await Promise.all(pending);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.kind, 'answer');
    assert.match(result.answer, /測試回答/);
    assert.equal(result.requiresVerification, false);
    assert.equal(result.limitReached, false);
    assert.equal(mail.length, expectedEmails);
  }

  await askVisitor(0);
  execute("UPDATE rate_limits SET count = 58 WHERE rate_key LIKE 'anonymous-chat:%'");
  execute("UPDATE rate_limits SET count = 297 WHERE rate_key LIKE 'anonymous-chat-global:%'");
  await askVisitor(0); // 59 on this network, 298 across the site
  await askVisitor(1); // 60 on this network
  assert.match(mail[0].subject + mail[0].text, /60/);
  await askVisitor(2, { background: false }); // 300 across the site
  assert.match(mail[1].subject + mail[1].text, /300/);
  await askVisitor(2);
  execute('UPDATE daily_usage SET token_count = 970');
  await askVisitor(3); // This answer adds 40 shared tokens.
  assert.match(mail[2].text, /token/i);
  execute("INSERT INTO ai_logs(trace, time, input) VALUES ('fixture', ?, 1750)", [new Date().toISOString()]);
  await askVisitor(4); // 7 answers × 40 tokens + 1,750 = 2,030 site tokens.
  assert.match(mail[3].text, /2,?030/);
  assert.match(mail[3].subject + mail[3].text, /回答沒有暫停/);
  await askVisitor(4);
  const secondNetwork = { ip: '192.0.2.2' };
  await askVisitor(4, secondNetwork);
  execute("UPDATE rate_limits SET count = 59 WHERE rate_key LIKE 'anonymous-chat:%' AND count = 1");
  await askVisitor(5, secondNetwork);
  assert.match(mail[4].text, /60/);
  await askVisitor(5, secondNetwork);
  for (const message of mail) assert.deepEqual(message.to, [guestEnv.OWNER_EMAIL]);
} finally {
  globalThis.fetch = nativeFetch;
  if (nativeCaches === undefined) delete globalThis.caches;
  else globalThis.caches = nativeCaches;
  await rm(directory, { recursive: true, force: true });
}
console.log('OK: discounted tokens, direct guest answers and once-daily usage emails, including failed delivery');
