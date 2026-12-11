import assert from 'node:assert/strict';
import { isKainnneOrigin, allowedOrigin } from '../worker/index.js';

const yes = ['https://kainnne.com', 'https://bot.kainnne.com', 'https://www.kainnne.com', 'https://aurelodia.kainnne.com', 'https://a.b.kainnne.com'];
const no = [
  'http://bot.kainnne.com', 'https://bot.kainnne.com:8443', 'https://evilkainnne.com', 'https://kainnne.com.evil.com',
  'https://wikinb.kcis.kainnne.com', 'https://kcis.kainnne.com', 'https://user@bot.kainnne.com', 'null', '',
  'https://bot.kainnne.com/', 'https://kainnne.co',
];
for (const o of yes) assert.equal(isKainnneOrigin(o), true, o);
for (const o of no) assert.equal(isKainnneOrigin(o), false, o);
const req = (origin) => new Request('https://x.workers.dev/api/guest-ai/chat', { headers: origin ? { Origin: origin } : {} });
assert.equal(allowedOrigin(req('http://localhost:4318'), { ALLOWED_ORIGINS: 'http://localhost:4318' }), 'http://localhost:4318');
assert.equal(allowedOrigin(req('https://bot.kainnne.com'), {}), 'https://bot.kainnne.com');
assert.equal(allowedOrigin(req('https://evil.example'), { ALLOWED_ORIGINS: 'https://kainnne.com' }), '');
console.log('OK: origin policy allows https *.kainnne.com, excludes kcis, lookalikes, http and ports');
