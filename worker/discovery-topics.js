import en from '../src/locales/en.json' with { type: 'json' };
import zh from '../src/locales/zh-TW.json' with { type: 'json' };

// Each question points to the public note that can answer it. The picker,
// follow-ups and Worker use the same wording when the visitor changes language.
export const DISCOVERY_TOPICS = [
  ['about', 'AboutMe/current-focus'],
  ['company', 'Projects/Products/zwy-tech'],
  ['airlock', 'Projects/Products/airlock'],
  ['localAi', 'Projects/Workflow/loop-engineering'],
  ['platform', 'Projects/Products/zwy-compute-platform'],
  ['loop', 'Projects/Workflow/loop-engineering'],
  ['training', 'Projects/Workflow/loop-engineering'],
  ['contact', 'Projects/Products/zwy-tech'],
  ['portfolio', 'AboutMe/current-focus'],
  ['workstyle', 'AboutMe/04-collaboration-and-workstyle'],
  ['interview', 'Projects/Workflow/ai-interview-self-observation'],
  ['reader', 'Projects/Products/kainnne-lumareader'],
].map(([id, slug]) => ({ id, slug }));

export function discoveryQuestion(topic, english = false) {
  return (english ? en : zh)[`gemini.entry.${topic.id}.question`];
}

const companyName = /哲威揚|哲威扬|\bZWY(?:\s+TECH)?\b/iu;
const namedTopics = [
  ['airlock', /\bAirLock\b/iu],
  ['platform', /\bGB10\b|算力平台/iu],
  ['loop', /\bLoop Engineering\b|迴圈工程/iu],
  ['localAi', /(?:企業|團隊|公司|導入).{0,15}地端\s*AI|地端\s*AI.{0,15}導入|(?:adopt|pilot|deploy)\w*\s+on-prem(?:ises)?\s+AI/iu],
  ['training', /企業.{0,8}(?:AI.{0,4})?內訓|(?:哲威揚|ZWY TECH).{0,24}(?:內訓|training)/iu],
  ['interview', /模[擬拟]面[試试]|面[試试](?:[紀纪][錄录]|[專专]案|[實实][驗验])|mock[ -]?interview|interview simulation|口[語语]自我[觀观]察|思考(?:方式|模式)|how kaine thinks/iu],
];

export function findDiscoveryTopic(message) {
  // Retrieval may append earlier user turns for a short follow-up. Prefer
  // the latest explicit topic when the conversation changes direction.
  const turns = String(message || '').normalize('NFKC').trim().split('\n').reverse();
  for (const turn of turns) {
    const exact = DISCOVERY_TOPICS.find(topic => [zh, en].some(locale =>
      turn === locale[`gemini.entry.${topic.id}.question`].normalize('NFKC'),
    ));
    if (exact) return exact;
    const named = namedTopics.find(([, pattern]) => pattern.test(turn));
    const id = named?.[0] || (companyName.test(turn) ? 'company' : undefined);
    if (id) return DISCOVERY_TOPICS.find(topic => topic.id === id);
  }
}

export function drawDiscoveryTopics(previousIds = [], random = Math.random, count = 5) {
  const fresh = DISCOVERY_TOPICS.filter((topic) => !previousIds.includes(topic.id));
  for (let i = fresh.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
  }
  return fresh.slice(0, count);
}
