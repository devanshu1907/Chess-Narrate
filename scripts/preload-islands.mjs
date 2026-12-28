// Lists each page's scripts in its <head>. Otherwise the browser finds them one after another, each only
// once the one before has arrived, and on a slow phone that takes seconds.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';

const ISLAND = /(?:component|renderer)-url="(\/_astro\/[^"]+\.js)"/g;
const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'](\.\/[^"']+\.js)["']/g; // import("...") waits until it is needed

export default function preloadIslands() {
  return {
    name: 'preload-islands',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const imports = new Map(); // script -> the ones it can't start without
        const importsOf = async (url) => {
          if (!imports.has(url)) {
            const code = await readFile(new URL(`.${url}`, dir), 'utf8');
            imports.set(url, [...code.matchAll(STATIC_IMPORT)].map(([, path]) => posix.join(posix.dirname(url), path)));
          }
          return imports.get(url);
        };

        let count = 0;
        const files = await readdir(dir, { recursive: true });
        for (const file of files.filter((name) => name.endsWith('.html'))) {
          const page = new URL(file.replaceAll('\\', '/'), dir);
          const html = await readFile(page, 'utf8');
          const scripts = new Set([...html.matchAll(ISLAND)].map(([, url]) => url));
          for (const url of scripts) for (const needed of await importsOf(url)) scripts.add(needed); // a Set also visits what is added
          if (scripts.size === 0) continue;
          const links = [...scripts].map((url) => `<link rel="modulepreload" href="${url}">`).join('');
          await writeFile(page, html.replace('</head>', () => `${links}</head>`));
          count++;
        }
        logger.info(`Scripts listed up front on ${count} pages`);
      },
    },
  };
}
