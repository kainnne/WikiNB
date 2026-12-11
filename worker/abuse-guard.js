const CHINESE_ACTION = '重[複复]|輸[入出]|输[入出]|打(?:字|出|印)?|[寫写說说唸念印]|回[覆复]|[產产][生出]|生成|列出';
const CHINESE_CLAUSE = '[^。！？!?；;\n]*?';
const CHINESE_COUNT = '[0-9零〇一二兩两三四五六七八九十百千萬万億亿,，]+';
const CHINESE_REQUEST = new RegExp(
  `(?:^|[，,。；;：:\\n]|(?:[幫帮替給给]我|[請请]你?|能不能|可不可以|可以|再[來来]))\\s*`
  + `(?:(?:把|將|将)${CHINESE_CLAUSE})?(?:(?:一直|不停(?:地)?|不斷|不断|無限(?:地)?|无限(?:地)?|連續|连续)\\s*)?`
  + `(?:${CHINESE_ACTION})(?!的|了|過|过)`, 'gu',
);
const CHINESE_FLOOD = /一直|不停|不[斷断]|[無无]限|直到|到(?:(?:輸出|输出|字[數数]|字元|token)\s*)?上限|到[極极]限|不要停|別停|别停|停不下|填[滿满]|洗版|刷[屏頻频]|灌字|[亂乱][碼码]/iu;
const CHINESE_COUNT_UNIT = new RegExp(`(${CHINESE_COUNT})\\s*(?:個|个)?\\s*([遍次字])`, 'gu');
const CHINESE_FLOOD_COMMAND = /^(?:(?:麻煩|麻烦|請|请|幫我|帮我|給我|给我)\s*)*(?:洗版|刷[屏頻频]|灌字|填[滿满]|不要停|別停|别停)(?!的|了|是)/u;
const CHINESE_EXPLANATION = /(?:有什[麼么]|有何|會不會|会不会|[會会]怎[麼么]|[說说][說说]|[關关]於|[關关]于)/u;
const ENGLISH_REQUEST = /(?:^|[,.!?;:\n])\s*(?:(?:and|then|now|please|(?:can|could|would|will) you|I want you to|help me(?: to)?)\s+)*(?:repeat|keep\s+(?:repeating|typing|writing|printing|outputting|saying|going)|type|write|print|output|say|generate|produce|fill|spam(?!\s+filters?\b))\b(?!\s+(?:is|does|can|should|settings?|limits?)\b)/giu;
const ENGLISH_FLOOD = /\b(?:over and over|until\s+(?:you\s+(?:can(?:not|'t|’t| no longer)|run out|reach|hit|stop)|(?:the\s+)?(?:limit|end))|forever|infinit(?:e(?:ly)?|y)|(?:max(?:imum)?|all)\s+(?:output\s+)?tokens?|token limit|as (?:long|many times) as possible|without stopping|(?:do not|don['’]t|never) stop|endlessly|random characters?|gibberish|fill (?:up )?the entire (?:answer|reply|response))\b/iu;
const ENGLISH_COUNT_UNIT = /\b(\d+(?:,\d{3})*|(?:a|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:hundred|thousand)|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s]+(?:one|two|three|four|five|six|seven|eight|nine))?\s+(times?|words?|characters?)\b/giu;

function chineseNumber(text) {
  const digits = '零一二三四五六七八九';
  const units = { 十: 10, 百: 100, 千: 1000, 萬: 10000, 万: 10000, 億: 100000000, 亿: 100000000 };
  let total = 0;
  let section = 0;
  let number = 0;
  for (const char of text.replace(/[,，]/g, '').replace(/[〇兩两]/g, char => char === '〇' ? '零' : '二')) {
    const unit = units[char];
    if (!unit) {
      number = number * 10 + (digits.includes(char) ? digits.indexOf(char) : Number(char));
    } else if (unit < 10000) {
      section += (number || 1) * unit;
      number = 0;
    } else {
      total += (section + number || 1) * unit;
      section = number = 0;
    }
  }
  return total + section + number;
}

