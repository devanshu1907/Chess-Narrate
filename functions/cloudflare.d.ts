// The few things the functions use that only exist on Cloudflare
declare module '*.bin' {
  const file: ArrayBuffer;
  export default file;
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<{ results: unknown[] }[]>;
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

interface Ai {
  run(model: string, input: Record<string, unknown>, options: { returnRawResponse: true }): Promise<Response>;
}
