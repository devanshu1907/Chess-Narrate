// How a line is spelled for Cloudflare's voices. They read "f7" as "ff", so every square is written out.
// The odd spellings of the letters are the ones the makers of the voices recommend.
const LETTERS: Record<string, string> = {
  a: 'Eigh', b: 'Beee', c: 'Sea', d: 'Deee', e: 'Eeeee', f: 'Eff', g: 'Geee', h: 'Aitch',
};
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

export const sayable = (line: string) =>
  line.replace(/\b([a-h])([1-8])\b/g, (_, letter, number) => `${LETTERS[letter]} ${NUMBERS[number - 1]}`);
