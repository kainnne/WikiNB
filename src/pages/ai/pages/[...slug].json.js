import { getAllWikiPages } from '../../../lib/wiki.ts';
import { indexWikiSections } from '../../../lib/wiki-sections.js';
import { isPublicWikiPage } from '../../../../worker/wiki-catalog.js';

export function getStaticPaths() {
  return getAllWikiPages().filter(isPublicWikiPage).map(({ slug, body }) => ({
    params: { slug },
    props: { body },
  }));
}

export function GET({ props }) {
  return Response.json(indexWikiSections(props.body));
}
