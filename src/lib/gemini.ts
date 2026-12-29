// What Gemini writes for visitors who add their own key: a comment on a move, or a review of the game
import type { CommentQuality, Personality } from '../data/narratorLines';
import type { MoveItem } from './moves';
import { commentOn } from './narrator';

// Sends one prompt and returns the reply. maxOutputTokens also counts the model's thinking, so leave
// room to spare: the prompts themselves say how long the answer should be.
export async function askGemini(prompt: string, apiKey: string, maxOutputTokens: number): Promise<string> {
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim() // in a header, so the key stays out of the address
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens }
      })
    }
  );

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error?.message || `API request failed with status ${res.status}`);
  }

  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim().replace(/^"|"$/g, ''); // strip any quotes around the reply
  if (!text) throw new Error('Gemini sent an empty reply');
  return text;
}

export async function generateGeminiCommentary(
  move: MoveItem,
  quality: string,
  change: number,
  bestMove: string,
  personality: Personality,
  apiKey: string,
  isCheckmate = false,
  isDraw = false
) {
  const pieceName = {
    p: 'Pawn',
    n: 'Knight',
    b: 'Bishop',
    r: 'Rook',
    q: 'Queen',
    k: 'King'
  }[move.piece] || 'piece';

  let endNote = '';
  if (isCheckmate) {
    endNote = ' This move results in CHECKMATE, ending the game. Comment on the final victory or defeat.';
  } else if (isDraw) {
    endNote = ' This move results in a DRAW, ending the game. Comment on the split outcome.';
  } else if (move.san.includes('+')) {
    endNote = ' This move delivers CHECK to the enemy king.';
  }

  const prompt = `You are a witty chess commentator. Critique the following chess move:
Move played: ${move.san} (using ${pieceName})
Move evaluation classification: ${quality.toUpperCase()}
Evaluation change: ${change > 0 ? '+' : ''}${change.toFixed(2)} pawns
Stockfish recommended best move was: ${bestMove}
${endNote}

Please write a witty, strategic, single-sentence critique in the voice of a ${personality} chess commentator.
Keep it under 25 words. Do not use FEN, centipawns, or technical coordinates in the output. Just comment on the chess move itself in a highly engaging, immersive voice. Make it funny or tactical.`;

  try {
    return await askGemini(prompt, apiKey, 300);
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    // Fall back to local witty commentary engine on failure
    return `[Gemini Error: ${error.message}]. Fallback: ` + commentOn(move, quality as CommentQuality, personality);
  }
}
