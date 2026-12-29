# Chess Narrate 🎙️♟️

An interactive, AI-driven chess analysis platform built with **Astro**, **React**, and **Tailwind CSS**. The application bridges the **"Explanation Gap"** in chess by combining real-time local engine evaluations (Stockfish) with engaging, personality-driven AI commentary (Google Gemini API).

---

## 🤖 Built in Collaboration with AI
This project was developed using a modern **Human-AI Collaborative Programming** workflow:
* **The Human Developer**: Architected the features, verified the Chess logic/Stockfish integration, reviewed code syntax and styling, and made final design & configuration decisions.
* **The AI Coding Assistant (Antigravity)**: Assisted in generating Tailwind components, optimizing React hooks, configuring the Astro build setup (including the SEO sitemap), and generating fallback commentary datasets.

This workflow serves as a demonstration of high-productivity modern software engineering, showcasing how developers can leverage agentic AI tools to accelerate development speed while maintaining code quality and robust architecture.

---

## 🎨 Design & Aesthetic
Inspired by **Vercel's clean, developer-focused design language**:
* **Stark Contrast System**: Stark black-and-ink canvas paired with subtle gray borders and divider scales.
* **Mesh Gradients**: A fluid, multi-color mesh gradient backdrop providing ambient lighting behind the main board.
* **Subtle Elevation**: Stacked shadows and hairline borders for clean, modern cards and layout containers.
* **Responsive Typography**: Clean geometric typography using *Inter* for interface narratives and *JetBrains Mono* for technical chess notation and statistics.
* **Responsive Layout**: Fully adaptive grids that stack on mobile viewports and lay out columns optimally on desktop screen sizes.

---

## ✨ Implemented Features

### 1. Interactive Chessboard UI
* **`react-chessboard` & `chess.js` Integration**: Drag a piece, or tap it and then a square. A pawn that reaches the last rank can become a queen, rook, bishop or knight, and only legal moves are accepted.
* **Move History Highlights**: Highlight markers for the starting and ending squares of the most recent move to easily track game state changes.
* **Board Flipping**: One-click toggle to invert the board orientation between White and Black.

### 2. Browser-Side Stockfish Engine
* **Local Web Worker**: Stockfish is executed in the browser background via a dedicated Web Worker (Stockfish 19 lite, self-hosted in `public/stockfish/` under GPL-3.0), which keeps the UI thread smooth.
* **Asynchronous Position Queue**: Positions are queued and evaluated in the background, updating values dynamically as calculations finish.
* **Vertical Evaluation Bar**: A real-time visual indicator showing centipawn advantage or upcoming forced mates (e.g., M4).

### 3. AI Narrator & Speech Synthesis
* **Gemini API Integration**: With a visitor's own key, uses `gemini-3.5-flash-lite` (`src/lib/gemini.ts`) to construct witty, single-sentence commentaries (under 25 words) that explain move quality, tactical impact, and recommended lines.
* **Voice Personalities**: Select between four distinct commentary styles:
    * `Sarcastic`: Dry, biting humor regarding blunders and mistakes.
    * `Supportive`: Encouraging commentary, helpful hints, and gentle corrections.
    * `Grandmaster`: Deep, analytical, and highly critical commentary on positional play.
    * `Pirate`: Immersion-building seafaring comments ("Shiver me timbers! Ye just threw yer own piece to the sharks!").
* **Offline Fallback Commentary Engine**: A built-in rule-based critique engine to provide quality commentary when the Gemini API key is missing or offline.
* **Text-to-Speech (TTS)**: The built-in comments are recordings. With a visitor's own Gemini key, `gemini-3.8-flash-lite-tts` reads them instead. The browser's `SpeechSynthesis` reads whatever has neither, at a rate and pitch that fit the personality (e.g., a pirate voice is deeper and slower). Supports an `Auto-Speak` toggle on move changes.

