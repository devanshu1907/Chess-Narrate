// Runs Maia, a small neural network that plays like a human of a chosen rating (see public/maia/README.txt).
// It reads the original weight files, which are in Leela Chess Zero's format, and needs no AI library.
// One look at a position takes a fraction of a second, in a worker so that the page stays smooth.
import { Chess } from 'chess.js';

const CHANNELS = 64; // in every layer between the input and the policy
const INPUTS = 112;
const POLICY_PLANES = 80; // kinds of move, for each square they start from
const HISTORY = 8; // positions the network looks at

// ---- The file: protocol buffers, with each list of numbers as 16-bit steps between a lowest and a highest value

type Fields = Map<number, (Uint8Array | number)[]>;

function readFields(bytes: Uint8Array): Fields {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fields: Fields = new Map();
  let at = 0;
  const varint = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = view.getUint8(at++);
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
    }
  };
  while (at < bytes.length) {
    const tag = varint();
    const id = Math.floor(tag / 8);
    let value: Uint8Array | number;
    if (tag % 8 === 0) value = varint();
    else if (tag % 8 === 2) {
      const length = varint();
      value = bytes.subarray(at, at + length);
      at += length;
    } else if (tag % 8 === 5) {
      value = view.getFloat32(at, true);
      at += 4;
    } else throw new Error('Not a Maia file');
    fields.set(id, [...(fields.get(id) ?? []), value]);
  }
  return fields;
}

function part(fields: Fields, id: number): Fields {
  const value = fields.get(id)?.[0];
  if (!(value instanceof Uint8Array)) throw new Error('Not a Maia file');
  return readFields(value);
}

function numbers(fields: Fields, id: number, length: number): Float32Array {
  const layer = part(fields, id);
  const [low, high, params] = [1, 2, 3].map((key) => layer.get(key)?.[0]) as [number, number, Uint8Array];
  if (params?.length !== length * 2) throw new Error('Not a Maia file');
  const step = ((high ?? 0) - (low ?? 0)) / 65535;
  return Float32Array.from({ length }, (_, i) => (low ?? 0) + step * (params[i * 2] + 256 * params[i * 2 + 1]));
}

interface Conv {
  inputs: number;
  outputs: number;
  weights: Float32Array; // 3 by 3 for each pair of an output and an input
  bias: Float32Array;
}

interface Block {
  first: Conv;
  second: Conv;
  squeeze: { size: number; w1: Float32Array; b1: Float32Array; w2: Float32Array; b2: Float32Array };
}

export interface MaiaNet {
  input: Conv;
  blocks: Block[];
  policy: Conv;
  moves: Conv;
}

// A layer with its batch normalisation worked into the weights, so there is less to do for each position
function normalised(fields: Fields, inputs: number, outputs: number): Conv {
  const weights = numbers(fields, 1, outputs * inputs * 9);
  const [means, variances, gammas, betas] = [3, 4, 5, 6].map((id) => numbers(fields, id, outputs));
  const bias = new Float32Array(outputs);
  for (let out = 0; out < outputs; out++) {
    const scale = gammas[out] / Math.sqrt(variances[out] + 1e-5);
    bias[out] = betas[out] - means[out] * scale;
    for (let i = out * inputs * 9; i < (out + 1) * inputs * 9; i++) weights[i] *= scale;
  }
  return { inputs, outputs, weights, bias };
}

