import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import matter from 'gray-matter';
import { marked } from 'marked';
import { indexWikiSections, stripMarkdown } from './wiki-sections.js';

const WIKI_DIR = path.join(process.cwd(), 'wiki');
const WIKI_META_PATH = path.join(WIKI_DIR, '_meta.json');
const gitDateCache = new Map<string, string | undefined>();

/**
 * 用該檔在 git 的最後一次提交日當日期後備。
 * 不可用 `new Date()`：GitHub Actions 每次 build 都會變成「今天」，
 * 導致沒寫 frontmatter date 的舊筆記全部擠進「最近更新」。
 */
function gitLastCommitDate(absFilePath: string): string | undefined {
  if (gitDateCache.has(absFilePath)) return gitDateCache.get(absFilePath);
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', absFilePath], {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : undefined;
    gitDateCache.set(absFilePath, date);
    return date;
  } catch {
    gitDateCache.set(absFilePath, undefined);
    return undefined;
  }
}

/** 網站／瀏覽／管理會顯示的 wiki .md（排除 index、技術用 AGENTS） */
export function isSiteWikiMarkdown(filename: string): boolean {
  const base = path.basename(filename);
  if (!/\.md$/i.test(base)) return false;
  const stem = base.replace(/\.md$/i, '');
  const lower = stem.toLowerCase();
  return lower !== 'index' && lower !== 'agents';
}

type WikiMetaEntry = {
  title?: string;
  description?: string;
  tags?: string[];
  aliases?: string[];
  keywords?: string[];
};

