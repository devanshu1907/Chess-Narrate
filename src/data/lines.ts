// What the two commentators say. The caller says what happened, the analyst says why it matters.
//
// A {blank} is filled from the facts (see lib/commentary.ts, which lists them all). A line is only used when every
// blank in it can be filled, and its topic is only tried when it's true, so a line must hold for every move in its
// topic. Never write a square, a number or a piece straight into a line.
//
// {call} is the move read aloud, like "Knight takes f7". It starts with a capital, so start a sentence with it.

export const CALLER = {
  checkmate: [
    '{call}. Checkmate!',
    '{call}, and it is all over! Checkmate!',
    'There it is! {call}. That is mate!',
    '{call}! The king has nowhere left to go!',
    'Checkmate! {Mover} finishes the job!',
    '{call}. Game over. {Mover} wins!',
  ],
  stalemate: [
    '{call}. Hold on. That is stalemate!',
    'Stalemate! {Other} has no legal move, and the game is drawn!',
    '{call}, and suddenly nobody can win. Stalemate!',
  ],
  // The error that cost the most. Used at most once in a game.
  turningPoint: [
    '{call}. And that is the moment this game turns.',
    'Remember this one. {call}.',
    '{call}? No move in this game costs more.',
    '{call}. Oh, that is the big one.',
    'Stop the clock right there. {call}. This is the turning point.',
    '{call}. You could hear a pin drop.',
  ],
  blunder: [
    '{call}? Oh no.',
    '{call}. That is a blunder!',
    'Wait. {call}? That cannot be right.',
    '{call}, and {Other} should be sitting up straight now.',
    'Disaster for {Mover}! {call}.',
    '{call}. {Mover} will want that one back.',
    'That is a gift for {Other}! {call}.',
  ],
  slip: [
    '{call}. Hmm. That will cost something.',
    '{call}. A small gasp in the room.',
    'A wobble from {Mover}. {call}.',
    '{call}. {Other} will be happy to see that.',
    '{call}. The door opens a little for {Other}.',
    '{Mover} slips. {call}.',
    '{call}. That one comes at a price.',
  ],
  sacrifice: [
    '{call}! {Mover} is offering the {loose}!',
    'A sacrifice! {call}!',
    '{call}! {Mover} says: go on, take it!',
    '{call}! Anyone want the {loose}?',
    '{call}! Who needs material?',
    'Look at this! {call}! The {loose} is up for grabs!',
    '{call}! That takes nerve!',
    'You do not see that every day. {call}!',
    '{Mover} is playing with fire! {call}!',
    '{call}! The {loose} can be taken, and {Mover} does not mind one bit!',
  ],
  onlyMove: [
    '{call}! {Mover} finds it!',
    'One good move on the board, and {Mover} plays it. {call}.',
    '{call}. Right on the tightrope!',
    '{call}. Cool as you like.',
    'It had to be this. {call}.',
    '{call}! Nothing else would do!',
    '{Mover} threads the needle. {call}.',
    '{call}. Exactly what was needed.',
  ],
  promotion: [
    '{call}! The little pawn made it!',
    'All the way home! {call}!',
    '{call}! From pawn to {promoted}!',
  ],
  castle: [
    '{call}. The king tucks himself away.',
    '{call}, and a rook joins the game.',
    'King and rook, both in one go. {call}.',
  ],
  check: [
    '{call}. Check!',
    'Check! {call}!',
    '{call}, and the king is under fire!',
    '{call}, check! {Other} has to answer it.',
    'Here comes the attack on the king. {call}!',
  ],
  capture: [
    '{call}. The {captured} is gone.',
    'Off comes the {captured}! {call}.',
    '{call}! {Mover} grabs the {captured}.',
    '{call}. One {captured} fewer for {Other}.',
    '{Mover} snaps up the {captured}. {call}.',
    '{call}, and a {captured} leaves the board.',
  ],
  // For any move at all. There must be at least ten, one for each moment, so nobody ever runs out of words.
  plain: [
    '{call}. Keep your eyes on this.',
    'Now then. {call}.',
    '{call}. This is a big moment.',
    'Here we go. {call}.',
    '{call}. The room goes quiet.',
    '{Mover} makes a choice. {call}.',
    '{call}. Lean in, everyone.',
    'And it is {Mover} with the move. {call}.',
    '{call}. Things are happening now.',
    '{call}. Do not look away.',
    'The hand goes out. {call}.',
    '{call}. And now it is over to {Other}.',
  ],
};

