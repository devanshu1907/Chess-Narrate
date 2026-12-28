// What the analyst says about the player's earlier games. It takes the place of what they would say about the move.
// Like in lines.ts, a line must be true every time its topic comes up, and only holds blanks.
//
// {Me} is the player's side, {hung} is "a knight", {place} its square, {ordinal} counts this game too,
// and {games} and {wins} only count the earlier ones. They know the analysed games only, hence "we have seen".

const neutral = {
  // An error left the same piece to be taken on the same square as in an earlier game this month
  sameSquareMonth: [
    'We have been here before. That is the {ordinal} game this month with {hung} up for grabs on {place}.',
    'Same piece, same square. It is the {ordinal} game this month where {Me} leaves {hung} to be taken on {place}.',
  ],
  // The same, however long ago
  sameSquare: [
    'This looks familiar. It is the {ordinal} game we have seen with {hung} up for grabs on {place}.',
    'I remember this. For the {ordinal} game, the player with {Me} leaves {hung} to be taken on {place}.',
  ],
  // The same kind of piece in a recent game, on any square
  samePiece: [
    '{Hung} up for grabs again. That is the {ordinal} recent game where it happens to this player.',
    'The player with {Me} has done this before. It is the {ordinal} recent game with {hung} left to be taken.',
  ],
  // Short of time in a recent game too
  time: [
    'The clock again. That is the {ordinal} recent game where the player with {Me} runs short of time.',
    'Short of time, and not for the first time. It is the {ordinal} recent game like that for this player.',
  ],
  // The same opening with the same colour, two or more times
  opening: [
    'We know this opening. The player with {Me} won {wins} of the {games} earlier games we saw with it.',
    'The game began with an old friend. In {games} earlier games with this opening, the player with {Me} won {wins}.',
  ],
  // Three earlier games or more, and nothing better to say
  record: [
    'We have followed the player with {Me} for a while. Of the {games} earlier games we saw, they won {wins}.',
    'The player with {Me} is no stranger here. We saw {games} earlier games, and {wins} of those were wins.',
  ],
};

export type MemoryTopic = keyof typeof neutral;
export type MemoryLines = Record<MemoryTopic, string[]>;

// When the commentators cheer for that player
const ours: MemoryLines = {
  sameSquareMonth: [
    'Not again! That is the {ordinal} game this month where we leave {hung} up for grabs on {place}.',
    'Oh, {place} and us. It is the {ordinal} game this month with {hung} of ours left to be taken there.',
  ],
  sameSquare: [
    'I know this feeling. It is the {ordinal} game we have seen with {hung} of ours up for grabs on {place}.',
    'We have to talk about {place}. That is the {ordinal} game where we leave {hung} to be taken there.',
  ],
  samePiece: [
    '{Hung} of ours up for grabs again. That is the {ordinal} recent game where we do this.',
    'This is starting to look like a habit. It is the {ordinal} recent game where we leave {hung} to be taken.',
  ],
  time: [
    'Our old enemy, the clock. That is the {ordinal} recent game where we run short of time.',
    'We like to live dangerously. It is the {ordinal} recent game where our time runs low.',
  ],
  opening: [
    'We know this opening well. We won {wins} of the {games} earlier games we saw with it.',
    'Our old friend, this opening. In {games} earlier games with it, we won {wins}.',
  ],
  record: [
    'We have been through a lot together. Of the {games} earlier games we saw, we won {wins}.',
    'True fans keep count. We saw {games} of our earlier games, and {wins} of those were wins.',
  ],
};

export const MEMORY: { neutral: MemoryLines; ours: MemoryLines } = { neutral, ours };
