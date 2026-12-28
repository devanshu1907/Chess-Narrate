import { track } from './events';

// Hands a link to the device's own share menu, or copies it where there is none
export const hasShareMenu = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt('Copy this:', text); // the browser wouldn't let us copy
    return false;
  }
}

// For links to a game. Resolves to true if the link was copied, so the button can say so. The share menu speaks for itself.
export async function sendLink(url: string): Promise<boolean> {
  if (hasShareMenu()) {
    try {
      await navigator.share({ url });
      track('link_shared', {});
      return false;
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return false; // they closed it
    }
  }
  const isCopied = await copyText(url);
  if (isCopied) track('link_shared', {});
  return isCopied;
}
