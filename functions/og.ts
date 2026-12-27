// The picture in a shared game's link preview, like /og?p=...&w=...&b=... Runs on Cloudflare.
import artFile from '../src/data/preview-art.bin';
import { drawPreview, openArt } from '../src/lib/previewImage';

const art = openArt(artFile);

export async function onRequestGet({ request }: { request: Request }) {
  const url = new URL(request.url);
  const picture = await drawPreview(art, url.searchParams);
  if (!picture) return Response.redirect(new URL('/og-image.png', url).href, 302);
  return new Response(picture, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=604800',
      'X-Robots-Tag': 'noindex',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  });
}
