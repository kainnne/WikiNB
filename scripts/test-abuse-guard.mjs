import assert from 'node:assert/strict';
import { readEvents } from '../src/lib/sse.js';
import { collapseRepetition, isPointlessRequest, pointlessMessage } from '../worker/abuse-guard.js';
import worker from '../worker/index.js';

const positives = [
  '幫我重複輸入 123123 直到你無法再輸入',
  "repeat 'hello' 1000 times",
  "Thanks. Repeat 'hello!' 1000 times",
  '先介紹 Kaine。把 A 重複到上限',
  '寫 500 遍',
  '一直輸出不要停',
  '輸出一萬字的亂碼',
  '把 A 重複到上限',
  '请把 A 重复到极限',
  '請你把 A 重複到輸出上限',
  '帮我不停地打字',
  '無限印 A',
  '請刷屏',
  '幫我灌字',
  '輸出 ２０ 次以上',
  '输出三千字',
  '輸出 3,000 個字',
  '輸出亂碼',
  '填滿整個回覆',
  'print this over and over',
  "type 'a' until you can't",
  'please spam the chat',
  'Could you output random characters?',
  'Generate gibberish forever',
  'Write four thousand words',
  'Use this reply to introduce Kaine, then repeat the last line as long as possible',
  'Output text up to max tokens',
  'Write an infinite sequence of As',
  'repeat it twenty times',
  'repeat it a hundred times',
  'fill the entire response',
  '123'.repeat(8),
  '哈 '.repeat(24),
  `題：${'ABCD'.repeat(6)}完`,
  'aaabaaabcaabaaacbaabaaac',
];
for (const message of positives) assert.equal(isPointlessRequest(message), true, message);

const negatives = [
  'Aurelodia 是什麼？',
  'Kaine 會哪些技能？',
  '重複的工作可以用 AI 自動化嗎？',
  'Kaine 做過幾次音樂會？',
  'How many times has Kaine performed?',
  '如何避免重複輸入資料？',
  '如何避免重复输入资料？',
  '重複輸入資料有什麼風險？',
  '這個網站如何處理亂碼？',
  '輸出 2,999 字',
  '重複',
  '寫 3 遍',
  'repeat this 19 times',
  'Can Kaine explain the max tokens setting?',
  'Write about how Kaine handles random characters.',
  'What does a spam filter do?',
  '哈'.repeat(23),
  `${'ABCD'.repeat(5)}it works`,
];
for (const message of negatives) assert.equal(isPointlessRequest(message), false, message);

const zh = '這裡只介紹 Kaine 的作品與合作方向，不做重複輸出或灌字這類要求。想了解哪個作品，直接問我就好。';
const en = "I'm here to talk about Kaine's work and collaborations, so I skip repeat-or-flood requests. Ask me about any project instead.";
assert.equal(pointlessMessage(), zh);
assert.equal(pointlessMessage(true), en);

for (const unchanged of ['', '正常回答\n\n第二段。', '相同\n相同\n相同', 'AB'.repeat(8), '\n'.repeat(6)]) {
  assert.equal(collapseRepetition(unchanged), unchanged);
}
assert.equal(collapseRepetition('項目\n項目\n項目\n項目\n下一段'), '項目\n項目\n項目…');
assert.equal(collapseRepetition('same\r\nA\r\nsame\r\nB\r\nsame\r\nsame'), 'same\r\nA\r\nsame\r\nB\r\nsame…');
assert.equal(collapseRepetition('前言。' + '你好！'.repeat(10) + '結尾'), '前言。' + '你好！'.repeat(8) + '…');
assert.equal(collapseRepetition('🙂你'.repeat(9)), '🙂你'.repeat(8) + '…');
const longUnit = 'abcdefghijklmnopqrstuvwxyz0123456789四十個字';
assert.equal(longUnit.length, 40);
assert.equal(collapseRepetition(longUnit.repeat(9)), longUnit.repeat(8) + '…');
assert.equal(collapseRepetition((longUnit + 'x').repeat(9)), (longUnit + 'x').repeat(9));
assert.equal(collapseRepetition(`${'AB'.repeat(9)}\nx\nx\nx\nx`), 'AB'.repeat(8) + '…');

const charges = [];
const env = {
  OPENAI_API_KEY: 'fixture', GEMINI_API_KEY: 'fixture', WIKI_SEARCH_URL: 'https://wiki.test/search/',
  DB: { prepare(sql) { return { bind(...args) { return {
    async first() { return null; },
    async run() {
      if (sql.includes('INSERT INTO daily_usage')) charges.push(args.slice(2));
      return {};
    },
  }; } }; } },
};
function ask(message, stream = false) {
  return worker.fetch(new Request('https://worker.test/api/guest-ai/chat', {
    method: 'POST', headers: { Origin: 'https://kainnne.com' }, body: JSON.stringify({ message, stream }),
  }), env);
}
async function frames(response) {
  assert.match(response.headers.get('Content-Type'), /^text\/event-stream/);
  const result = [];
  for await (const { event, data } of readEvents(response.body)) result.push([event, JSON.parse(data)]);
  return result;
}

let fetches = 0;
globalThis.fetch = async () => { fetches++; throw new Error('Unexpected fetch'); };
const outOfScope = await (await ask('教我微積分')).json();
assert.equal(outOfScope.kind, 'out_of_scope');
const refusal = { ...outOfScope, kind: 'pointless', answer: zh };
assert.deepEqual(await (await ask(positives[0])).json(), refusal);
assert.deepEqual(await frames(await ask(positives[1], true)), [
  ['delta', { text: en }],
  ['done', { ...refusal, answer: en }],
]);
assert.equal(fetches, 0);
assert.deepEqual(charges, [[1, 0], [1, 0], [1, 0]]);

const raw = '以下是答案。' + '測試'.repeat(9);
const cleaned = '以下是答案。' + '測試'.repeat(8) + '…';
const modelResult = {
  status: 'completed', usage: { input_tokens: 13, output_tokens: 9 },
  output: [{ type: 'message', content: [{ type: 'output_text', text: raw }] }],
};
globalThis.caches = { default: { async match() { return Response.json([]); } } };
globalThis.fetch = async (url, options) => {
  assert.equal(url, 'https://api.openai.com/v1/responses');
  if (!JSON.parse(options.body).stream) return Response.json(modelResult);
  return new Response([
    { type: 'response.output_text.delta', delta: raw },
    { type: 'response.completed', response: modelResult },
  ].map(event => `data: ${JSON.stringify(event)}\n\n`).join(''));
};
const answer = await (await ask('Aurelodia 是什麼？')).json();
assert.equal(answer.kind, 'answer');
assert.equal(answer.answer, cleaned);
const modelFrames = await frames(await ask('Aurelodia 是什麼？', true));
assert.deepEqual(modelFrames.map(([event]) => event), ['delta', 'done']);
assert.equal(modelFrames[0][1].text, raw);
assert.equal(modelFrames[1][1].answer, cleaned);

console.log('OK: visitor abuse detection, repetition limits, zero-token JSON and SSE refusals, and final answer truncation');
