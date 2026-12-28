// What the commentators say when they are fans of one side. The facts and the topics are the same as in lines.ts,
// and so are its rules for blanks. "We" are the side they cheer for.
//
// ours is for a move by our side: {Mover}, {loose} and {hunter} are ours, {Other}, {taker} and {prey} are theirs.
// theirs is for a move by the other side, so it's the other way round, and {otherChance} is our chance.
import type { AnalystTopic, CallerTopic } from './lines';

export interface LineSet {
  caller: Record<CallerTopic, string[]>;
  analyst: Record<AnalystTopic, string[]>;
}

const ours: LineSet = {
  caller: {
    checkmate: [
      '{call}. Checkmate! We did it!',
      'Yes! {call}! That is mate, and the win is ours!',
      '{call}! Checkmate! Sing it from the rooftops!',
    ],
    stalemate: [
      '{call}. Oh. Stalemate. We have to share this one.',
      'Stalemate! {call}, and we end up with a draw.',
    ],
    turningPoint: [
      '{call}. Oh, this is the one that will keep us up at night.',
      'I can hardly watch. {call}. No move cost us more.',
      '{call}. Of all our moves, why that one?',
    ],
    blunder: [
      '{call}? No, no, no!',
      'Tell me that did not happen. {call}.',
      '{call}. My heart just sank.',
      'Oh, {Mover}, what have you done? {call}.',
    ],
    slip: [
      '{call}. I am not sure about that one, friends.',
      'Careful, {Mover}! {call}.',
      '{call}. That is not our finest move.',
      'We wobble a little. {call}.',
      '{call}. Deep breath, everyone. We slipped.',
    ],
    sacrifice: [
      '{call}! We are giving up the {loose}! What courage!',
      'That is our {Mover}! {call}! Take it if you dare!',
      '{call}! Who else plays like this? Only us!',
      'Hold on to your scarves! {call}! A sacrifice!',
    ],
    onlyMove: [
      '{call}! We found it! Of course we did!',
      'Never in doubt! {call}!',
      '{call}! One move would do, and {Mover} knew it!',
      'Get in! {call}! Exactly the move we needed!',
    ],
    promotion: [
      '{call}! Our little pawn is a {promoted} now!',
      'Look at our pawn go! {call}!',
    ],
    castle: [
      '{call}. Our king is tucked in, and we can breathe.',
      'Our king finds a new home. {call}.',
    ],
    check: [
      '{call}! Check! We are after their king!',
      'Check! {call}! Let them worry for once!',
      '{call}, check! Come on, {Mover}!',
      'We knock on the king\'s door. {call}!',
    ],
    capture: [
      '{call}! That {captured} is ours!',
      'We will have that {captured}, thank you. {call}.',
      '{call}. One {captured} for our side!',
      'Into our pocket goes the {captured}. {call}.',
    ],
    plain: [
      '{call}. We are right behind you, {Mover}!',
      'Come on, {Mover}! {call}.',
      '{call}. Fingers crossed, everybody.',
      'Here come our colours. {call}.',
      '{call}. I am on the edge of my seat for us.',
      'Our turn. {call}.',
      '{call}. Let us hear it for {Mover}!',
      'All eyes on our side. {call}.',
      '{call}. Our fans are on their feet.',
      'This is what we came for. {call}.',
      '{call}. Now, what will {Other} do about us?',
      '{Mover} moves, and our whole section leans in. {call}.',
    ],
  },
  analyst: {
    checkmate: [
      'Their king has no way out. We win, and nobody can take that from us.',
      'The {pinned} cannot save them. Our {pinner} has it pinned to the king.',
      'We were {deficit} behind in material, and we won anyway!',
      'No escape, no block, no capture. That is our win.',
    ],
    stalemate: [
      '{Other} is not in check but has no legal move. We get half a point.',
      'No legal moves and no check. The rules call it a draw, so we take our half.',
    ],
    hanging: [
      'Our {unguarded} has nobody guarding it, and their {taker} can take it.',
      'I am worried about our {loose}. Their {taker} can take it.',
      'Do not look, {Other}! Our {loose} can be taken by the {taker}.',
      'We left our {unguarded} all alone, with the {taker} in range.',
    ],
    fork: [
      'Our {forker} attacks {targets}. They cannot look after everything!',
      'What a fork! Our {forker} hits {targets}.',
      'Our {forker} has a busy day: it attacks {targets}.',
    ],
    pin: [
      'Our {pinner} pins the {pinned} to the king. Lovely.',
      'Their {pinned} is stuck to its king, thanks to our {pinner}.',
      'See our {pinner}? It keeps the {pinned} pinned to the king.',
    ],
    skewer: [
      'A skewer for us! Our {skewerer} hits the {front}, with the {behind} behind it.',
      'Our {skewerer} looks through the {front} and sees the {behind}.',
    ],
    sacrifice: [
      'Their {taker} can take our {loose}. We still have a {chance}% chance, so let them.',
      'Trust {Mover}. Even after giving that up, we are on {chance}%.',
      'It looks scary, but the engine is with us: {chance}%.',
      'Yes, the {taker} can grab our {loose}. We knew that.',
    ],
    timeTrouble: [
      'Our clock says {clock}. I cannot take this!',
      'Quickly now! We are down to {clock}.',
      'And {Mover} did that for us with {clock} on the clock.',
    ],
    onlyMove: [
      'Anything else would have been a blunder. We found the right one.',
      'Our second-best move was far worse. That is how thin the ice was.',
      'There was one good move for us, and we played it. I am so proud.',
    ],
    forced: [
      'We had no choice there. It was our only legal move.',
      'Nobody blame {Mover}! The rules left us nothing else.',
    ],
    threat: [
      'Their {prey} has no defender, and our {hunter} is attacking it.',
      'Our {hunter} has its eye on the {prey}, and nobody is guarding it.',
      'I like our {hunter}. It attacks their {prey}, which is undefended.',
    ],
    fall: [
      'We drop from {before}% to {after}%. That hurts.',
      'We had a {before}% chance. Now we are on {after}%. Chin up.',
      'Our winning chances just went from {before}% to {after}%.',
      'It was {before}% for us and it is {after}% now. Stay with us, everyone.',
    ],
    rise: [
      'Our chances climb from {before}% to {after}%!',
      'From {before}% up to {after}% for us. Keep going, {Mover}!',
    ],
    material: [
      'From our seats, I count {Leader} as {lead} up right now.',
      'Our scorecard says {Leader} leads by {lead} at this moment.',
      'I checked our sums twice. {Leader} is {lead} ahead for now.',
    ],
    level: [
      'We are level on material right now.',
      'Our pieces and theirs add up to the same at this moment.',
    ],
    chances: [
      'The engine gives us a {chance}% chance.',
      'We are on {chance}% after that.',
      'Our winning chances: {chance}%.',
      'How are we doing? {chance}%, says the engine.',
      'For our side, the number is {chance}%.',
      'I keep looking at the meter. We are at {chance}%.',
      'That leaves us with {chance}%, and them with {otherChance}%.',
      'Write it down for the fans at home: {chance}% for us.',
      'It is {chance}% ours and {otherChance}% theirs.',
      'The meter puts our {Mover} on {chance}%.',
      'We stand at {chance}%. I am not calm about it.',
      'Our share of the winning chances is {chance}%.',
    ],
  },
};