export const ANALYST = {
  checkmate: [
    'No square to run to, nothing to block with, and nobody can take. That is mate.',
    'The {pinned} cannot help. The {pinner} has it pinned to the king.',
    '{Mover} is {deficit} behind in material, and it does not matter at all.',
    'The king is attacked and there is no legal reply.',
    'Look around the king. Every way out is closed.',
    '{Mover} wins with {deficit} less on the board. The king is all that counts.',
  ],
  stalemate: [
    'The king is not in check, but {Other} cannot move anything. That makes it a draw.',
    'No check and no legal moves. By the rules, that is half a point each.',
  ],
  // An error that leaves something to be taken
  hanging: [
    'The {unguarded} has no defender, and the {taker} can take it.',
    'The problem is the {loose}. The {taker} can take it.',
    'Look at the {taker}. It can capture the {loose}.',
    'Nobody is guarding the {unguarded}. The {taker} is in range.',
    '{Other} now has a target: the {loose}. The {taker} is ready.',
    'Who protects the {unguarded}? Nobody. And the {taker} has noticed.',
  ],
  fork: [
    'It is a fork. The {forker} attacks {targets}.',
    'One piece, more than one target. The {forker} hits {targets}.',
    'Look what the {forker} is attacking: {targets}. All at once.',
    'The {forker} forks {targets}.',
    '{Other} has too much to look after. The {forker} attacks {targets}.',
  ],
  pin: [
    'The {pinned} is pinned to the king by the {pinner}.',
    'Notice the {pinner}. It pins the {pinned} to the king.',
    'The {pinned} is stuck. If it leaves the line, the {pinner} hits the king.',
    'There is a pin here. The {pinned} is shielding its king from the {pinner}.',
  ],
  skewer: [
    'That is a skewer. The {skewerer} hits the {front}, and the {behind} is right behind it.',
    'Look along the line from the {skewerer}. First the {front}, then the {behind}.',
    'The {front} is in the way, and the {behind} is standing behind it. The {skewerer} attacks them both.',
  ],
  sacrifice: [
    'The {taker} can take the {loose}, and {Mover} still has a {chance}% chance.',
    'The {loose} can be taken by the {taker}. {Mover} has seen that.',
    'It looks like a mistake, but it is not. {Mover} still has a {chance}% chance.',
    '{Mover} can afford it. The engine gives {Mover} {chance}%.',
    'Yes, the {taker} can capture the {loose}. The engine is fine with that.',
    'The engine has no complaints. It says {chance}% for {Mover}.',
  ],
  timeTrouble: [
    'And {Mover} has only {clock} left.',
    'Check the clock. {Mover} is down to {clock}.',
    '{Mover} played that with {clock} to go.',
  ],
  onlyMove: [
    'Any other move would have been a blunder.',
    'There was one good move here, and that was it.',
    'The second-best move was far worse. {Mover} had to be exact.',
    'Play anything else, and {Mover} loses a big part of those chances.',
  ],
  forced: [
    '{Mover} had no choice. It was the only legal move.',
    'Do not blame {Mover}. Nothing else was legal.',
  ],
  // The other side has something loose
  threat: [
    'The {prey} has no defender, and the {hunter} is attacking it.',
    'Keep an eye on the {prey}. It is undefended, and the {hunter} is aiming at it.',
    '{Other} has a loose piece. The {hunter} attacks the {prey}.',
    'Nobody defends the {prey}, and the {hunter} is lined up against it.',
  ],
  // The mover's chances dropped after an error
  fall: [
    'That takes {Mover} from {before}% to {after}%.',
    '{Mover} had a {before}% chance before that move. Now it is {after}%.',
    "{Mover}'s winning chances drop from {before}% to {after}%.",
    'The engine had {Mover} on {before}%. It says {after}% now.',
    'From {before}% down to {after}% for {Mover}. One move did that.',
    '{Other} is the one smiling. {Mover} falls from {before}% to {after}%.',
  ],
  rise: [
    "{Mover}'s winning chances climb from {before}% to {after}%.",
    'The engine warms to it. {Mover} goes from {before}% to {after}%.',
    'It was {before}% for {Mover}. Now it is {after}%.',
  ],
  material: [
    'Count the pieces right now, and {Leader} is {lead} ahead.',
    'On the board at this moment, {Leader} has {lead} more.',
    'That leaves {Leader} {lead} up in material for now.',
    'In material, {Leader} leads by {lead} as we speak.',
  ],
  level: [
    'Count the pieces right now, and they are level.',
    'Material is even at this moment.',
  ],
  // For any move at all. At least ten, like the caller's.
  chances: [
    'The engine gives {Mover} a {chance}% chance here.',
    "{Mover}'s winning chances stand at {chance}%.",
    'That is {chance}% for {Mover}, and {otherChance}% for {Other}.',
    'If you are cheering for {Mover}, the number is {chance}%.',
    '{Other} is on {otherChance}% after that.',
    'I have {Mover} on {chance}% at this point.',
    'The numbers say {chance}% for {Mover}.',
    'Where does that leave us? {Mover} is on {chance}%.',
    'By the engine, {Other} has {otherChance}% to work with.',
    'Put it at {chance}% for {Mover} and {otherChance}% for {Other}.',
    'The meter reads {chance}% for {Mover}.',
    'For {Other}, that means a {otherChance}% chance.',
  ],
};

