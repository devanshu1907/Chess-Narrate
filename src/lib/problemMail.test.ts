import { expect, it } from 'vitest';
import { problemMail } from './problemMail';

it('fills in the page and the browser, with nothing cut off at an &', () => {
  const page = 'https://chessnarrate.com/g/?m=abc&w=Anna&b=Ben';
  const mail = new URL(problemMail(page, 'Firefox/140'));
  expect(mail.pathname).toBe('support@chessnarrate.com');
  expect([...mail.searchParams.keys()]).toEqual(['subject', 'body']);
  expect(mail.searchParams.get('body')).toContain(`Page: ${page}\r\nBrowser: Firefox/140`);
});
