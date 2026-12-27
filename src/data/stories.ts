// Famous Chess Games — Story Mode Data
// All PGNs are public domain historical games

export type MoveQuality =
  | 'brilliant'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'interesting'
  | 'unclear'
  | 'dubious'
  | 'mistake'
  | 'blunder'
  | 'only_move';

export interface MoveStats {
  brilliant: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  interesting: number;
  unclear: number;
  dubious: number;
  mistake: number;
  blunder: number;
  only_move: number;
}

export interface StoryGame {
  slug: string;
  title: string;
  subtitle: string;
  year: number;
  description: string;
  pgn: string;
  challengeMoves: number[]; // 0-indexed move positions where "guess the move" pauses
  challengeHints: Record<number, string>; // Hints for each challenge position
  badge: {
    name: string;
    icon: string;
  };
  // Pre-computed move classifications from Stockfish analysis
  moveClassifications: MoveQuality[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteStats: MoveStats;
  blackStats: MoveStats;
}

export const STORIES: StoryGame[] = [
  {
    slug: 'immortal-game',
    title: 'The Immortal Game',
    subtitle: 'Adolf Anderssen vs Lionel Kieseritzky',
    year: 1851,
    description:
      'A casual game, played in London in 1851 while the great international tournament was on. It showcases one of the most audacious attacking displays in chess history. Anderssen sacrificed both rooks, a bishop, and his queen — then delivered checkmate with just three minor pieces. It earned the title "Immortal" because its brilliance transcends time.',
    pgn: '1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7#',
    challengeMoves: [16, 40, 44],
    challengeHints: {
      16: 'White needs to centralize a powerful piece. Which knight can leap to a dominant outpost?',
      40: 'The rook is gone, but what spectacular check opens the floodgates?',
      44: 'All the sacrifices lead to this. How does White deliver the killing blow?',
    },
    badge: {
      name: 'Immortal Survivor',
      icon: '⚔️',
    },
    moveClassifications: ["book","book","book","book","book","unclear","best","dubious","best","book","best","best","good","dubious","dubious","best","best","unclear","good","dubious","best","mistake","best","best","best","good","best","best","best","best","best","mistake","dubious","best","blunder","blunder","good","best","best","blunder","brilliant","only_move","brilliant","best","brilliant"],
    whiteAccuracy: 89,
    blackAccuracy: 74,
    whiteStats: { brilliant: 3, best: 11, excellent: 0, good: 3, book: 3, interesting: 0, dubious: 2, mistake: 0, blunder: 1, only_move: 0, unclear: 0 },
    blackStats: { brilliant: 0, best: 8, excellent: 0, good: 1, book: 3, interesting: 0, dubious: 3, mistake: 2, blunder: 2, only_move: 1, unclear: 2 },
  },
  {
    slug: 'evergreen-game',
    title: 'The Evergreen Game',
    subtitle: 'Adolf Anderssen vs Jean Dufresne',
    year: 1852,
    description:
      'Another masterpiece by Anderssen, this game earned the title "Evergreen" because its beauty remains forever fresh. Featuring a stunning queen sacrifice followed by a devastating discovered double check, this game is a textbook example of Romantic-era attacking chess at its finest.',
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7#',
    challengeMoves: [32, 40, 42],
    challengeHints: {
      32: 'A knight can create havoc with a forcing check. Where does it strike?',
      40: 'Time for the most powerful piece to make its exit. What stunning sacrifice clears the way?',
      42: 'The queen is captured but the attack rages on. Which discovered attack finishes the job?',
    },
    badge: {
      name: 'Evergreen Scholar',
      icon: '🌿',
    },
    moveClassifications: ["book","book","book","book","book","unclear","good","best","best","unclear","best","best","unclear","good","best","best","best","best","good","best","good","mistake","best","best","best","good","best","dubious","best","mistake","best","good","blunder","best","best","best","blunder","mistake","best","blunder","brilliant","best","brilliant","best","brilliant","best","brilliant"],
    whiteAccuracy: 88,
    blackAccuracy: 79,
    whiteStats: { brilliant: 4, best: 11, excellent: 0, good: 3, book: 3, interesting: 0, dubious: 0, mistake: 0, blunder: 2, only_move: 0, unclear: 1 },
    blackStats: { brilliant: 0, best: 11, excellent: 0, good: 3, book: 2, interesting: 0, dubious: 1, mistake: 3, blunder: 1, only_move: 0, unclear: 2 },
  },
  {
    slug: 'opera-game',
    title: 'The Opera Game',
    subtitle: 'Paul Morphy vs Duke of Brunswick & Count Isouard',
    year: 1858,
    description:
      'Played during an opera performance in Paris, this game by the legendary Paul Morphy is a masterclass in rapid piece development and open-file tactics. While his opponents moved the same pieces repeatedly, Morphy developed every piece with purpose and finished the game in just 17 moves with an elegant queen sacrifice.',
    pgn: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#',
    challengeMoves: [24, 28, 30],
    challengeHints: {
      24: 'White has castled queenside and has total development advantage. Which rook sacrifice tears open the position?',
      28: 'Black\'s rook on d7 is pinned to the king. Which bishop capture comes with check and sets up the final combination?',
      30: 'The most beautiful move of the game. What stunning queen sacrifice leads to checkmate?',
    },
    badge: {
      name: 'Opera Virtuoso',
      icon: '🎭',
    },
    moveClassifications: ["book","book","book","book","book","book","best","book","best","best","excellent","dubious","best","best","dubious","best","best","dubious","best","dubious","best","mistake","best","good","best","best","best","mistake","blunder","blunder","brilliant","only_move","brilliant"],
    whiteAccuracy: 91,
    blackAccuracy: 74,
    whiteStats: { brilliant: 2, best: 9, excellent: 1, good: 0, book: 3, interesting: 0, dubious: 1, mistake: 0, blunder: 1, only_move: 0, unclear: 0 },
    blackStats: { brilliant: 0, best: 4, excellent: 0, good: 1, book: 4, interesting: 0, dubious: 3, mistake: 2, blunder: 1, only_move: 1, unclear: 0 },
  },
  {
    slug: 'game-of-the-century',
    title: 'The Game of the Century',
    subtitle: 'Donald Byrne vs Bobby Fischer',
    year: 1956,
    description:
      'A 13-year-old Bobby Fischer played this jaw-dropping game against one of America\'s top players. Fischer sacrificed his queen on move 17, then proceeded to methodically dismantle his opponent\'s position with a brilliant combination that chess critics dubbed "The Game of the Century." It announced Fischer as a chess prodigy of extraordinary talent.',
    pgn: '1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2#',
    challengeMoves: [25, 31, 33],
    challengeHints: {
      25: 'Fischer\'s knight can make a devastating capture. Which pawn falls to open the position?',
      31: 'The rook enters with check, forcing White\'s king to flee. Where does the rook go?',
      33: 'Fischer allows his queen to be captured! What quiet bishop move sets up the windmill?',
    },
    badge: {
      name: 'Century Legend',
      icon: '👑',
    },
    moveClassifications: ["book","book","book","book","book","book","book","book","good","book","unclear","unclear","best","best","best","good","unclear","unclear","good","best","good","best","best","best","best","best","best","best","best","best","excellent","best","best","best","mistake","best","best","best","only_move","best","best","best","only_move","best","best","best","best","good","best","best","good","good","mistake","best","excellent","mistake","mistake","best","best","excellent","excellent","best","best","good","excellent","best","mistake","best","mistake","mistake","best","best","only_move","best","only_move","best","only_move","brilliant","only_move","brilliant","only_move","brilliant"],
    whiteAccuracy: 88,
    blackAccuracy: 93,
    whiteStats: { brilliant: 0, best: 15, excellent: 4, good: 4, book: 4, interesting: 0, dubious: 0, mistake: 5, blunder: 0, only_move: 7, unclear: 2 },
    blackStats: { brilliant: 3, best: 24, excellent: 1, good: 4, book: 5, interesting: 0, dubious: 0, mistake: 2, blunder: 0, only_move: 0, unclear: 2 },
  },
  {
    slug: 'kasparovs-immortal',
    title: 'Kasparov\'s Immortal',
    subtitle: 'Garry Kasparov vs Veselin Topalov',
    year: 1999,
    description:
      'Played at the Wijk aan Zee super-tournament, this game features one of the most incredible king walks in chess history. Kasparov sacrificed a rook to drag Topalov\'s king out of its castled corner, then chased it across the whole board to e1, deep in White\'s own camp. Widely regarded as one of the greatest games ever played.',
    pgn: '1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0',
    challengeMoves: [46, 50, 52],
    challengeHints: {
      46: 'Black\'s king has nowhere safe to hide. Which rook sacrifice rips open the center?',
      50: 'The black king has fled to b6. What piece checks to keep the hunt going?',
      52: 'An audacious pawn move puts the king in the open. What gives check and maintains the mating net?',
    },
    badge: {
      name: 'Immortal Tactician',
      icon: '🔥',
    },
    moveClassifications: ["book","book","book","book","book","book","unclear","book","unclear","book","unclear","best","good","best","best","best","best","unclear","best","best","good","good","good","good","good","good","good","best","unclear","unclear","unclear","best","unclear","unclear","unclear","unclear","best","best","unclear","best","best","best","best","best","best","best","best","mistake","best","best","best","best","best","best","best","best","best","best","best","best","best","best","best","only_move","dubious","best","best","best","best","best","best","best","best","best","best","best","best","best","best","good","best","best","best","mistake","best","good","best"],
    whiteAccuracy: 91,
    blackAccuracy: 92,
    whiteStats: { brilliant: 0, best: 27, excellent: 0, good: 5, book: 3, interesting: 0, dubious: 1, mistake: 0, blunder: 0, only_move: 0, unclear: 8 },
    blackStats: { brilliant: 0, best: 26, excellent: 0, good: 5, book: 5, interesting: 0, dubious: 0, mistake: 2, blunder: 0, only_move: 1, unclear: 4 },
  },
  {
    slug: 'deep-blue-vs-kasparov',
    title: 'Deep Blue vs Kasparov',
    subtitle: 'Deep Blue vs Garry Kasparov, Game 6',
    year: 1997,
    description:
      'The decisive game that ended the historic rematch between IBM\'s Deep Blue and world champion Garry Kasparov. For the first time in history, a computer defeated a reigning world chess champion in a full match. Kasparov, shaken by earlier games, collapsed in just 19 moves in this final encounter — a moment that changed the relationship between humans and machines forever.',
    pgn: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7 5. Ng5 Ngf6 6. Bd3 e6 7. N1f3 h6 8. Nxe6 Qe7 9. O-O fxe6 10. Bg6+ Kd8 11. Bf4 b5 12. a4 Bb7 13. Re1 Nd5 14. Bg3 Kc8 15. axb5 cxb5 16. Qd3 Bc6 17. Bf5 exf5 18. Rxe7 Bxe7 19. c4 1-0',
    challengeMoves: [14, 18, 36],
    challengeHints: {
      14: 'Deep Blue\'s knight makes a shocking sacrifice. Which square does it attack to tear open the king\'s defenses?',
      18: 'The bishop delivers a stunning check that displaces the king permanently. Where does it go?',
      36: 'A quiet pawn push that seals Black\'s fate. What move ends all resistance?',
    },
    badge: {
      name: 'Machine Witness',
      icon: '🤖',
    },
    moveClassifications: ["book","book","book","book","book","best","best","unclear","unclear","best","best","best","best","mistake","best","good","best","best","best","best","best","excellent","excellent","best","best","good","best","excellent","best","best","best","good","best","best","best","interesting","best"],
    whiteAccuracy: 98,
    blackAccuracy: 89,
    whiteStats: { brilliant: 0, best: 14, excellent: 1, good: 0, book: 3, interesting: 0, dubious: 0, mistake: 0, blunder: 0, only_move: 0, unclear: 1 },
    blackStats: { brilliant: 0, best: 8, excellent: 2, good: 3, book: 2, interesting: 1, dubious: 0, mistake: 1, blunder: 0, only_move: 0, unclear: 1 },
  },
];

export function getStoryBySlug(slug: string): StoryGame | undefined {
  return STORIES.find((s) => s.slug === slug);
}
