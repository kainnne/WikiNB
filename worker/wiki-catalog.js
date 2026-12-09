const CATALOG_LIMIT = 12_000;
const EXCLUDED_PUBLIC_SLUGS = new Set([
  'kcis/wikinb-kcis',
  'kcis/kcis-ai-navigation',
  'projects/knowledge/wikinb-for-kcis',
  'technical/wikinb-for-kcis/01_prototype_architecture_20260817',
  'projects/products/musicmatch',
  'projects/products/ambient-ai',
  'projects/machine-learning/house-price-regression',
  'projects/creative/moonbase-contractor',
  'projects/2026-08-03-zhuxi-reincarnation-renpy',
]);

export function isPublicWikiPage(page) {
  const slug = page?.slug;
  return typeof slug === 'string' && slug.length > 0 && !/[｜\r\n\u2028\u2029]/u.test(slug)
    && !EXCLUDED_PUBLIC_SLUGS.has(slug.toLowerCase());
}

export const SELECTOR_INSTRUCTIONS = [
  '依訪客最後一個問題，從下方 Kaine 公開筆記目錄挑選最能回答問題的頁面。若是追問，可參考前一個問題。',
  '只回傳 JSON，格式為 {"slugs":["..."]}。依相關程度排序，最多四個，slug 必須完整照抄目錄中的值。',
  '問題與 Kaine、他的團隊、作品或公開筆記無關，或沒有適合的頁面時，回傳 {"slugs":[]}。',
  '公開筆記目錄（每行依序為 slug、標題、簡述）：',
].join('\n');

function oneLine(value) {
  return String(value || '').replace(/\s+/gu, ' ').replaceAll('｜', '|').trim();
}

function clip(text, length) {
  return text.slice(0, length).replace(/[\uD800-\uDBFF]$/u, '');
}

// Fairly share the remaining UTF-16 length budget across a metadata field.
function fitField(rows, field, budget) {
  const total = rows.reduce((sum, row) => sum + row[field].length, 0);
  if (total <= budget) return budget - total;
  let used = 0;
  for (const row of rows) {
    row[field] = clip(row[field], Math.floor(row[field].length * budget / total));
    used += row[field].length;
  }
  return budget - used;
}

export function buildCatalog(pages) {
  if (!Array.isArray(pages)) return '';
  const sorted = pages.filter(isPublicWikiPage).sort((a, b) =>
    a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
  const slugs = new Set();
  const rows = [];
  // Reserve whole slugs, two delimiters and line breaks before budgeting text.
  let budget = CATALOG_LIMIT + 1;
  for (const page of sorted) {
    const cost = page.slug.length + 3;
    if (slugs.has(page.slug) || cost > budget) continue;
    slugs.add(page.slug);
    budget -= cost;
    const parts = page.slug.split('/');
    const series = parts.length >= 3 && slugs.has(parts.slice(0, -1).join('/'));
    rows.push({
      slug: page.slug,
      title: oneLine(page.title),
      description: clip(oneLine(page.description), series ? 30 : 70),
      series,
    });
  }
  budget = fitField(rows, 'title', budget);
  const total = rows.reduce((sum, row) => sum + row.description.length, 0);
  if (total > budget) {
    // Shorten series descriptions first. Keep a few identifying characters
    // before sharing any further reduction across all descriptions.
    const reducible = row => row.series ? Math.max(0, row.description.length - 8) : 0;
    const savings = rows.reduce((sum, row) => sum + reducible(row), 0);
    if (savings) {
      const fraction = Math.min(1, (total - budget) / savings);
      for (const row of rows) {
        row.description = clip(row.description, row.description.length - Math.ceil(reducible(row) * fraction));
      }
    }
    fitField(rows, 'description', budget);
  }
  return rows.map(row => [row.slug, row.title, row.description].join('｜')).join('\n');
}

export function parseSelection(text, catalogSlugs) {
  try {
    const { slugs } = JSON.parse(text);
    if (!Array.isArray(slugs)) return [];
    const allowed = new Set(catalogSlugs);
    return [...new Set(slugs.filter(slug => typeof slug === 'string' && allowed.has(slug)))].slice(0, 4);
  } catch {
    return [];
  }
}