// Takes the unzipped file
export function readNet(file: Uint8Array): MaiaNet {
  const weights = part(readFields(file), 10);
  const blocks = (weights.get(2) ?? []).map((bytes): Block => {
    const block = readFields(bytes as Uint8Array);
    const squeeze = part(block, 3);
    const b1 = part(squeeze, 2).get(3)![0] as Uint8Array;
    const size = b1.length / 2;
    return {
      first: normalised(part(block, 1), CHANNELS, CHANNELS),
      second: normalised(part(block, 2), CHANNELS, CHANNELS),
      squeeze: {
        size,
        w1: numbers(squeeze, 1, size * CHANNELS), b1: numbers(squeeze, 2, size),
        w2: numbers(squeeze, 3, size * CHANNELS * 2), b2: numbers(squeeze, 4, CHANNELS * 2),
      },
    };
  });
  const last = part(weights, 3);
  return {
    input: normalised(part(weights, 1), INPUTS, CHANNELS),
    blocks,
    policy: normalised(part(weights, 11), CHANNELS, CHANNELS),
    moves: { inputs: CHANNELS, outputs: POLICY_PLANES, weights: numbers(last, 1, POLICY_PLANES * CHANNELS * 9), bias: numbers(last, 2, POLICY_PLANES) },
  };
}

// ---- The arithmetic

// Every plane is 8 by 8, and squares past the edge count as 0
function convolve({ inputs, outputs, weights, bias }: Conv, planes: Float32Array): Float32Array {
  const result = new Float32Array(outputs * 64);
  for (let input = 0; input < inputs; input++) {
    const from = input * 64;
    if (planes.subarray(from, from + 64).every((value) => value === 0)) continue; // most input planes are empty
    for (let output = 0; output < outputs; output++) {
      const kernel = (output * inputs + input) * 9;
      const to = output * 64;
      for (let dy = -1; dy <= 1; dy++) {
        const firstRow = Math.max(0, -dy);
        const lastRow = Math.min(7, 7 - dy);
        for (let dx = -1; dx <= 1; dx++) {
          const weight = weights[kernel + (dy + 1) * 3 + dx + 1];
          const firstColumn = Math.max(0, -dx);
          const lastColumn = Math.min(7, 7 - dx);
          const shift = dy * 8 + dx;
          for (let row = firstRow; row <= lastRow; row++) {
            for (let at = row * 8 + firstColumn; at <= row * 8 + lastColumn; at++) result[to + at] += weight * planes[from + at + shift];
          }
        }
      }
    }
  }
  for (let output = 0; output < outputs; output++) {
    for (let at = output * 64; at < (output + 1) * 64; at++) result[at] += bias[output];
  }
  return result;
}

function relu(values: Float32Array) {
  for (let i = 0; i < values.length; i++) if (values[i] < 0) values[i] = 0;
  return values;
}

function connect(weights: Float32Array, bias: Float32Array, values: Float32Array) {
  return bias.map((start, out) => {
    let sum = start;
    for (let i = 0; i < values.length; i++) sum += weights[out * values.length + i] * values[i];
    return sum;
  });
}

function runBlock({ first, second, squeeze }: Block, planes: Float32Array) {
  const result = convolve(second, relu(convolve(first, planes)));
  const averages = Float32Array.from({ length: CHANNELS }, (_, channel) =>
    result.subarray(channel * 64, (channel + 1) * 64).reduce((sum, value) => sum + value, 0) / 64);
  const adjust = connect(squeeze.w2, squeeze.b2, relu(connect(squeeze.w1, squeeze.b1, averages)));
  for (let channel = 0; channel < CHANNELS; channel++) {
    const scale = 1 / (1 + Math.exp(-adjust[channel]));
    const shift = adjust[CHANNELS + channel];
    for (let at = channel * 64; at < (channel + 1) * 64; at++) result[at] = result[at] * scale + shift + planes[at];
  }
  return relu(result);
}

// ---- Positions and moves. The network always sees the board from the side to move.

const PIECES = 'pnbrqk';

