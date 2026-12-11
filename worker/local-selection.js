import { isPublicWikiPage } from './wiki-catalog.js';

export function queryTerms(text) {
  const normalized = String(text || '').normalize('NFKC').toLowerCase();
  const terms = new Set(
    normalized.match(/[a-z0-9][a-z0-9+.#_-]{1,}/g) || [],
  );
  for (const segment of normalized.match(/[\p{Script=Han}]{2,}/gu) || []) {
    for (let size = 2; size <= Math.min(4, segment.length); size += 1) {
      for (let index = 0; index + size <= segment.length; index += 1) {
        terms.add(segment.slice(index, index + size));
      }
    }
  }
  return [...terms].slice(0, 80);
}

const normalize = value => String(value || '').normalize('NFKC').toLowerCase().trim();
const generic = new Set('kaine kainnne about project projects work works learning workflow systems knowledge products creative technical design planning training education business software architecture technical technology data team contact what which how does with this that more help 介紹 專案 作品'.split(' '));

function containsName(text, name) {
  if (name.length < 3 || generic.has(name)) return false;
  if (/^[\x00-\x7f]+$/.test(name)) {
    // Match whole Latin names, including punctuation in names such as C++.
    const literal = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${literal}(?:$|[^a-z0-9])`).test(text);
  }
  return text.includes(name);
}

export function confidentLocalSlug(pages, message, page) {
  const question = normalize(message);
  // A synthesis needs several sources. Keep the semantic selector for those questions.
  if (/比較|差異|分別|各自|所有|compare|difference|\b(?:vs|versus|both|all)\b/u.test(question)) return null;
  const context = normalize([page?.section, page?.title].filter(Boolean).join(' '));
  const refersToPage = /這個|這裡|這項|這頁|這款|這一|\b(?:this|here|it)\b/u.test(question);
  const terms = queryTerms(question + ' ' + context);
  const ranked = pages.filter(isPublicWikiPage).map(entry => {
    const title = normalize(entry.title);
    const slug = normalize(entry.slug.split('/').at(-1));
    const names = [title, slug, ...(entry.aliases || []).map(normalize)];
    const keywords = [...(entry.tags || []), ...(entry.keywords || [])].map(normalize);
    const titleWords = title.match(/[a-z][a-z0-9-]{3,}/g) || [];
    function score(text) {
      if (names.some(name => containsName(text, name))) return 18;
      if ([...keywords, ...titleWords].some(name => containsName(text, name))) return 12;
      return 0;
    }
    const questionScore = score(question);
    const contextScore = context ? score(context) : 0;
    const evidence = normalize([title, entry.description, ...keywords].join(' '));
    const overlap = terms.filter(term => evidence.includes(term)).length;
    // Context alone can identify a page only for a reference such as "this".
    const anchor = Math.max(questionScore, refersToPage ? contextScore : 0);
    const points = anchor + Math.min(3, overlap) + (contextScore && questionScore ? 2 : 0);
    return { slug: entry.slug, points, anchor };
  }).sort((a, b) => b.points - a.points);
  const [top, next] = ranked;
  // Unanchored overlap contributes at most three points. An eight-point lead
  // rules out ties and near ties between pages sharing names or keywords.
  return top?.anchor >= 12 && top.points - (next?.points || 0) >= 8 ? top.slug : null;
}
