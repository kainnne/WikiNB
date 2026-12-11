import { readEvents } from '../src/lib/sse.js';
import { parseSelection } from './wiki-catalog.js';

// Model access for Kain³e AI.
// The kainnne.com OpenAI key (Worker secret OPENAI_API_KEY) is the main path. Gemini stays as the fallback in
// index.js, so the tuned prompts in visitor-policy.js / chat-policy.js are shared by both and never change here.
// Every request gets a trace code and a row in D1 ai_logs (hashed visitor, model, tokens, latency, status).

export const OPENAI_MODEL_DEFAULT = 'gpt-5.4-mini';
export const OPENAI_MAX_OUTPUT = 1600;
export const SITE_DAY_TOKENS_DEFAULT = 1500000;

export function traceId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return 'KAI-' + Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function openaiTurns(history) {
  return (Array.isArray(history) ? history : []).slice(-4)
    .filter((turn) => turn && typeof turn.content === 'string' && turn.content.trim())
    .map((turn) => ({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: turn.content.trim().slice(0, 1200) }));
}

export function extractOpenAIText(data) {
  return (Array.isArray(data?.output) ? data.output : [])
    .filter((item) => item.type === 'message')
    .flatMap((item) => (Array.isArray(item.content) ? item.content : []))
    .filter((item) => item.type === 'output_text')
    .map((item) => item.text || '').join('').trim();
}

async function readOpenAIStream(response, onDelta) {
  for await (const { data } of readEvents(response.body)) {
    const event = JSON.parse(data);
    switch (event.type) {
      case 'response.output_text.delta':
        if (event.delta) onDelta(event.delta);
        break;
      case 'response.completed':
      case 'response.incomplete':
      case 'response.failed':
        return event.response;
      case 'error':
        return { status: 'failed', error: { code: event.code } };
    }
  }
  throw new Error('OpenAI stream ended before a terminal event');
}

// One call, never retried automatically: a timeout does not prove the request was unbilled.
async function requestOpenAI(env, { model, instructions, input, maxOutput, cacheKey, timeout, onDelta }) {
  const usage = { input: 0, output: 0, cached: 0 };
  let response, data;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions,
        input,
        reasoning: { effort: 'low' },
        max_output_tokens: maxOutput,
        store: false,
        ...(onDelta && { stream: true }),
        prompt_cache_key: cacheKey,
      }),
      signal: AbortSignal.timeout(timeout),
    });
    data = response.ok && onDelta ? await readOpenAIStream(response, onDelta) : await response.json();
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    let status = timedOut ? 'timeout' : 'network';
    if (response && !response.ok) status = `http_${response.status}`;
    return { ok: false, model, usage, status };
  }
  usage.input = Number(data?.usage?.input_tokens || 0);
  usage.output = Number(data?.usage?.output_tokens || 0);
  usage.cached = Number(data?.usage?.input_tokens_details?.cached_tokens || 0);
  if (!response.ok) return { ok: false, model, usage, status: `http_${response.status}`, detail: String(data?.error?.code || '') };
  if (onDelta && data?.status === 'failed') return { ok: false, model, usage, status: 'failed', detail: String(data.error?.code || '') };
  const answer = extractOpenAIText(data);
  if (!answer) return { ok: false, model, usage, status: 'empty' };
  return { ok: true, model, usage, answer, incomplete: data.status === 'incomplete', status: 'ok' };
}

export function openaiAnswer(env, { instructions, history = [], message, maxOutput = OPENAI_MAX_OUTPUT, cacheKey = 'kaine-ai', onDelta }) {
  return requestOpenAI(env, {
    model: env.OPENAI_MODEL || OPENAI_MODEL_DEFAULT,
    instructions,
    input: [...openaiTurns(history), { role: 'user', content: message }],
    maxOutput, cacheKey, onDelta, timeout: 45000,
  });
}

// A short standalone question can start a new topic. Only include a prior turn
// for references, elliptical questions or requests to expand the last answer.
const FOLLOWUP = /^(?:那|所以|還有|還能|例如|舉例|為什麼[？?]?$|怎麼說|詳細|再說|繼續)|[這那]個|它|他[的們]|(?:呢|一點|一些)[？?。]?$|\b(?:it|its|they|their|that|those|these|he|his|more|elaborate|continue|another)\b|^(?:and\b|what about\b|how so\b|why[?!.]?$)/iu;

export function isShortFollowup(message) {
  return message.length <= 80 && FOLLOWUP.test(message);
}

export async function openaiSelectPages(env, { instructions, message, history = [] }) {
  const input = [];
  if (isShortFollowup(message)) {
    const previous = history.findLast(turn => turn?.role === 'user' && typeof turn.content === 'string' && turn.content.trim());
    if (previous) input.push({ role: 'user', content: previous.content.trim().slice(0, 1200) });
  }
  input.push({ role: 'user', content: message });
  const result = await requestOpenAI(env, {
    model: env.OPENAI_SELECT_MODEL || 'gpt-5.4-nano', instructions, input,
    maxOutput: 120, cacheKey: 'kaine-ai-catalog', timeout: 8000,
  });
  const { model, usage } = result;
  if (!result.ok) return { ok: false, slugs: [], model, usage, status: result.status };
  const catalogSlugs = instructions.split('\n').filter(line => line.includes('｜')).map(line => line.split('｜', 1)[0]);
  const slugs = parseSelection(result.answer, catalogSlugs);
  return { ok: slugs.length > 0, slugs, model, usage, status: slugs.length ? 'ok' : 'empty' };
}

// cached is a subset of input. Round its 10% share up to a whole budget token per call.
export function billableTokens({ input = 0, output = 0, cached = 0 }) {
  const cachedInput = Math.max(0, Math.min(input, cached));
  return input - cachedInput + Math.ceil(cachedInput / 10) + output;
}

export async function logAi(env, row) {
  try {
    await env.DB.prepare(`INSERT INTO ai_logs (trace, time, who, provider, model, input, output, cached, ms, status, detail)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(row.trace, new Date().toISOString(), row.who || '', row.provider || '', row.model || '',
        row.input || 0, row.output || 0, row.cached || 0, row.ms || 0, row.status || '', String(row.detail || '').slice(0, 200))
      .run();
  } catch { /* logging must never break an answer */ }
}

// Site-wide daily ceiling across every visitor, counted from ai_logs since midnight in Taipei.
export async function siteTokensToday(env) {
  const taipei = new Date(Date.now() + 8 * 3600000);
  const taipeiMidnight = new Date(Date.UTC(taipei.getUTCFullYear(), taipei.getUTCMonth(), taipei.getUTCDate()) - 8 * 3600000);
  try {
    // SQLite integer division rounds the 90% discount down, matching billableTokens per row.
    const row = await env.DB.prepare(`SELECT COALESCE(SUM(input + output - (9 * MAX(0, MIN(input, cached))) / 10), 0) AS n
      FROM ai_logs WHERE time >= ?`)
      .bind(taipeiMidnight.toISOString()).first();
    return Number(row?.n || 0);
  } catch { return 0; }
}

export function siteDayLimit(env) {
  const value = Number(env.AI_SITE_DAY_TOKENS);
  return Number.isFinite(value) && value > 0 ? value : SITE_DAY_TOKENS_DEFAULT;
}
