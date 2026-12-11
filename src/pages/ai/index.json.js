import { getAllWikiPages } from '../../lib/wiki.ts';
import { isPublicWikiPage } from '../../../worker/wiki-catalog.js';

export function GET() {
  const index = getAllWikiPages().filter(isPublicWikiPage).map(page => ({
    slug: page.slug,
    title: page.title,
    description: page.description,
    tags: page.tags,
    aliases: page.aliases,
    keywords: page.keywords,
    updated: page.updated || page.date,
    excerpt: Array.from(page.excerpt).slice(0, 48).join(''),
  }));
  return Response.json(index);
}
