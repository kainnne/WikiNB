import assert from 'node:assert/strict';
import { buildCatalog, parseSelection } from '../worker/wiki-catalog.js';
import { buildRelevantCorpus } from '../worker/index.js';
import { drawDiscoveryTopics } from '../worker/discovery-topics.js';

const retired = [
  'KCIS/WikiNB-KCIS',
  'KCIS/kcis-ai-navigation',
  'Projects/Knowledge/wikinb-for-kcis',
  'Technical/wikinb-for-kcis/01_prototype_architecture_20260817',
];
const page = (slug) => ({
  slug, title: '標題', description: '摘'.repeat(90), tags: ['TAG_ONLY'], bodyText: 'BODY_ONLY',
});
const hub = 'Projects/Series';
const child = `${hub}/chapter`;
const standalone = 'Projects/Other/note';
const pages = [child, standalone, hub, ...retired, 'AboutMe/other', 'Learning/other'].map(page);
const catalog = buildCatalog(pages);
const entries = catalog.split('\n').map(line => line.split('｜'));
const slugs = entries.map(([slug]) => slug);
assert.equal(catalog, buildCatalog([...pages].reverse()), 'Index order must not affect the cached prefix');
assert.deepEqual(slugs, [hub, child, standalone, 'AboutMe/other', 'Learning/other'].sort());
assert.ok(entries.every(([, title, description]) => title === '標題' && description.length <= 70));
assert.equal(entries.find(([slug]) => slug === child)[2].length, 30);
assert.equal(entries.find(([slug]) => slug === standalone)[2].length, 70);
assert.doesNotMatch(catalog, /BODY_ONLY|TAG_ONLY/);
assert.equal(buildCatalog([{ ...page('Test'), title: '兩行\n標題', description: '包含｜符號' }]),
  'Test｜兩行 標題｜包含|符號');
assert.equal(buildCatalog([]), '');

const large = [page(hub), ...Array.from({ length: 245 }, (_, i) => page(`${hub}/chapter-${i}`))];
const compact = buildCatalog(large);
assert.ok(compact.length <= 12_000, 'The complete catalog fits the selector budget');
assert.equal(compact, buildCatalog([...large].reverse()));
const compactRows = compact.split('\n').map(line => line.split('｜'));
assert.equal(compactRows.length, large.length);
assert.equal(compactRows[0][2].length, 70, 'Keep the parent description when shortening children suffices');
assert.ok(compactRows.slice(1).every(([, , description]) => description.length < 30));
const hugeSlug = 'x'.repeat(12_001);
assert.equal(buildCatalog([page(hugeSlug), page(hub)]), buildCatalog([page(hub)]), 'Slugs must stay whole');

const allowed = new Set(slugs);
const selection = JSON.stringify({ slugs: [retired[0], child, child, 'absent', standalone, hub, 1, ...slugs] });
assert.deepEqual(parseSelection(selection, allowed), [child, standalone, hub, 'AboutMe/other']);
for (const input of ['invalid', 'null', '[]', '{}', '{"slugs":3}', '{"slugs":["absent"]}']) {
  assert.deepEqual(parseSelection(input, allowed), []);
}
const corpus = buildRelevantCorpus(pages, 'Kaine 的其他筆記', 9000, 'project', [retired[0], child, child, standalone]);
const evidence = [...corpus.matchAll(/^筆記：(.+)$/gm)].map(match => match[1]);
assert.deepEqual(evidence.slice(0, 2), [child, standalone], 'Keep validated preferences ahead of keyword matches');
assert.equal(new Set(evidence).size, 4, 'Fill remaining slots from the existing ranking');
assert.ok(!evidence.some(slug => retired.includes(slug)));

for (const sample of [0, 0.35, 0.99]) {
  const first = drawDiscoveryTopics([], () => sample);
  const previous = first.map(topic => topic.id);
  const next = drawDiscoveryTopics(previous, () => sample);
  assert.ok(previous.includes('about'));
  assert.ok(next.every(topic => !previous.includes(topic.id)));
  for (const draw of [first, next]) {
    assert.equal(new Set(draw.map(topic => topic.id)).size, 5);
    assert.deepEqual(new Set(draw.map(topic => topic.category)), new Set(['kaine', 'zwy', 'works']));
  }
}
console.log('OK: deterministic public catalog, size budget, selector validation, preferred retrieval and stratified discovery');
