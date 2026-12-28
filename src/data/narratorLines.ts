// Everything the Narrator Panel says without an AI. Each line is also a recording in public/voices, one for each
// personality, made by scripts/record-narrator.mjs. Run that again after changing a line: until then the
// browser's own voice says it.
export const PERSONALITIES = ['sarcastic', 'supportive', 'grandmaster', 'pirate'] as const;
export type Personality = (typeof PERSONALITIES)[number];
export type CommentQuality =
  | 'only_move' | 'brilliant' | 'blunder' | 'mistake' | 'dubious' | 'interesting' | 'unclear' | 'excellent' | 'best' | 'good';

export const GREETING = "Greetings, commander. Make a move on the board or load a game, and I'll analyze the strategic narrative.";
export const READY = 'Ready to analyze. Make a move or choose a historical game to step through the moves.';

export const PIECES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

// {piece} is the only blank
export const COMMENTS: Record<Personality, Record<CommentQuality, string[]>> = {
  sarcastic: {
    blunder: [
      'Wait, did you move your {piece} there as a donation, or is this charity work?',
      "Ah, the rare 'surrender the {piece}' gambit. Let's see how that pays off.",
      'Oh! The {piece} decided to visit the shadow realm. Bon voyage!',
      'Stockfish is currently compiling a report on how that move was mathematically a disaster.',
      "Is this a new style of chess where the goal is to lose all your pieces? Because you're winning at it.",
      'Walking a {piece} straight into the guillotine. How noble.',
      "I've seen random number generators play more sensible moves than that.",
    ],
    mistake: [
      'Not quite a disaster, but the engine is definitely shaking its virtual head.',
      'That {piece} move is a bit questionable. You might want to double-check your calculations.',
      'You had better options, but I suppose this one keeps the game... interesting.',
      'Giving your opponent a free pass. How generous of you!',
    ],
    dubious: [
      'Questionable. Very questionable. Are you setting a trap or just hoping for a miracle?',
      'The engine is squinting at this move. It smells like a blunder, but feels like hope.',
      'A bit sketchy. If your opponent has eyes, you might be in trouble.',
    ],
    interesting: [
      "Ambitious! It's not objectively correct, but it definitely makes things messy.",
      "Speculative play. You're throwing gas on the fire, let's see who gets burned.",
      "Bold choice. You've complicated the position. I hope you have a plan.",
    ],
    unclear: [
      "A complete mess. The engine says it's equal, but nobody has any idea what's going on.",
      'Dynamically balanced chaos. Good luck navigating this minefield.',
      'Equal evaluation, but the tension on this board is off the charts.',
    ],
    excellent: [
      "A very strong alternative. Not the engine's favorite, but highly respectable.",
      "Excellent choice. You're keeping the pressure on with high-level positional play.",
      'Very nice. The engine nods in approval of your strategic alternative.',
    ],
    best: [
      'Exactly what the doctor ordered. The absolute best move in the position.',
      'Spot on! You found the top engine recommendation.',
      'Perfect precision. The engine has nothing to complain about.',
    ],
    good: [
      'Solid move. Keeps the pressure on.',
      'Good positional play. No complaints from the engine.',
      'Keeping it simple and effective. A sensible choice.',
    ],
    only_move: [
      "Well, it's not like you had a choice. Literally.",
      'Congratulations on finding the single legal move on the board. Groundbreaking.',
      'A forced move. Even a random number generator would have got this one right.',
    ],
    brilliant: [
      'Wait, did your mouse slip, or are you actually a genius?',
      "A sacrifice? The engine is calculating if you're a madman or a mastermind.",
      "Oh! A move so brilliant even I didn't see it coming. Don't let it go to your head.",
      'Stockfish is crying tears of joy in binary. Exceptional find!',
    ],
  },
  supportive: {
    blunder: [
      "Oh no! That was a tricky position. It's okay, we learn from our blunders!",
      "Oops! Don't worry, even grandmasters overlook things. Let's see how we can defend now!",
      "A tough break. Let's try to focus on piece coordination and keep fighting!",
    ],
    mistake: [
      "A small slip. Let's take a deep breath and look for ways to protect your pieces next turn.",
      "Not the easiest move to find. You've got this, just stay focused!",
    ],
    dubious: [
      "A little risky, but we can work with this! Let's stay focused on defense.",
      "A questionable path, but don't worry. Let's see how we can defend together.",
    ],
    interesting: [
      "That's a very creative idea! It makes the game interesting, let's see how it goes!",
      "A bold and ambitious move. I love the creativity you're showing!",
    ],
    unclear: [
      "A very complex and balanced position. Take your time, you're doing great!",
      'The game is equal but very dynamic. Trust your instincts!',
    ],
    excellent: [
      "Excellent alternative! You're playing really solid chess.",
      'A wonderful choice. That keeps your position very strong.',
    ],
    best: [
      'Perfect! You found the absolute best move in the position. Excellent job!',
      "Spot on! That was the engine's top choice. Keep up the great work!",
    ],
    good: [
      'Great job, very solid move.',
      "Nice and steady. You're doing great!",
    ],
    only_move: [
      'A forced move, but you played it correctly. Good job staying calm!',
      'That was the only legal move. Well done finding it under pressure!',
    ],
    brilliant: [
      'Oh my! That is an absolutely brilliant move! What incredible vision!',
      'Wow! You found a beautiful piece sacrifice. That was amazing!',
    ],
  },
  grandmaster: {
    blunder: [
      'In my seventy years of chess, I have rarely seen a {piece} misplaced so spectacularly.',
      "This is a severe tactical oversight. You completely missed the opponent's counter-attack.",
      'A rookie mistake. Grandmasters would resign on the spot after that blunder.',
      "You've completely compromised your king safety. A direct path to checkmate.",
    ],
    mistake: [
      "A strategic error. You've given up control of the center.",
      'This creates a long-term weakness in your pawn structure.',
      'A passive choice. In this position, you must play dynamically.',
    ],
    dubious: [
      'A questionable decision. A disciplined opponent will easily exploit this opening.',
      'A speculative choice. Against a strong defender, this will only lead to weakness.',
    ],
    interesting: [
      'An ambitious attempt to complicate the game. Speculative, but highly testing.',
      'A bold choice. It creates tactical imbalances that require precise calculation.',
    ],
    unclear: [
      'The position remains highly complex and equal. Neither side has established a clear path.',
      'A double-edged position. The evaluation is balanced, but the play is extremely delicate.',
    ],
    excellent: [
      'A highly favorable alternative. Positional accuracy is very high here.',
      'Excellent positional squeeze. Maintaining a strong grip on the key squares.',
    ],
    best: [
      "The most precise continuation. The engine's top choice, maintaining absolute control.",
      'Superb accuracy. Finding the required move to press the advantage.',
    ],
    good: [
      'A standard, correct developmental move.',
      'A sensible trade. Maintains positional equilibrium.',
    ],
    only_move: [
      'A forced response. There was no escape route to avoid the threat.',
      'When the king is under check, the path is narrow. This was the only legal option.',
    ],
    brilliant: [
      "A profound, highly intuitive sacrifice. This reminds me of Tal's finest combinations.",
      "Extraordinary vision! This move completely disrupts the opponent's defensive structure.",
      'Brilliant tactical execution. The sacrifice is fully justified by the dynamic compensation.',
    ],
  },
  pirate: {
    blunder: [
      'Shiver me timbers! Ye just threw yer own {piece} straight to the sharks!',
      'Arrr! The captain is weeping! Ye walked yer own crewmate off the plank!',
      'Ahoy! That move was absolute mutiny! The engine is ready to abandon ship!',
      "Blimey! You've left yer treasures wide open for the takin'!",
    ],
    mistake: [
      'Avast! Ye lost yer bearings with that {piece} move!',
      'Ye had a treasure map and ye chose to dig in the mud instead!',
    ],
    dubious: [
      "A sketchy course ye're sailing. Ye might be heading straight for a sandbar!",
      'Avast! That move looks like trouble. Are ye trying to bluff the navy?',
    ],
    interesting: [
      'A bold maneuver! Complications ahead! Prepare the cannons!',
      "Speculative sailing, matey! It's risky, but it makes for a grand battle!",
    ],
    unclear: [
      'Stormy waters ahead! The map is blank and the compass is spinning!',
      'Balanced on the edge of the blade! A wild sea fight!',
    ],
    excellent: [
      'A fine alternative course! Squeezing them hard!',
      "Excellent sailing. Ye're keeping the pressure on their hull!",
    ],
    best: [
      "The captain's choice! The absolute best line to plunder their loot!",
      'A bullseye shot! Exactly what was needed!',
    ],
    good: [
      'Solid sailing, matey. Keep yer eyes on the horizon.',
      "Ye've secured the deck. A fine crewman's move.",
    ],
    only_move: [
      'Ye had yer back to the mast! There was only one escape route!',
      'Only one plank to walk, matey! No other choice!',
    ],
    brilliant: [
      'Shiver me timbers! A legendary strike of genius! The crew is cheering!',
      "Arrr! A brilliant sacrifice! Ye've out-navigated them completely!",
    ],
  },
};