export type CallerTopic = keyof typeof CALLER;
export type AnalystTopic = keyof typeof ANALYST;

// When the viewer gets the board. Only {call}, {Mover} and {chance} can be filled here, and {call} is the viewer's move.
export const YOUR_MOVE = {
  ask: [
    'Your move. What would you play for {Mover}?',
    'Over to you. {Mover} to move.',
    'Quiet, please. {Mover} is thinking, and so are you. Your move.',
  ],
  verdicts: {
    // The same good move as in the game
    asPlayed: [
      '{call}! You found it. That is what was played.',
      'Yes! {call}. The very move from the game.',
    ],
    best: [
      "{call}! That is the engine's first choice.",
      "Brilliant eye. {call} is the move the engine wants.",
    ],
    good: [
      '{call} works too. {Mover} has a {chance}% chance.',
      'Good move. After that, {Mover} is on {chance}%.',
    ],
    missed: [
      'Not that one. {call} leaves {Mover} on {chance}%.',
      'There is something better. {call} leaves {Mover} on {chance}%.',
    ],
    // The same error as in the game
    sameMistake: [
      '{call}. That is what happened in the game, and it was costly.',
      'You are in good company. {call} was played in the game, and it was a mistake.',
    ],
  },
};

// After a stop the viewer missed or skipped. {call} is the engine's move, not the one from the game.
export const BETTER = [
  'This was the one to find. {call}.',
  'The engine had a better idea for {Mover}. {call}.',
  '{call}. That is the move the engine wanted from {Mover}.',
];

// One for the end card. Each is only used when the turning point really went that way (see lib/endCard.ts).
export const LESSONS = {
  missedMate: 'There was a checkmate on the board. When the king looks weak, check every check.',
  hanging: 'Before you let go of a piece, look at everything the other side can take.',
  time: 'Save some time on the clock for the big moments.',
  missedCheck: 'The best move was a check. Look at every check before anything else.',
  missedCapture: 'The best move was a capture. Look at every capture before you settle on a move.',
  general: 'One move cost more than any other. When the game gets sharp, take a second look.',
  clean: 'No big mistakes from either side. Steady moves can carry a whole game.',
};