### 4. Game Analytics & Visualizations
* **Winning Chances Graph**: An SVG line chart plotting White's winning chances throughout the match, with a mark on the turning point. Clicking any point on the chart lets the user jump to that specific position on the board.
* **Game Statistics Dashboard**: Live metrics counting the number of *Excellent/Best*, *Good*, *Inaccuracy*, *Mistake*, and *Blunder* moves played by each side.

### 5. Utility & Navigation Controls
* **Boards and Pieces**: Three board colours and four piece sets, chosen in Settings and remembered in the browser.
* **Playback Navigation**: Step-by-step navigation buttons (Jump to Start, Previous Move, Next Move, Jump to End).
* **Autoplay**: Play through games automatically with a 3.5-second delay to give users time to read and listen to the AI commentary.
* **One Box**: Takes a username, a PGN, a FEN position or a Lichess game link, and works out which it is.
* **Chess.com and Lichess Import**: Pick the site, type a username and tap one of the latest 20 games. They come straight from the site's public API, with no key or server.
* **Whole PGNs**: Reads names, ratings, the result, clock times and custom starting positions.
* **Welcome Back**: Remembers the last username in the browser, and offers the newest game in one tap on the next visit.
* **Shareable Links**: "Copy link" (or "Share link", where the device has a share menu) packs the whole game into the address, at about one character per move, so it opens for anyone with no account. It opens on the broadcast, told from the side the sender chose, with the full board one tap away. Clock times are left out.
* **Link Previews**: A shared link shows the players' names and the position before the turning point in chat apps. Two small Cloudflare functions in `functions/` do this.
* **Styles and Languages**: The broadcast and the radio can tell a game as a football final, a boxing match or a nature documentary, or in Spanish. Each one is a text file in `src/data/styles`, and its README explains how to add another without any code.
* **A Memory**: Each analysed game from a username leaves a small summary in the browser. In the next one, the commentators can mention it: a knight left on the same square again, another time scramble, or how this opening went before.
* **An Early Tap**: The broadcast button shows how far the analysis is. Press it at any time, and the show starts by itself when it is ready.
* **Season**: `/season` tells the last 20 remembered games as a story, such as the best win, the comeback and the opening that keeps winning or losing. Every chapter links to its games.
* **Your History as a File**: The season page saves everything the browser remembers as one small file, and loads it in another browser. Loading adds to the games there and never counts one twice. No account needed.
* **Danger Sense**: Your own game plays like a film, and you press a button when you feel that something is there. It counts the moments you spotted and the false alarms, then shows what was there.
* **Second Chance**: Goes back to the move that cost a lost game the most, and finishes it against [Maia](https://maiachess.com), a network that plays like a human near your rating. It runs in your browser (`src/lib/maiaNet.ts`). The networks in `public/maia` are GPL-3.0.
* **Your Own Voice**: Record up to 3 minutes of talk over a game, while you step through the moves and draw arrows. The link plays the voice and the board follows it. Only the sound and the timed moves are saved, not a video (`functions/record.ts`).
* **Copy Buttons**: One-click shortcuts to copy the current game PGN or board FEN straight to the clipboard.
* **Local Storage Key Persistence**: Safely saves the user's Gemini API key locally inside the browser's storage, ensuring it is preserved across page reloads.

---

## 🚀 Running the Project

### Development
Start the development server with the Astro CLI:
```sh
npm install
npm run dev
```

### Build & Production Server
Create a production build and run the Node server:
```sh
npm run build
node server.js
```
The server will start at `http://localhost:4321` and serve the static files.

---

## 🌐 Hosting & Hosting Costs

Almost everything runs in the browser, so it costs **$0** to host. The previews of shared links need Cloudflare Pages (`npm run deploy` includes them). So do the better voices below. To try them locally, build the site and run `npx wrangler pages dev dist`. Everything else also works on other free hosts:
* **Cloudflare Pages**
* **Vercel**
* **Netlify**
* **GitHub Pages**

### Better voices for the broadcast (optional, free)
The two commentators can speak with Cloudflare's own AI voices (Deepgram Aura), inside its free daily allowance. Without this setup they use the browser's voices. In the Cloudflare dashboard:
1. **Storage & databases > D1**: create a database, for example `chess-narrate-voices`. The function makes its own table.
2. **Workers & Pages > chess-narrate > Settings > Bindings**: add that database with the variable name `VOICE_DB`.
3. In the same place, add a **Workers AI** binding with the variable name `AI`.
4. Deploy again, because a running deployment doesn't see new settings.

The same setup makes **radio mode** possible: the whole show becomes one audio file, so it goes on with the screen off. Without the setup the browser reads the script aloud instead.

**The daily limit** for the voices is 7000 letters for all visitors together, which is about six broadcasts, or one radio show and three or four broadcasts. That uses about 9550 of the 10,000 "neurons" that Cloudflare gives away each day, so the voices cost nothing unless something else on the same account uses Workers AI too. On the free Workers plan Cloudflare refuses anything above the allowance; on the paid plan it charges for it. A line that Cloudflare still has a copy of doesn't count. To change the limit, add a variable `VOICE_LETTERS_A_DAY` and deploy again; `0` turns the voices off. The day starts at 00:00 UTC. When the limit is reached, the browser's voices take over. Radio shows may only use letters from the first half of the limit, so they can't take the voices away from the broadcasts. A radio show that doesn't fit isn't started.

### Recordings (optional, free)
People can share recordings of their own voice once the D1 database above is bound as `VOICE_DB`; the function makes its own table. Without it they can record and listen, but not share. All visitors together can save 40 a day: `RECORDINGS_A_DAY` changes that, and `0` turns sharing off. Together they take at most 400 MB of the 500 MB in the free database, and each one is deleted after 90 days. To delete one yourself, for example after a report, run this in the database's console, with the `id` from its link: `DELETE FROM recordings WHERE id = '...'; DELETE FROM recording_sounds WHERE id = '...'`.

### The Narrator Panel's voice
Its sentences are fixed, so each one is a recording in `public/voices`, made once with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open-source voice. They need no set-up and have no limit. After changing a sentence in `src/data/narratorLines.ts`, run `scripts/record-narrator.mjs` (it explains how); a test fails until you do, and on the site the browser's voice says that sentence. Comments and reviews written by Gemini, and the report card, are not recorded.

### The homepage's broadcast
The Opera Game has recordings too, made the same way, so it never uses the daily limit. Every move a visitor can try at its stops has a saved score in `src/data/opera-tries.json`, so each reply is always the same sentence. After changing a line it can say, run `scripts/record-narrator.mjs` again; a test fails until you do.

### Before a busy day
The free voices cover about six broadcasts a day. For more, the Cloudflare account needs the Workers Paid plan ($5 a month), and then `VOICE_LETTERS_A_DAY` can be higher. Above the free allowance, 1000 letters cost 1.5 cents, so a broadcast costs about 2 cents. A limit of `100000` is about 85 broadcasts, and costs at most about $1.40 a day on top of the plan. Without this, visitors past the limit hear their browser's voices.

### Fresher wording (optional, paid)
An AI can freshen up the commentators' wording once per broadcast. It is off until you add a Gemini key as an encrypted secret called `GEMINI_API_KEY`, under **Variables and Secrets** on the same page; it needs the database above too. `src/lib/check.ts` compares every line with the written one, and a line that states anything else is thrown away. To judge it yourself, put your key in `GEMINI_API_KEY`, run `npm run check-polish` and read `polish-report.txt`: it holds 100 lines next to the written ones, and costs a few cents. It has a limit of 50 broadcasts a day, at about half a cent each: `POLISHES_A_DAY`. As a second safety net, set a spending limit in Google's own billing settings.

> [!IMPORTANT]
> **Cross-Origin Isolation Headers**: The single-threaded engine used now works without these HTTP headers, so the site doesn't send them: `Cross-Origin-Opener-Policy` often makes Lighthouse show an error instead of a Performance score (`NO_NAVSTART`). Only a multi-threaded Stockfish build would need them, in `public/_headers`:
> ```text
> Cross-Origin-Opener-Policy: same-origin
> Cross-Origin-Embedder-Policy: require-corp
> ```