// fens: the game so far, oldest first. The last one is the position to look at.
export function planesFor(fens: string[]): Float32Array {
  const planes = new Float32Array(INPUTS * 64);
  const [, turn, castling, , halfMoves] = fens.at(-1)!.split(' ');
  const isBlack = turn === 'b';
  const placement = (fen: string) => fen.split(' ')[0];
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  for (let back = 0; back < HISTORY; back++) {
    // Nothing comes before the usual start. A game from another position repeats its first one.
    const known = fens.length - 1 - back;
    if (known < 0 && placement(fens[0]) === START) break;
    const at = Math.max(0, known);
    placement(fens[at]).split('/').forEach((row, fromTop) => {
      let file = 0;
      for (const char of row) {
        if (/\d/.test(char)) {
          file += Number(char);
          continue;
        }
        const isTheirs = (char === char.toLowerCase()) !== isBlack;
        const rank = isBlack ? fromTop : 7 - fromTop;
        planes[(back * 13 + (isTheirs ? 6 : 0) + PIECES.indexOf(char.toLowerCase())) * 64 + rank * 8 + file++] = 1;
      }
    });
    const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
    if (known > 0 && fens.slice(0, known).some((fen) => key(fen) === key(fens[known]))) planes.fill(1, (back * 13 + 12) * 64, (back * 13 + 13) * 64);
  }

  const fill = (plane: number, value: number) => planes.fill(value, plane * 64, (plane + 1) * 64);
  const [mine, theirs] = isBlack ? ['qk', 'QK'] : ['QK', 'qk'];
  [...mine, ...theirs].forEach((right, i) => fill(104 + i, castling.includes(right) ? 1 : 0));
  fill(108, isBlack ? 1 : 0);
  fill(109, Number(halfMoves) || 0);
  fill(111, 1);
  return planes;
}

const QUEEN = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

// Where the network's answer for a move stands. Moves are like "e7e8q", seen from White's side.
export function moveIndex(move: string): number {
  const [x, y, toX, toY] = [0, 1, 2, 3].map((i) => (i % 2 ? Number(move[i]) - 1 : move.charCodeAt(i) - 97));
  const [dx, dy] = [toX - x, toY - y];
  const square = y * 8 + x;
  const promotion = 'rbq'.indexOf(move[4] ?? '-'); // becoming a knight is the plain move
  if (promotion >= 0) return (64 + (dx + 1) * 3 + promotion) * 64 + square;
  const knight = KNIGHT.findIndex(([a, b]) => a === dx && b === dy);
  if (knight >= 0) return (56 + knight) * 64 + square;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const direction = QUEEN.findIndex(([a, b]) => a * steps === dx && b * steps === dy);
  return (direction * 7 + steps - 1) * 64 + square;
}

export interface Candidate {
  move: string; // like "e2e4" or "e7e8q"
  chance: number; // from 0 to 1, that a human of this rating plays it
}

// Every legal move with its chance, the likeliest first
export function candidates(net: MaiaNet, fens: string[]): Candidate[] {
  let planes = relu(convolve(net.input, planesFor(fens)));
  for (const block of net.blocks) planes = runBlock(block, planes);
  const answers = convolve(net.moves, relu(convolve(net.policy, planes)));

  const chess = new Chess(fens.at(-1)!);
  const isBlack = chess.turn() === 'b';
  const seen = (square: string) => (isBlack ? square[0] + (9 - Number(square[1])) : square);
  const legal = chess.moves({ verbose: true }).map((move) => {
    // The network castles by putting the king on the rook
    const to = move.isKingsideCastle() ? `h${move.to[1]}` : move.isQueensideCastle() ? `a${move.to[1]}` : move.to;
    return { move: move.from + move.to + (move.promotion ?? ''), value: answers[moveIndex(seen(move.from) + seen(to) + (move.promotion ?? ''))] };
  });
  const highest = Math.max(...legal.map(({ value }) => value));
  const weights = legal.map(({ value }) => Math.exp(value - highest));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return legal.map(({ move }, i) => ({ move, chance: weights[i] / total })).sort((a, b) => b.chance - a.chance);
}

const UNLIKELY = 0.1; // of the likeliest move's chance

// One move, as often as a human would play it. Very rare ones are left out, or it would slip more than a human does.
export function pickMove(moves: Candidate[], random = Math.random()): string {
  const likely = moves.filter(({ chance }) => chance >= moves[0].chance * UNLIKELY);
  let left = random * likely.reduce((sum, { chance }) => sum + chance, 0);
  return (likely.find(({ chance }) => (left -= chance) < 0) ?? likely[0]).move;
}
