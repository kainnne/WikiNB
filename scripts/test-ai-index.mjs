import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { isPublicWikiPage } from '../worker/wiki-catalog.js';

// Load the production endpoints through Astro's TS loader dependency, including on Node 20.
const vite = await createServer({
  configFile: false, appType: 'custom',
  server: { middlewareMode: true, ws: false, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const wiki = await vite.ssrLoadModule('/src/lib/wiki.ts');
  const index = await vite.ssrLoadModule('/src/pages/ai/index.json.js');
  const bodies = await vite.ssrLoadModule('/src/pages/ai/pages/[...slug].json.js');
  const publicPages = wiki.getAllWikiPages().filter(isPublicWikiPage);
  const search = wiki.getSearchIndex(publicPages);
  const raw = await index.GET().text();
  const entries = JSON.parse(raw);
  const paths = bodies.getStaticPaths();
  assert.ok(publicPages.length > 0);
  assert.deepEqual(entries.map(p => p.slug), search.map(p => p.slug));
  assert.deepEqual(paths.map(p => p.params.slug), entries.map(p => p.slug));
  assert.ok(Buffer.byteLength(raw) < 100_000, 'Budget applies to uncompressed UTF-8 JSON');
  for (const [i, page] of publicPages.entries()) {
    const { slug, title, description, tags, aliases, keywords } = page;
    const entry = entries[i];
    assert.deepEqual(entry, {
      slug, title, description, tags, ...(aliases && { aliases }), ...(keywords && { keywords }),
      updated: page.updated || page.date, excerpt: entry.excerpt,
    });
    assert.equal(typeof entry.excerpt, 'string');
    assert.ok(Array.from(entry.excerpt).length <= 48);
    const body = await bodies.GET(paths[i]).json();
    assert.deepEqual(body, { bodyText: search[i].bodyText, sections: search[i].sections });
  }
  console.log(`OK: ${entries.length} public page bodies match search exactly, index ${Buffer.byteLength(raw)} bytes`);
} finally {
  await vite.close();
}
