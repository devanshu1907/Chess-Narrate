// Puts the players and the position in a shared game's preview tags. Chat apps don't run the page's JavaScript,
// so it has to happen on Cloudflare. If this fails, the page is served as it was built.
import { previewTags } from '../../src/lib/preview';

interface Context {
  request: Request;
  next: () => Promise<Response>;
  passThroughOnException: () => void;
}

export async function onRequestGet({ request, next, passThroughOnException }: Context) {
  passThroughOnException();
  const page = await next();
  if (!page.headers.get('Content-Type')?.includes('text/html')) return page;

  // The page's own <title> stays as it is: Google Analytics reads that, and it isn't sent players' names
  const tags = previewTags(new URL(request.url));
  return new HTMLRewriter()
    .on('meta', {
      element(meta) {
        const value = tags[meta.getAttribute('property') ?? meta.getAttribute('name') ?? ''];
        if (value) meta.setAttribute('content', value.replaceAll('&', '&amp;')); // it escapes quotes itself
      },
    })
    // It leaves out the game, and some apps would fetch that address instead
    .on('link[rel="canonical"]', { element: (link) => link.remove() })
    .transform(page);
}
