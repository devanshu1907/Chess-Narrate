// Every page that a visitor can walk to, and where its link stands. The header and the footer are built from this,
// and siteMap.test.ts fails when a page is missing here or a link leads nowhere.
// Addresses end in a slash because the host redirects the ones that don't.
import { GUIDES } from './guides';

export interface PageLink { href: string; label: string }

// #open shows the box for a username or a game. See ChessInterface.
export const HEADER: PageLink[] = [
  { href: '/#open', label: 'Review a Game' },
  { href: '/stories/', label: 'Stories' },
  { href: '/season/', label: 'Your Season' },
  { href: '/learn/', label: 'How It Works' },
  { href: '/about/', label: 'About' },
  { href: '/contact/', label: 'Contact' },
];

export const FOOTER: PageLink[] = [
  { href: '/stories/', label: 'Stories' },
  { href: '/season/', label: 'Your Season' },
  ...GUIDES.map(({ href, short }) => ({ href, label: short })),
  { href: '/learn/', label: 'How It Works' },
  { href: '/about/', label: 'About Us' },
  { href: '/contact/', label: 'Contact' },
  { href: '/terms/', label: 'Terms' },
  { href: '/privacy/', label: 'Privacy Policy' },
];

// True on the page itself and on the pages below it, such as a story below Stories
export const isWithin = (path: string, href: string) => !href.includes('#') && `${path.replace(/\/$/, '')}/`.startsWith(href);