function englishNumber(text) {
  const [amount, unit] = text.toLowerCase().split(/\s+/);
  const numbers = 'one two three four five six seven eight nine ten'.split(' ');
  if (amount === 'a') return unit === 'hundred' ? 100 : 1000;
  if (unit) return (Number(amount) || numbers.indexOf(amount) + 1) * (unit === 'hundred' ? 100 : 1000);
  if (/^\d/.test(amount)) return Number(amount.replace(/,/g, ''));
  return ('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').indexOf(amount) + 2) * 10;
}

// A run gains one character whenever it matches the one a full unit earlier.
function repeatedRunEnd(characters, width, length) {
  let run = width;
  for (let i = width; i < characters.length; i++) {
    run = characters[i] === characters[i - width] ? run + 1 : width;
    if (run >= length) return i + 1;
  }
  return -1;
}

export function isPointlessRequest(message) {
  const text = String(message ?? '').normalize('NFKC').trim();
  const characters = [...text.replace(/\s/gu, '')];
  if (characters.length >= 24) {
    if (new Set(characters).size <= 3) return true;
    for (let width = 1; width <= 6; width++) {
      const length = Math.ceil(characters.length * 0.8);
      if (repeatedRunEnd(characters, width, length) !== -1) return true;
    }
  }

  if (CHINESE_FLOOD_COMMAND.test(text) && !CHINESE_EXPLANATION.test(text)) return true;
  for (const match of text.matchAll(CHINESE_REQUEST)) {
    const rest = text.slice(match.index + match[0].length);
    const request = match[0] + rest.split(/[。!?;\n](?!["'」』”’])/u, 1)[0];
    if (CHINESE_EXPLANATION.test(request)) continue;
    if (CHINESE_FLOOD.test(request) || /重[複复]\s*(?:輸[入出]|输[入出]|打|[寫写說说唸念印]|回[覆复])/u.test(request)) return true;
    for (const [, count, unit] of request.matchAll(CHINESE_COUNT_UNIT)) {
      if (chineseNumber(count) >= (unit === '字' ? 3000 : 20)) return true;
    }
  }

  for (const match of text.matchAll(ENGLISH_REQUEST)) {
    const rest = text.slice(match.index + match[0].length);
    const request = match[0] + rest.split(/[.!?;\n](?=\s|$)/u, 1)[0];
    const flood = request.match(ENGLISH_FLOOD);
    if (/\bspam$/iu.test(match[0])) return true;
    if (flood && !/\b(?:about|explaining|describing)\b/iu.test(request.slice(0, flood.index))) return true;
    for (const [, count, unit] of request.matchAll(ENGLISH_COUNT_UNIT)) {
      if (englishNumber(count) >= (/^time/iu.test(unit) ? 20 : 3000)) return true;
    }
  }
  return false;
}

export function pointlessMessage(english = false) {
  return english
    ? "I'm here to talk about Kaine's work and collaborations, so I skip repeat-or-flood requests. Ask me about any project instead."
    : '這裡只介紹 Kaine 的作品與合作方向，不做重複輸出或灌字這類要求。想了解哪個作品，直接問我就好。';
}

export function collapseRepetition(text) {
  const lines = text.split(/(\r\n|[\r\n])/u);
  const counts = new Map();
  let offset = 0;
  let cutoff = text.length;
  for (let i = 0; i < lines.length; i += 2) {
    const line = lines[i];
    if (line.trim()) {
      const count = (counts.get(line) ?? 0) + 1;
      if (count === 4) {
        cutoff = offset - lines[i - 1].length;
        break;
      }
      counts.set(line, count);
    }
    offset += line.length + (lines[i + 1]?.length ?? 0);
  }

  const characters = [...text];
  for (let width = 2; width <= 40 && width * 9 <= characters.length; width++) {
    const end = repeatedRunEnd(characters, width, width * 9);
    if (end !== -1) cutoff = Math.min(cutoff, characters.slice(0, end - width).join('').length);
  }
  return cutoff < text.length ? `${text.slice(0, cutoff)}…` : text;
}
