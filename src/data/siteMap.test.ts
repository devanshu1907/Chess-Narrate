import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { FOOTER, HEADER, isWithin } from './siteMap';
import { STORIES } from './stories';

const links = [...HEADER, ...FOOTER].map(({ href }) => href);
const pageFor = (href: string) => {
  const path = href.replace(/#.*/, '').replace(/^\/|\/$/g, '');
  return [`src/pages/${path || 'index'}.astro`, `src/pages/${path}/index.astro`].some((file) => existsSync(file));
};

it('leads somewhere from every link in the header and the footer', () => {
  for (const href of links) expect(pageFor(href), href).toBe(true);
});

it('has a link to every page that a visitor can walk to', () => {
  // The error pages, and the two that only open from a link someone sent. evaluate-helper is a local tool.
  const unlisted = ['404', '500', 'g', 'v', 'index', 'evaluate-helper'];
  const pages = readdirSync('src/pages').filter((name) => name.endsWith('.astro')).map((name) => name.replace('.astro', ''));
  for (const page of pages.filter((name) => !unlisted.includes(name))) expect(links, page).toContain(`/${page}/`);
  expect(links).toContain('/stories/');
});

it('has a page behind every link written in a page or a component', () => {
  const files = ['src/pages', 'src/pages/stories', 'src/components', 'src/layouts']
    .flatMap((folder) => readdirSync(folder).filter((name) => /\.(astro|tsx)$/.test(name)).map((name) => `${folder}/${name}`));
  for (const file of files) {
    for (const [, href] of readFileSync(file, 'utf8').matchAll(/href=["'](\/[^"'.]*)["']/g)) {
      expect(pageFor(href), `${href} in ${file}`).toBe(true);
      expect(href.replace(/#.*/, '').endsWith('/'), `${href} in ${file} ends in a slash`).toBe(true);
    }
  }
});

it('marks a story as part of Stories, and nothing as part of the homepage links', () => {
  expect(isWithin(`/stories/${STORIES[0].slug}`, '/stories/')).toBe(true);
  expect(isWithin('/stories', '/stories/')).toBe(true);
  expect(isWithin('/about/', '/stories/')).toBe(false);
  expect(isWithin('/', '/#open')).toBe(false);
});
