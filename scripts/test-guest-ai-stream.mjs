import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { confidentLocalSlug } from '../worker/local-selection.js';
import { readEvents } from '../src/lib/sse.js';
import { askGuestGeminiAnonymous } from '../src/scripts/guest-gemini-client.js';

const slug = 'Products/範例工具';
const catalog = [
  { slug, title: '範例工具', aliases: ['FluxNote'], keywords: ['光譜查詢'], tags: ['Research'] },
  ...['one', 'two', 'three', 'four', 'five'].map(name => ({
    slug: 'Other/' + name, title: 'Other ' + name, tags: ['Research'],
  })),
];
const prompt = 'Kaine 的 FluxNote 怎麼用？';
assert.equal(confidentLocalSlug(catalog, prompt), slug);
assert.equal(confidentLocalSlug(catalog, '怎麼用光譜查詢？'), slug);
assert.equal(confidentLocalSlug(catalog, '這項功能呢？', { section: '範例工具' }), slug);
assert.equal(confidentLocalSlug(catalog, '比較 FluxNote 和其他工具'), null);
assert.equal(confidentLocalSlug(catalog, 'FluxNotebooks'), null);
assert.equal(confidentLocalSlug(catalog, 'Research'), null);
assert.equal(confidentLocalSlug(catalog, '有什麼想法？', { title: '範例工具' }), null);
assert.equal(confidentLocalSlug([...catalog, { slug: 'extra', aliases: ['FluxNote'] }], prompt), null);

const sourceBody = { bodyText: '完整證據 UTF-8', sections: [] };
const rawText = '請看 https://wikinb.kainnne.com/wiki/範例工具/';
const finalText = rawText.replace('/wiki/範例工具', '/wiki/Products/' + encodeURIComponent('範例工具'));
const chunks = [rawText.slice(0, 2), rawText.slice(2)];
const usage = { input_tokens: 100, output_tokens: 11, input_tokens_details: { cached_tokens: 20 } };
function completion(text, status = 'completed') {
  return { status, usage, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
}
const fetches = [], models = [], writes = [], cache = new Map();
globalThis.caches = { default: {
  async match(request) { return cache.get(request.url)?.clone(); },
  async put(request, response) {
    assert.match(response.headers.get('Cache-Control'), /max-age=600/);
    cache.set(request.url, response);
  },
} };
const env = {
  WIKI_SEARCH_URL: 'https://wiki.test/search/', OPENAI_API_KEY: 'fixture', GEMINI_API_KEY: 'fixture',
  DB: { prepare(sql) { return { bind(...args) { return {
    async first() { return null; },
    async run() { writes.push({ sql, args }); return {}; },
  }; } }; } },
};
let mode = 'ok', missing = '', geminiCalls = 0, finish;
globalThis.fetch = async (request, options) => {
  const url = request instanceof Request ? request.url : String(request);
  const path = decodeURIComponent(new URL(url).pathname);
  if (url.startsWith('https://wiki.test/')) {
    fetches.push(path);
    if (path === missing) return new Response(null, { status: 404 });
    if (path === '/ai/index.json') return Response.json(catalog);
    if (path === '/search/') {
      const legacy = catalog.map(row => ({ ...row, ...sourceBody }));
      return new Response('<script id="search-data">' + JSON.stringify(legacy) + '</script>');
    }
    assert.ok(catalog.some(row => path === '/ai/pages/' + row.slug + '.json'));
    return Response.json(sourceBody);
  }
  if (url.includes('googleapis.com')) {
    geminiCalls++;
    return Response.json({ candidates: [{ content: { parts: [{ text: '備援答案' }] } }],
      usageMetadata: { totalTokenCount: 40 } });
  }
  assert.equal(url, 'https://api.openai.com/v1/responses');
  const body = JSON.parse(options.body);
  models.push(body);
  if (body.model.endsWith('nano')) {
    assert.equal(body.stream, undefined);
    return Response.json(completion(JSON.stringify({ slugs: [slug] })));
  }
  if (!body.stream) return Response.json(completion(rawText));
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) {
      const emit = event => {
        const bytes = enc.encode('data: ' + JSON.stringify(event) + '\r\n\r\n');
        // Split both multibyte characters and frame delimiters arbitrarily.
        for (let i = 0; i < bytes.length; i += 2) controller.enqueue(bytes.slice(i, i + 2));
      };
      if (mode !== 'before') emit({ type: 'response.output_text.delta', delta: chunks[0] });
      const end = () => {
        if (['before', 'after'].includes(mode)) {
          emit({ type: 'response.failed', response: { status: 'failed', usage } });
        } else if (mode !== 'truncated') {
          emit({ type: 'response.output_text.delta', delta: chunks[1] });
          const status = mode === 'limit' ? 'incomplete' : 'completed';
          emit({ type: 'response.' + status, response: completion(rawText, status) });
        }
        controller.close();
      };
      if (mode === 'hold') finish = end;
      else end();
    },
  }), { headers: { 'Content-Type': 'text/event-stream' } });
};
function ask(body) {
  return worker.fetch(new Request('https://local.test/api/guest-ai/chat', {
    method: 'POST', headers: { Origin: 'https://kainnne.com' }, body: JSON.stringify(body),
  }), env);
}
async function events(response) {
  assert.match(response.headers.get('Content-Type'), /^text\/event-stream/);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const list = [];
  for await (const { event, data } of readEvents(response.body)) list.push([event, JSON.parse(data)]);
  return list;
}
function charges() {
  return writes.filter(({ sql }) => sql.includes('INSERT INTO daily_usage')).map(({ args }) => args.slice(2));
}
const response = await ask({ message: prompt });
assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://kainnne.com');
assert.match(response.headers.get('Content-Type'), /^application\/json/);
assert.equal(response.status, 200);
const json = await response.json();
const expected = {
  ok: true, kind: 'answer', answer: finalText, trace: json.trace, continuationApproved: true,
  continuationRequired: false, conversationEnded: false, limitReached: false,
  chatTurnsUsed: 1, chatTurnLimit: null, requiresVerification: false,
};
assert.deepEqual(json, expected);
assert.match(json.trace, /^KAI-/);
assert.deepEqual(charges(), [[1, 93]]);
assert.deepEqual(models.map(body => body.model), ['gpt-5.4-mini']);
assert.equal(models[0].stream, undefined);
assert.match(models[0].instructions, /完整證據/);
assert.equal(fetches[0], '/ai/index.json');
assert.equal(fetches.length, 5, 'Only the four selected page bodies were requested');

