# Adding a style or a language

Copy one of the `.txt` files here, give it a new name (small letters, numbers and dashes) and change the words. That is all: the next build puts it in the **Style** menu. Then run `npm test`, which points out a mistake by its line.

```text
name = Football final
language = en

# This is a note. Nobody hears it.
[caller.capture]
{call}. The {captured} heads down the tunnel.
```

- **Sections:** one sentence per line. The topics and what each one is for are in `../lines.ts`. The sections `[lessons]`, `[radio]`, `[clip]`, `[result]` and `[words]` hold `key = words` instead.
- **Blanks:** `{call}`, `{loose}` and the others are filled in with facts, and `../../lib/commentary.ts` lists them all. With a capital, like `{Loose}`, the word starts with a capital too. `{call}` always starts with one, so it begins a sentence.
- **Only facts:** a line has to be true every time its topic comes up. Never write a square, a piece's place or a number yourself. In `hanging`, `fork`, `pin`, `skewer`, `timeTrouble`, `threat` and `material`, every line needs a blank from that topic, because that is what stops it when it isn't true.
- **Enough lines:** `caller.plain` and `analyst.chances` need at least ten each. They fit any move, so they can only use `{call}`, `{Mover}`, `{Other}`, `{chance}` and `{otherChance}`.
- **Earlier games:** the `memory` sections are for what the analyst remembers of a player's earlier games. Their blanks are in `../memoryLines.ts`, and each line needs all the numbers and pieces that its topic is about.
- **In English** you can leave sections out. The classic lines fill the gaps, and the better voices work by themselves.
- **In another language** every section is needed, also `[words]`. Copy `espanol.txt` for that. The browser's voice for that language reads it, because the better voices only speak English.
