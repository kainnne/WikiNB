import en from '../src/locales/en.json' with { type: 'json' };
import zh from '../src/locales/zh-TW.json' with { type: 'json' };

// Each question points to the public note that can answer it. The picker,
// follow-ups and Worker use the same wording when the visitor changes language.
export const DISCOVERY_TOPICS = [
  ['about', 'kaine', 'AboutMe/current-focus'],
  ['workstyle', 'kaine', 'AboutMe/04-collaboration-and-workstyle'],
  ['routing', 'kaine', 'Projects/Workflow/multi-model-routing'],
  ['interview', 'kaine', 'Projects/Workflow/ai-interview-self-observation'],
  ['learning', 'kaine', 'Learning/ai-first-frontend-foundations'],
  ['company', 'zwy', 'Projects/Products/zwy-tech'],
  ['airlock', 'zwy', 'Projects/Products/airlock'],
  ['platform', 'zwy', 'Projects/Products/zwy-compute-platform'],
  ['loop', 'zwy', 'Projects/Workflow/loop-engineering'],
  ['antibully', 'zwy', 'Projects/Products/zwy-antibully-bot'],
  ['contact', 'zwy', 'Projects/Products/zwy-tech'],
  ['aurelodia', 'works', 'Projects/Creative/aurelodia'],
  ['music', 'works', 'AboutMe/01-music'],
  ['wikinb', 'works', 'Projects/Knowledge/wikinb'],
  ['reader', 'works', 'Projects/Products/kainnne-lumareader'],
  ['portfolio', 'works', 'AboutMe/current-focus'],
].map(([id, category, slug]) => ({ id, category, slug }));

export const ROUTING_ONLY_TOPICS = [
  { id: 'localAi', category: 'hidden', slug: 'Projects/Workflow/loop-engineering' },
  { id: 'training', category: 'hidden', slug: 'Projects/Products/zwy-tech' },
];
const routingTopics = [...DISCOVERY_TOPICS, ...ROUTING_ONLY_TOPICS];

export function discoveryQuestion(topic, english = false) {
  return (english ? en : zh)[`gemini.entry.${topic.id}.question`];
}

const companyName = /哲威揚|哲威扬|\bZWY(?:\s+TECH)?\b/iu;
const namedTopics = [
  ['airlock', /\bAirLock\b/iu],
  ['platform', /\bGB10\b|算力平台/iu],
  ['loop', /\bLoop Engineering\b|迴圈工程/iu],
  ['localAi', /(?:企業|團隊|公司|導入).{0,15}地端\s*AI|地端\s*AI.{0,15}導入|(?:adopt|pilot|deploy)\w*\s+on-prem(?:ises)?\s+AI/iu],
  ['training', /內訓|(?:哲威揚|ZWY TECH).{0,24}training/iu],
  ['aurelodia', /Aurelodia|音樂城堡/iu],
  ['antibully', /霸凌|anti-?bully/iu],
  ['wikinb', /WikiNB/iu],
  ['music', /專輯|作曲|Everything Before 24/iu],
  ['learning', /前端入門|ai-first frontend/iu],
  ['routing', /多模型|模型分配|額度分配|(?:Claude|Codex).{0,12}(?:GPT|OpenAI|Codex|Claude)|model routing|multi-model/iu],
  ['interview', /模[擬拟]面[試试]|面[試试](?:[紀纪][錄录]|[專专]案|[實实][驗验])|mock[ -]?interview|interview simulation|口[語语]自我[觀观]察|思考(?:方式|模式)|how kaine thinks/iu],
];

export function findDiscoveryTopic(message) {
  // Retrieval may append earlier user turns for a short follow-up. Prefer
  // the latest explicit topic when the conversation changes direction.
  const turns = String(message || '').normalize('NFKC').trim().split('\n').reverse();
  for (const turn of turns) {
    const exact = routingTopics.find(topic => [zh, en].some(locale =>
      turn === locale[`gemini.entry.${topic.id}.question`].normalize('NFKC'),
    ));
    if (exact) return exact;
    const named = namedTopics.find(([, pattern]) => pattern.test(turn));
    const id = named?.[0] || (companyName.test(turn) ? 'company' : undefined);
    if (id) return routingTopics.find(topic => topic.id === id);
  }
}

export function drawDiscoveryTopics(previousIds = [], random = Math.random, count = 5) {
  const previous = new Set(previousIds);
  const shuffled = [...DISCOVERY_TOPICS];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // A previously shown question is eligible when a category has no fresh options.
  const candidates = [
    ...shuffled.filter(topic => !previous.has(topic.id)),
    ...shuffled.filter(topic => previous.has(topic.id)),
  ];
  const firstPerCategory = new Map();
  if (!previous.size) firstPerCategory.set('kaine', candidates.find(topic => topic.id === 'about'));
  for (const topic of candidates) {
    if (!firstPerCategory.has(topic.category)) firstPerCategory.set(topic.category, topic);
  }
  const selected = new Set([...firstPerCategory.values(), ...candidates]);
  return [...selected].slice(0, Math.max(0, count));
}