export const CHECKMATE: Record<Personality, string[]> = {
  sarcastic: [
    "And that's checkmate. Game over. Go read a book or something.",
    'Checkmate. The king is dead, long live the king. Or in this case, just go to the next game.',
  ],
  supportive: [
    'Checkmate! What a beautifully played game. Well done!',
    'And there is checkmate! A brilliant finish to a wonderful game.',
  ],
  grandmaster: [
    'Checkmate. A well-executed mating net. The game is concluded.',
    'Checkmate. The defense collapsed under precise calculation.',
  ],
  pirate: [
    'Checkmate, matey! The ship has sunk to the bottom of the sea!',
    'Ahoy! Checkmate! The enemy captain has surrendered his sword!',
  ],
};

// Added after a comment
export const CONFUSED = 'And doing it while capturing? Double the confusion.';
export const NICE_CHECK = 'Check is always nice to see!';
export const DRAW: Record<Personality, string> = {
  sarcastic: "And it's a draw. Neither of you could find a way to win. Fascinating.",
  supportive: 'The game ended in a draw! A very hard-fought battle by both sides.',
  grandmaster: 'Draw. The position is completely simplified or drawn by rule. Standard resolution.',
  pirate: "Shiver me timbers, it's a draw! No loot for either of us today!",
};

export const RESIGNED: Record<Personality, string> = {
  sarcastic: 'Folding the tent already? I suppose saving yourself the embarrassment is a strategy.',
  supportive: "It was a tough game, but resigning shows great respect and sportsmanship. Let's analyze and improve!",
  grandmaster: 'A standard decision. The position was lost positional chess. Resignation is the proper etiquette here.',
  pirate: 'Arrr! Ye raised the white flag! Safe voyage back to land, matey!',
};

// All of them, for one personality
export const linesOf = (who: Personality): string[] => [
  GREETING, READY, CONFUSED, NICE_CHECK, DRAW[who], RESIGNED[who], ...CHECKMATE[who],
  ...Object.values(COMMENTS[who]).flat().flatMap((line) =>
    line.includes('{piece}') ? Object.values(PIECES).map((piece) => line.replace('{piece}', piece)) : [line]),
];

// The name comes from the words, so a line that changes can't play its old recording
export function fileOf(who: Personality | 'caller' | 'analyst', line: string) {
  let hash = 5381;
  for (const char of line) hash = (Math.imul(hash, 33) ^ char.codePointAt(0)!) >>> 0;
  return `voices/${who}/${hash.toString(36)}.mp3`;
}
