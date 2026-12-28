// The little that pages need to offer a choice of styles, without the words themselves (those are in style.ts)
export interface StyleInfo {
  id: string; // the name of its file
  name: string;
  language: string; // like "en" or "es"
}

export const CLASSIC_ID = 'classic';

export const isStyleId = (id: string) => /^[a-z0-9-]{1,40}$/.test(id);
export const styleAddress = (id: string) => `/styles/${id}.txt`;
