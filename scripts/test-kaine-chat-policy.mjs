import assert from 'node:assert/strict';

import {
  collaborationEmailFor,
  ensureCollaborationContact,
  isKaineScopeQuestion,
  outOfScopeMessage,
  prefersEnglish,
} from '../worker/chat-policy.js';
import { shouldOfferContact } from '../worker/visitor-policy.js';

assert.equal(isKaineScopeQuestion('請介紹 Kaine 的代表專案'), true);
assert.equal(isKaineScopeQuestion('你的 WikiNB 是怎麼做的？'), true);
assert.equal(isKaineScopeQuestion('你會什麼？'), true);
assert.equal(isKaineScopeQuestion('Who are you?'), true);
assert.equal(isKaineScopeQuestion('LumaReader 用了哪些技術？'), true);
assert.equal(isKaineScopeQuestion('康橋 AI 導入與教育訓練有哪些成果？'), true);
assert.equal(isKaineScopeQuestion('Kuse 課程教了什麼？'), true);
assert.equal(isKaineScopeQuestion('我想請 Kaine 協助我完成一個專案'), true);
assert.equal(isKaineScopeQuestion('我有合作構想，Kaine 可以提供哪些協助？'), true);
assert.equal(isKaineScopeQuestion('這個專案還能增加哪些額外功能？'), true);
assert.equal(isKaineScopeQuestion('你覺得這套系統有什麼改進方向？'), true);
assert.equal(isKaineScopeQuestion('How could this project be extended?'), true);
assert.equal(isKaineScopeQuestion('macOS LaunchServices 死機等問題的除錯紀錄？'), true);
assert.equal(isKaineScopeQuestion('這份除錯紀錄可信嗎？'), true);
assert.equal(isKaineScopeQuestion('教我微積分'), false);
assert.equal(isKaineScopeQuestion('幫我寫英文作業'), false);
assert.equal(isKaineScopeQuestion('幫我規劃台北三日遊'), false);
assert.equal(isKaineScopeQuestion('今天台北天氣如何？'), false);
assert.equal(
  isKaineScopeQuestion('那資料流怎麼走？', [
    { role: 'user', content: 'WikiNB 用了哪些技術？' },
    { role: 'assistant', content: '它由 Astro、Worker 與 Bridge 組成。' },
  ]),
  true,
);
assert.equal(
  isKaineScopeQuestion('macOS LaunchServices 死機等問題的除錯紀錄？', [
    { role: 'user', content: '哪個專案最能代表 Kaine 的能力？' },
    {
      role: 'assistant',
      content: 'LumaReader 的 macOS LaunchServices 事故紀錄展現了他的除錯能力。',
    },
  ]),
  true,
);
assert.equal(
  isKaineScopeQuestion('那簡單教就好', [
    { role: 'user', content: '教我微積分' },
    { role: 'assistant', content: outOfScopeMessage(false) },
  ]),
  false,
);
assert.equal(
  isKaineScopeQuestion('那教我微積分', [
    { role: 'user', content: '請介紹 Kaine 的代表專案' },
    { role: 'assistant', content: '我會先介紹 LumaReader。' },
  ]),
  false,
);

assert.equal(prefersEnglish('Tell me about Kaine'), true);
assert.equal(prefersEnglish('請介紹 Kaine'), false);
assert.equal(
  outOfScopeMessage(false),
  '為了保留助手的可用額度，我可能無法回答與 Kaine 工作無關的請求 🙏',
);
assert.equal(
  outOfScopeMessage(true),
  "To conserve this assistant's available quota, I may not be able to answer requests unrelated to Kaine's work. 🙏",
);
assert.equal(
  ensureCollaborationContact('這是一段依公開資料生成的合作回答。', false),
  '這是一段依公開資料生成的合作回答。\n\n如果想和 Kaine 進一步討論這個專案，可以直接寄信到 ryanzhu@kainnne.com。',
);
assert.equal(
  ensureCollaborationContact('請寄信至 ryanzhu@kainnne.com。', false),
  '請寄信至 ryanzhu@kainnne.com。',
);
assert.match(
  ensureCollaborationContact('A contextual collaboration answer.', true),
  /email ryanzhu@kainnne\.com\.$/,
);

const companyEmail = 'zheweiyang1999@gmail.com';
const companyThread = [{ role: 'user', content: 'AirLock 如何協助接待？' }];
for (const [question, history] of [
  ['怎麼跟哲威揚合作？', []],
  ['How can we partner with ZWY TECH?', []],
  ['要寄到哪個信箱？', companyThread],
]) {
  const email = collaborationEmailFor(question, history);
  assert.equal(email, companyEmail);
  assert.ok(shouldOfferContact(question, history));
  const answer = ensureCollaborationContact('聯絡方式如下。', false, email);
  assert.ok(answer.includes(companyEmail));
  assert.ok(!answer.includes('ryanzhu@'));
  assert.equal(ensureCollaborationContact(answer, false, email), answer);
}
assert.equal(collaborationEmailFor('How do I contact Kaine personally?', companyThread), 'ryanzhu@kainnne.com');
assert.equal(isKaineScopeQuestion('教我使用哲威揚的算力平台'), true);

console.log('OK: Kaine 限定聊天範圍與合作聯絡政策');