const theirs: LineSet = {
  caller: {
    checkmate: [
      '{call}. Checkmate. It is over for us.',
      '{call}, and that is mate. Our king falls.',
      'Checkmate. {call}. Heads up, everyone. We will be back.',
    ],
    stalemate: [
      '{call}. Stalemate! We have no legal move, and it is a draw!',
      'Would you believe it? {call}, and we are stalemated. A draw!',
    ],
    turningPoint: [
      '{call}! There it is! Their costliest move of the whole game!',
      'Did you see that? {call}! No mistake in this game is bigger!',
      '{call}! Remember that one, friends. It is the gift of the game!',
    ],
    blunder: [
      '{call}! Oh, thank you very much!',
      'They blundered! {call}!',
      '{call}? Somebody pinch me!',
      'What a present from {Mover}! {call}!',
    ],
    slip: [
      '{call}. They slipped! Did you see it?',
      'A crack in the wall! {call}.',
      '{call}. We will happily take that.',
      '{Mover} is feeling the pressure. {call}.',
      '{call}. That one helps us.',
    ],
    sacrifice: [
      '{call}! They are throwing the {loose} at us!',
      'Uh-oh. {call}. {Mover} is giving something up, and I do not like it.',
      '{call}! A sacrifice against us! Stay calm!',
      'Watch out! {call}! {Mover} is up to something!',
    ],
    onlyMove: [
      '{call}. Oh, they found it.',
      'So close! {call}. {Mover} finds the one good move.',
      '{call}. They wriggle through. How annoying.',
      'I was hoping they would miss that. {call}.',
    ],
    promotion: [
      '{call}. Their pawn got through, and now it is a {promoted}.',
      'We could not stop it. {call}.',
    ],
    castle: [
      '{call}. Their king runs for cover.',
      'They hide their king. {call}.',
    ],
    check: [
      '{call}. Check. Look after our king!',
      'Our king is under attack! {call}!',
      '{call}, check. Do not panic, {Other}!',
      'They come for our king. {call}!',
    ],
    capture: [
      '{call}. There goes our {captured}.',
      'They take our {captured}. {call}.',
      '{call}. Farewell, dear {captured}.',
      'We lose a {captured}. {call}.',
    ],
    plain: [
      '{call}. What are they up to?',
      '{Mover} makes a move. {call}. Our side is watching closely.',
      '{call}. Boo! Sorry. I got carried away.',
      'Here they come. {call}.',
      '{call}. Now it is our turn to answer.',
      'The other lot have moved. {call}.',
      '{call}. Steady, {Other}. We can handle this.',
      'Eyes open, friends. {call}.',
      '{call}. The away fans make some noise.',
      'Their hand hovers, and drops. {call}.',
      '{call}. Over to our hero, {Other}.',
      '{Mover} has decided. {call}. What do we say to that?',
    ],
  },
  analyst: {
    checkmate: [
      'Our king has nowhere to go. Well played, {Mover}.',
      'Our {pinned} could not help. The {pinner} had it pinned to our king.',
      '{Mover} was {deficit} behind in material and still got our king. That stings.',
      'No escape, no block, no capture. That one is theirs.',
    ],
    stalemate: [
      'We are not in check and we cannot move. That is a draw, so half a point for us.',
      'Our side has no legal move, and no check to answer. Half a point each.',
    ],
    hanging: [
      'Their {unguarded} has no defender, and our {taker} can take it!',
      'Look at their {loose}! Our {taker} can take it!',
      'Go on, {Other}! Our {taker} can capture the {loose}.',
      'They forgot to guard the {unguarded}, and our {taker} has noticed.',
    ],
    fork: [
      'We are forked. Their {forker} attacks {targets}.',
      'That {forker} is a nuisance. It hits {targets}, and those are all ours.',
      'We have too much to look after. The {forker} attacks {targets}.',
    ],
    pin: [
      'Our {pinned} is pinned to our king by the {pinner}. Not nice.',
      'Their {pinner} has our {pinned} stuck in front of our king.',
      'Poor us. If our {pinned} leaves the line, the {pinner} hits our king.',
    ],
    skewer: [
      'We are skewered. The {skewerer} hits our {front}, and our {behind} is right behind it.',
      'Their {skewerer} attacks our {front}, with our {behind} next in line.',
    ],
    sacrifice: [
      'Our {taker} can take their {loose}, but {Mover} still has a {chance}% chance.',
      'It is not a mistake, sadly. The engine leaves us on {otherChance}%.',
      'Be careful, {Other}. The engine likes it: {chance}% for them.',
      'Yes, our {taker} can take the {loose}. They want us to think about it.',
    ],
    timeTrouble: [
      'Their clock says {clock}. Tick, tock!',
      'They are down to {clock}. Can you hear our fans counting?',
      '{Mover} has {clock} left. The clock is on our team today.',
    ],
    onlyMove: [
      'Any other move would have been a blunder. We were that close.',
      'Their second-best move was far worse. Hats off, through gritted teeth.',
      'They had one good move, and they played it. What a pity for us.',
    ],
    forced: [
      'They had no choice. It was their only legal move.',
      'No credit for that one. Nothing else was legal for them.',
    ],
    threat: [
      'Our {prey} has no defender, and their {hunter} is attacking it.',
      'Somebody help our {prey}! It is undefended, and the {hunter} is aiming at it.',
      'I do not like their {hunter}. It attacks our {prey}, and nobody guards it.',
    ],
    fall: [
      'They fall from {before}% to {after}%. Music to my ears!',
      '{Mover} had a {before}% chance. Now it is {after}%, and we are smiling.',
      'Down they go, from {before}% to {after}%. That is good news for us.',
      'Their chances went from {before}% to {after}%. Our section is dancing.',
    ],
    rise: [
      'Their chances climb from {before}% to {after}%. Hang in there, {Other}.',
      '{Mover} goes up from {before}% to {after}%. We need an answer.',
    ],
    material: [
      'Never mind the noise. {Leader} is {lead} ahead in material right now.',
      'After their move, {Leader} is up by {lead} for the moment.',
      'They will have counted it too: {Leader} leads by {lead} for now.',
    ],
    level: [
      'After that, neither they nor we are ahead in material.',
      'They have as much on the board as we do right now.',
    ],
    chances: [
      'That leaves us on {otherChance}%.',
      'The engine still gives us {otherChance}%.',
      'What does it mean for us? {otherChance}%, by the engine.',
      'They are on {chance}%. We are on {otherChance}%.',
      'I looked it up for our side: {otherChance}%.',
      'Our number after that is {otherChance}%.',
      'The meter shows {chance}% for them and {otherChance}% for us.',
      'It is {otherChance}% for {Other}. That is us, by the way.',
      'Where are we now? On {otherChance}%.',
      '{Mover} holds {chance}%. The rest belongs to us.',
      'Our hopes stand at {otherChance}%.',
      'They get {chance}% from the engine, and we get {otherChance}%.',
    ],
  },
};

export const FANS = { ours, theirs };
