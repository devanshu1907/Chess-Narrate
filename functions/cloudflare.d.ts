// The few things the functions use that only exist on Cloudflare
declare module '*.bin' {
  const file: ArrayBuffer;
  export default file;
}

interface RewriterElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  remove(): void;
}

declare class HTMLRewriter {
  on(selector: string, handler: { element(element: RewriterElement): void }): this;
  transform(response: Response): Response;
}