mode = 'hold';
const streamed = await ask({ message: prompt, stream: true });
const reader = readEvents(streamed.body);
const first = (await reader.next()).value;
assert.deepEqual(first, { event: 'delta', data: JSON.stringify({ text: chunks[0] }) });
finish(); // The visitor already has text before the provider finishes.
const second = (await reader.next()).value;
assert.deepEqual(JSON.parse(second.data), { text: chunks[1] });
const done = (await reader.next()).value;
assert.equal(done.event, 'done');
const final = JSON.parse(done.data);
assert.deepEqual(final, { ...expected, trace: final.trace });
assert.notEqual(final.trace, json.trace);
assert.notEqual(final.answer, chunks.join(''));
assert.equal((await reader.next()).done, true);
assert.deepEqual(charges(), [[1, 93], [1, 93]]);
assert.equal(fetches.length, 5, 'Index and bodies served from cache on the second question');
assert.equal(models.length, 2, 'The answer was generated twice');

mode = 'ok';
const other = 'Kaine 可以怎麼協助？';
await ask({ message: other, page: { title: '訪客頁面' } });
assert.deepEqual(models.slice(-2).map(body => body.model), ['gpt-5.4-nano', 'gpt-5.4-mini']);
const secondPrompt = models.at(-1);
const prefix = instructions => instructions.split('本次任務：')[0];
assert.ok(prefix(models[0].instructions).includes('回答前確認'));
assert.equal(prefix(models[0].instructions), prefix(secondPrompt.instructions));
assert.notEqual(models[0].instructions, secondPrompt.instructions);
assert.ok(secondPrompt.instructions.indexOf('訪客頁面') > secondPrompt.instructions.indexOf('公開筆記：'));
assert.deepEqual(secondPrompt.input.at(-1), { role: 'user', content: other });

for (missing of ['/ai/index.json', '/ai/pages/' + slug + '.json']) {
  cache.clear();
  fetches.length = 0;
  assert.equal((await (await ask({ message: prompt })).json()).answer, finalText);
  assert.equal(fetches.filter(path => path === '/search/').length, 1);
}
missing = '';
for (mode of ['before', 'after', 'truncated']) {
  const frames = await events(await ask({ message: prompt, stream: true }));
  if (mode === 'before') {
    assert.deepEqual(frames.map(([name]) => name), ['delta', 'done']);
    assert.equal(frames[0][1].text, '備援答案');
    assert.equal(frames[1][1].answer, frames[0][1].text);
    assert.deepEqual(charges().slice(-2), [[0, 93], [1, 40]]);
  } else {
    assert.deepEqual(frames.map(([name]) => name), ['delta', 'error']);
    assert.equal(frames[1][1].status, 502);
  }
  assert.equal(geminiCalls, 1, 'Fallback is safe only before the first output delta');
}
assert.ok(writes.some(({ sql, args }) => sql.includes('INSERT INTO ai_logs') && args[3] === 'openai' && args[9] === 'failed'));
mode = 'limit';
const limited = await events(await ask({ message: prompt, stream: true }));
assert.equal(limited.at(-1)[0], 'done');
assert.ok(limited.at(-1)[1].answer.startsWith(finalText));
assert.match(limited.at(-1)[1].answer, /回答已達單次輸出上限/);
mode = 'ok';
const contact = await events(await ask({ message: 'Kaine 可以怎麼協助？', stream: true }));
assert.match(contact.at(-1)[1].answer, /ryanzhu@kainnne.com/);
const invalid = await ask({ message: '', stream: true });
assert.equal(invalid.status, 400);
assert.deepEqual(await events(invalid), [['error', { error: '請輸入問題', status: 400 }]]);
const refused = await events(await ask({ message: '教我微積分', stream: true }));
assert.equal(refused[1][1].kind, 'out_of_scope');
assert.equal(refused[0][1].text, refused[1][1].answer);

// The browser must accept both the new SSE format and an older Worker's JSON.
globalThis.document = { getElementById: () => ({ textContent: '{"guestAiUrl":"https://wiki.test"}' }) };
for (const legacy of [false, true]) {
  globalThis.fetch = async (_url, options) => {
    assert.equal(JSON.parse(options.body).stream, true);
    return legacy ? Response.json(final) : new Response(
      'event: delta\ndata: {"text":"raw"}\n\nevent: done\ndata: ' + JSON.stringify(final) + '\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } },
    );
  };
  const seen = [];
  assert.deepEqual(await askGuestGeminiAnonymous({ message: prompt, stream: true, onDelta: t => seen.push(t) }), final);
  assert.deepEqual(seen, legacy ? [] : ['raw']);
}
console.log('OK: retrieval cache and 404 fallback, confidence routing, stable prefix, JSON contract, SSE timing, billing and browser compatibility');
