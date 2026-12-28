// An email about a problem, with what we need to know already in it. Nothing is sent until the visitor sends it.
export const problemMail = (page: string, browser: string) =>
  `mailto:support@chessnarrate.com?subject=${encodeURIComponent('Something is wrong')}&body=${encodeURIComponent(
    `What I did:\r\n\r\nWhat happened:\r\n\r\n\r\nPage: ${page}\r\nBrowser: ${browser}`,
  )}`;