function loadWikiMeta(): Record<string, WikiMetaEntry> {
  try {
    if (!fs.existsSync(WIKI_META_PATH)) return {};
    const raw = JSON.parse(fs.readFileSync(WIKI_META_PATH, 'utf-8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function getMetaEntry(slug: string): WikiMetaEntry {
  return loadWikiMeta()[slug] || {};
}

export interface WikiPage {
  slug: string;
  title: string;
  description: string;
  type: 'note' | 'learning';
  status: 'active' | 'completed' | 'paused' | 'archived';
  tags: string[];
  aliases?: string[];
  keywords?: string[];
  date: string;
  updated?: string;
  priority?: 'high' | 'medium' | 'low';
  progress?: number;
  targetSkill?: string;
  relatedSkills?: string[];
  body: string;
  html: string;
  excerpt: string;
}

export interface WikiTreeFileNode {
  type: 'file';
  name: string;
  path: string;
  slug: string;
  title: string;
  description?: string;
  tags?: string[];
}

export interface WikiTreeDirNode {
  type: 'dir';
  name: string;
  path: string;
  children: WikiTreeNode[];
}

export type WikiTreeNode = WikiTreeDirNode | WikiTreeFileNode;

/** wiki/foo bar/note.md → "foo%20bar/note"，讓巢狀路徑能安全放進 URL。 */
export function encodeWikiSlug(slug: string): string {
  return String(slug)
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

/**
 * 把外部傳入的 slug 收斂成 `folder/note` 形式，並擋掉跳出 wiki/ 的路徑。
 * 無效時回傳 undefined。
 */
export function normalizeWikiSlug(slug: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(slug) ? slug.join('/') : slug;
  if (!raw) return undefined;

  const segments = String(raw)
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return undefined;
  if (segments.some((s) => s === '.' || s === '..')) return undefined;

  const last = segments[segments.length - 1].replace(/\.md$/i, '');
  if (!last) return undefined;
  segments[segments.length - 1] = last;

  return segments.join('/');
}

function parentFolder(slug: string): string {
  const idx = slug.lastIndexOf('/');
  return idx === -1 ? '' : slug.slice(0, idx);
}

/** 檔名 stem：`AboutMe/about_kaine` → `about_kaine` */
export function fileStem(slug: string): string {
  const parts = String(slug || '')
    .split('/')
    .filter(Boolean);
  return parts[parts.length - 1] || String(slug || '');
}

/**
 * 資料夾名 → 主關鍵字。例：`AboutMe` → `About me`；`LLM` 維持縮寫。
 */
export function formatFolderKeyword(folderName: string): string {
  const name = String(folderName || '').trim();
  if (!name) return '';
  if (/^[A-Z0-9]{2,6}$/.test(name)) return name;
  const spaced = name
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  const words = spaced.split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  return words
    .map((w, i) =>
      i === 0 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase(),
    )
    .join(' ');
}

/** 由 slug 取葉資料夾關鍵字：`AboutMe/note` → `About me` */
export function folderKeywordFromSlug(slug: string): string {
  const folder = parentFolder(slug);
  if (!folder) return '';
  const leaf = folder.split('/').filter(Boolean).pop() || '';
  return formatFolderKeyword(leaf);
}

function uniqueTags(tags: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const t = String(raw || '').trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function metadataTerms(...values: unknown[]): string[] | undefined {
  const terms = uniqueTags(values.flatMap(value => Array.isArray(value) ? value : [value])
    .filter((term): term is string => typeof term === 'string'));
  return terms.length ? terms : undefined;
}

function extractH1Title(body: string): string | undefined {
  const m = String(body || '').match(/^#\s+(.+)$/m);
  const title = m?.[1]?.replace(/\s+#+\s*$/, '').trim();
  return title || undefined;
}


function linkifyWikiLinks(html: string): string {
  const base = (import.meta.env?.BASE_URL as string) || '/';
  return html.replace(
    /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
    (_match, slug: string, label?: string) => {
      const target = normalizeWikiSlug(slug);
      const text = (label || slug.replace(/-/g, ' ')).trim();
      if (!target) return text;
      return `<a href="${base}wiki/${encodeWikiSlug(target)}" class="wiki-link">${text}</a>`;
    },
  );
}

/** 把 public/images 路徑接到 Astro base（GitHub Pages 的 /WikiNB/）。 */
function resolvePublicImageSrc(src: string): string {
  const raw = String(src || '').trim();
  if (!raw || /^https?:\/\//i.test(raw) || raw.startsWith('data:')) return raw;

  const base = String(import.meta.env?.BASE_URL || '/');
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  let pathPart = raw.replace(/^\.\//, '');
  if (pathPart.startsWith('/')) pathPart = pathPart.slice(1);

  const baseTrim = normalizedBase.replace(/^\/+|\/+$/g, '');
  if (baseTrim && (pathPart === baseTrim || pathPart.startsWith(`${baseTrim}/`))) {
    pathPart = pathPart.slice(baseTrim.length).replace(/^\//, '');
  }

  if (!pathPart.startsWith('images/')) return raw;

  const encoded = pathPart
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `${normalizedBase}${encoded}`;
}

/** 修正 images 路徑、加上響應式 class 與 lazy load。 */
function enhanceWikiImages(html: string): string {
  return html.replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(["'])([^"']*)\1/i);
    if (!srcMatch) return `<img${attrs}>`;

    const nextSrc = resolvePublicImageSrc(srcMatch[2]);
    let nextAttrs = attrs.replace(/\bsrc\s*=\s*(["'])([^"']*)\1/i, `src="${nextSrc}"`);

    if (/\bclass\s*=\s*(["'])/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\bclass\s*=\s*(["'])([^"']*)\1/i, (_m, q, cls) => {
        const merged = /\bwiki-img\b/.test(cls) ? cls : `${cls} wiki-img`.trim();
        return `class=${q}${merged}${q}`;
      });
    } else {
      nextAttrs += ' class="wiki-img"';
    }

    if (!/\bloading\s*=/i.test(nextAttrs)) nextAttrs += ' loading="lazy"';
    if (!/\bdecoding\s*=/i.test(nextAttrs)) nextAttrs += ' decoding="async"';

    return `<img${nextAttrs}>`;
  });
}

function formatDateField(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const s = String(value).trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return s.slice(0, 32);
}

function parseWikiFile(filePath: string, slug: string): WikiPage {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const { data, content } = matter(raw);
  const html = enhanceWikiImages(
    linkifyWikiLinks(marked.parse(content, { async: false }) as string),
  );
  const plain = stripMarkdown(content);
  const gitDate = gitLastCommitDate(filePath);
  const date =
    formatDateField(data.date) ||
    formatDateField(data.updated) ||
    gitDate ||
    '1970-01-01';

  const meta = getMetaEntry(slug);
  const folderKeyword = folderKeywordFromSlug(slug);
  const fmTags = Array.isArray(data.tags) ? (data.tags as string[]) : [];
  const metaTags = Array.isArray(meta.tags) ? meta.tags : [];
  const tags = uniqueTags([folderKeyword, ...metaTags, ...fmTags]);

  const title =
    (typeof meta.title === 'string' && meta.title.trim()) ||
    (typeof data.title === 'string' && data.title.trim()) ||
    extractH1Title(content) ||
    fileStem(slug);

  const description =
    (typeof meta.description === 'string' && meta.description.trim()) ||
    (typeof data.description === 'string' && data.description.trim()) ||
    plain.slice(0, 120);

  return {
    slug,
    title,
    description,
    type: (data.type as WikiPage['type']) || 'note',
    status: (data.status as WikiPage['status']) || 'active',
    tags,
    aliases: metadataTerms(meta.aliases, data.aliases),
    keywords: metadataTerms(meta.keywords, data.keywords),
    date,
    // 沒有 updated 欄位時，用 git 最後提交日，才能反映真實「最近更新」
    updated: formatDateField(data.updated) || gitDate,
    priority: data.priority as WikiPage['priority'],
    progress: data.progress as number | undefined,
    targetSkill: data.targetSkill as string | undefined,
    relatedSkills: (data.relatedSkills as string[]) || [],
    body: content,
    html,
    excerpt: plain.slice(0, 200),
  };
}

export function getAllWikiPages(): WikiPage[] {
  if (!fs.existsSync(WIKI_DIR)) return [];

  const collectFiles = (dir: string, prefix = ''): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        files.push(...collectFiles(path.join(dir, entry.name), rel));
      } else if (isSiteWikiMarkdown(entry.name)) {
        files.push(rel);
      }
    }
    return files;
  };

  const files = collectFiles(WIKI_DIR);

  return files
    .map((file) => {
      const slug = file.replace(/\.md$/, '');
      return parseWikiFile(path.join(WIKI_DIR, file), slug);
    })
    .sort((a, b) => {
      // 最新在上：優先 updated，否則 date
      const ta = new Date(a.updated || a.date).getTime();
      const tb = new Date(b.updated || b.date).getTime();
      return tb - ta;
    });
}

export function getWikiPage(slug: string | string[] | undefined): WikiPage | undefined {
  const normalized = normalizeWikiSlug(slug);
  if (!normalized) return undefined;
  if (!isSiteWikiMarkdown(`${normalized}.md`)) return undefined;

  const root = path.resolve(WIKI_DIR);
  const filePath = path.resolve(root, `${normalized}.md`);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) return undefined;

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return undefined;
  }
  if (!stat.isFile()) return undefined;

  return parseWikiFile(filePath, normalized);
}

/**
 * 由 page slug 組出巢狀資料夾樹（資料夾在前、檔案沿用傳入順序＝預設最新在上）。
 */
export function getWikiFolderTree(pages: WikiPage[]): WikiTreeNode[] {
  interface DirBuild {
    node: WikiTreeDirNode;
    dirs: Map<string, DirBuild>;
    files: WikiTreeFileNode[];
  }

  const makeDir = (name: string, dirPath: string): DirBuild => ({
    node: { type: 'dir', name, path: dirPath, children: [] },
    dirs: new Map(),
    files: [],
  });

  const root = makeDir('', '');

  for (const page of pages) {
    const segments = page.slug.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) continue;

    let cursor = root;
    const walked: string[] = [];
    for (const segment of segments) {
      walked.push(segment);
      let next = cursor.dirs.get(segment);
      if (!next) {
        next = makeDir(segment, walked.join('/'));
        cursor.dirs.set(segment, next);
      }
      cursor = next;
    }

    cursor.files.push({
      type: 'file',
      name: `${fileName}.md`,
      path: `${page.slug}.md`,
      slug: page.slug,
      title: page.title,
    });
  }

  const collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });

  const flatten = (dir: DirBuild): WikiTreeNode[] => {
    const dirs = [...dir.dirs.values()].sort((a, b) => collator.compare(a.node.name, b.node.name));
    for (const child of dirs) {
      child.node.children = flatten(child);
    }
    return [...dirs.map((d) => d.node), ...dir.files];
  };

  return flatten(root);
}

/**
 * 直接掃描 wiki/ 磁碟樹（含尚無筆記的空資料夾），供 WikiNB 瀏覽頁使用。
 */
export function getWikiDiskTree(dir = WIKI_DIR, prefix = ''): WikiTreeNode[] {
  if (!fs.existsSync(dir)) return [];
  const collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });
  const dirs: WikiTreeDirNode[] = [];
  const files: WikiTreeFileNode[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      dirs.push({
        type: 'dir',
        name: entry.name,
        path: rel,
        children: getWikiDiskTree(abs, rel),
      });
    } else if (isSiteWikiMarkdown(entry.name)) {
      const slug = rel.replace(/\.md$/i, '');
      let title = slug;
      try {
        title = parseWikiFile(abs, slug).title;
      } catch {
        /* ignore */
      }
      files.push({
        type: 'file',
        name: entry.name,
        path: rel,
        slug,
        title,
      });
    }
  }

  dirs.sort((a, b) => collator.compare(a.name, b.name));
  files.sort((a, b) => collator.compare(a.name, b.name));
  return [...dirs, ...files];
}

export function getAllTags(pages: WikiPage[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const page of pages) {
    for (const tag of page.tags) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

export function getSearchIndex(pages: WikiPage[]) {
  // 維持呼叫端排序（預設最新在上）
  return pages.map((p) => ({
    slug: p.slug,
    folder: parentFolder(p.slug),
    folderKeyword: folderKeywordFromSlug(p.slug),
    filename: fileStem(p.slug),
    title: p.title,
    description: p.description,
    type: p.type,
    tags: p.tags,
    date: p.date,
    updated: p.updated,
    html: p.html,
    ...indexWikiSections(p.body),
  }));
}

export function getPagesByType(pages: WikiPage[], type: WikiPage['type']) {
  return pages.filter((p) => p.type === type);
}
