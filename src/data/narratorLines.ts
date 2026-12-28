// What the Narrator Panel says that is the same for everyone. The commentators' better voices can say these,
// because each is only made once. The comments on moves would use up the free allowance in a game or two.
export const NARRATOR = {
  greeting: "Greetings, commander. Make a move on the board or load a game, and I'll analyze the strategic narrative.",
  ready: 'Ready to analyze. Make a move or choose a historical game to step through the moves.',
};

export const isNarratorLine = (text: string) => Object.values(NARRATOR).includes(text);
