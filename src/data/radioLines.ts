// What the radio adds to the broadcast, for people who can't see the board. The rules are the same as in lines.ts:
// a line must hold every time it is used, and only facts fill the {blanks} (see lib/radio.ts).
export const RADIO = {
  welcome: 'Welcome to chess on the radio! No board needed.',
  promise: 'I will tell you who is ahead, and why.',
  jump: 'Move {number}. {Side} to play.',

  verdict: {
    winning: '{Side} is winning.',
    better: '{Side} is clearly better.',
    slightly: '{Side} is a little better.',
    even: 'The game is about even.',
  },
  // Why the side that is ahead is ahead
  why: {
    up: 'Count the pieces right now, and {Side} is {lead} up.',
    level: 'Material is level, so it comes down to where the pieces stand.',
    down: '{Side} is {lead} down in material right now, but has the better position.',
    kingInMiddle: "{Side}'s king is still in the middle, on {square}.",
    kingInOpen: "{Side}'s king is out in the open, on {square}.",
  },
  // When nobody is ahead
  balance: {
    level: 'Both sides have the same amount of material.',
    uneven: '{Side} is {lead} up in material right now, but the other side has enough to make up for it.',
  },
  board: '{Side} has {army}. The king is on {square}.',

  end: {
    checkmate: 'That is checkmate, so {Side} wins the game.',
    win: 'The game stops here, and {Side} wins.',
    draw: 'The game ends in a draw.',
    open: 'That is where the game stops.',
  },
  turning: 'The turning point was move {number} by {Side}. {call}.',
  goodbye: 'Thank you for listening!',
};

// What stands on a 20-second clip besides the commentators' lines
export const CLIP = {
  find: 'Can you find the right move?',
  watch: 'Watch this moment.',
  toMove: '{Side} to move.',
  question: 'What would you play?',
  next: 'What happened next?',
  replay: 'Replay your own game at chessnarrate.com',
};

// How it ended, on the clip and the end card. {name} is the winner's.
export const RESULT = {
  checkmate: '{name} wins by checkmate',
  win: '{name} wins',
  draw: 'A draw',
};
