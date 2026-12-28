import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { speakTextWithGemini, stopGeminiAudio, getBestLocalVoice } from '../utils/geminiTts';
import { playSound, soundFor, unlockSoundsOnTap } from '../lib/sounds';
import { useBoardKeys } from '../lib/keys';
import { flushSync } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { animate } from 'animejs';
import { gameAccuracy } from '../lib/accuracy';
import { turningPoint } from '../lib/beats';
import { betterMove, gradeMove, isWhiteToMove, winChance } from '../lib/grade';
import { playMove, targetsFrom, type MoveItem } from '../lib/moves';
import { PgnError, readPgn, sideName, type GameDetails, type PgnGame, type Side } from '../lib/pgn';
import { shareLink, unpackGame } from '../lib/share';
import type { ImportedGame } from '../lib/import';
import { forgetPlayer, loadPlayer, savePlayer } from '../lib/player';
import WelcomeBack from './WelcomeBack';
import GameImport from './GameImport';
import PlayerBar from './PlayerBar';
import PromotionPicker from './PromotionPicker';
import LookPicker from './LookPicker';
import Showcase from './Showcase';
import { useLook } from '../lib/look';
import { gameKey, loadAnalysis, saveAnalysis } from '../lib/cache';
import { findOpening, loadOpenings, type OpeningNames } from '../lib/openings';
import { DEEP_DEPTH, nextSearch, uncompared, unrefined } from '../lib/passes';
import { ENGINE_URL } from '../lib/engine';
import { openShowcase, SHOWCASE_DETAILS } from '../lib/showcase';
import { hushLines, sayLine } from '../lib/cloudVoices';
import { hush, unlockVoices } from '../lib/voices';
import { isNarratorLine, NARRATOR } from '../data/narratorLines';
import type { BeatGame } from '../lib/beats';

// Downloads after the page, so it doesn't hold up the board
const loadBroadcast = () => import('./Broadcast');
const Broadcast = lazy(loadBroadcast);
const Radio = lazy(() => import('./Radio'));

// Sample PGN game (Fried Liver Attack)
const SAMPLE_PGN = `[Event "Casual Game"]
[Site "Chess Narrator"]
[Date "2026.07.06"]
[White "Mentor"]
[Black "Student"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nce7 9. d4 c6 10. Bg5 h6 11. Bxe7 Bxe7 12. O-O-O Rf8 13. Qe4 Bg5+ 14. Kb1 Rf4 15. Qxe5+ Kf7 16. Nxd5 cxd5 17. Bxd5+ Kf8 *`;

const SAMPLE_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const START_SCORE = 35; // shown for the starting position until the engine has run

// The one sentence a new visitor sees. The homepage also shows it while this component loads.
export const HEADLINE = 'Paste your chess game and get a comment on every move.';

interface Props {
  isSharedGame?: boolean; // the page's address holds the game to open
}

export default function ChessInterface({ isSharedGame = false }: Props) {
  const look = useLook();
  const [hasStarted, setHasStarted] = useState(isSharedGame);
  const [linkError, setLinkError] = useState('');
  const [player, setPlayer] = useState(() => (isSharedGame ? null : loadPlayer())); // someone to welcome back
  const [playerGames, setPlayerGames] = useState<ImportedGame[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);

  // Play vs AI state
  const [gameMode, setGameMode] = useState<'analysis' | 'play'>('analysis');
  const [playerColor, setPlayerColor] = useState<'white' | 'black' | 'random'>('white');
  const [actualPlayerColor, setActualPlayerColor] = useState<'white' | 'black'>('white');
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard' | 'master'>('medium');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [gameStatus, setGameStatus] = useState<'active' | 'checkmate' | 'draw' | 'stalemate' | 'resigned'>('active');
  const [aiEngineStatus, setAiEngineStatus] = useState<'idle' | 'loading' | 'ready' | 'thinking'>('idle');

  // Chess board/moves state
  const [positionFen, setPositionFen] = useState(SAMPLE_FEN);
  const [loadedFenStart, setLoadedFenStart] = useState(SAMPLE_FEN);
  const [moves, setMoves] = useState<MoveItem[]>([]);
  const [loadedGame, setLoadedGame] = useState<{ details: GameDetails; moves: MoveItem[] } | null>(null); // who played, from the PGN
  const [currentMoveIndex, setCurrentMoveIndex] = useState(-1);
  // Both remember their position, so they lapse by themselves as soon as the board shows another one
  const [tapped, setTapped] = useState<{ fen: string; square: string } | null>(null);
  const [promoting, setPromoting] = useState<{ fen: string; from: string; to: string } | null>(null);
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [copiedText, setCopiedText] = useState<'fen' | 'pgn' | 'link' | null>(null);

  // Engine state
  const [engineStatus, setEngineStatus] = useState<'loading' | 'ready' | 'evaluating' | 'idle'>('idle');
  const [evalCache, setEvalCache] = useState<Record<string, number>>({});
  const [bestMovesCache, setBestMovesCache] = useState<Record<string, string>>({});
  const [depthCache, setDepthCache] = useState<Record<string, number>>({}); // how deep each score was searched
  const [gapCache, setGapCache] = useState<Record<string, number>>({}); // how much worse the second-best move is
  const [evalQueue, setEvalQueue] = useState<string[]>([]); // positions waiting for their quick look
  
  // Settings & Narration State
  const [narratorPersonality, setNarratorPersonality] = useState<'sarcastic' | 'supportive' | 'grandmaster' | 'pirate'>('sarcastic');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [useGemini, setUseGemini] = useState(false);
  const speechRef = useRef(0); // goes up when the narrator stops, so a voice that answers late stays quiet
  const [narratorText, setNarratorText] = useState(NARRATOR.greeting);
  const [displayedNarration, setDisplayedNarration] = useState('');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [ttsErrorMessage, setTtsErrorMessage] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Post-Game Review State
  const [showGameReview, setShowGameReview] = useState(false);
  const [gameReviewText, setGameReviewText] = useState('');
  const [isGeneratingReview, setIsGeneratingReview] = useState(false);

  // The game being broadcast, as it was when it started
  const [broadcast, setBroadcast] = useState<{ game: BeatGame; details: GameDetails | null; side: Side | null } | null>(null);
  const [radio, setRadio] = useState<{ game: BeatGame; details: GameDetails | null; side: Side | null } | null>(null);
  const [fanSide, setFanSide] = useState<Side | null>(null); // whose fans the commentators are. Null for neither.

  // Refs
  const autoplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const aiWorkerRef = useRef<Worker | null>(null);
  const chartPathRef = useRef<SVGPathElement>(null);
  const evaluatingFenRef = useRef<string | null>(null);
  const evaluatingDepthRef = useRef(0);
  const evaluatingLinesRef = useRef(1);
  const discardRef = useRef(false); // true while a cancelled search still owes us its last "bestmove"
  const newGameRef = useRef(false); // true when a game was just loaded and the engine should forget the last one
  const tempScoreRef = useRef<number>(0);
  const tempSecondScoreRef = useRef<number | null>(null);
  const evalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadIdRef = useRef(0); // goes up with each load, so a slow one can't replace a newer one
  const unsavedGameRef = useRef(''); // the loaded game's key, until its finished analysis is saved
  const lastNarratedFenRef = useRef<string | null>(null);
  const lastNarratedQualityRef = useRef('');
  const narrationIdRef = useRef(0); // goes up with each comment, so a late reply to an old one is ignored
  const lastSettingsRef = useRef({ personality: '', useGemini: false });
  const handleAiBestMoveRef = useRef<(bestMove: string) => void>(() => {});

  // Start the computer opponent's engine. Called for its first move, so just reading the page costs nothing.
  const startAiEngine = () => {
    const aiWorker = new Worker(ENGINE_URL);
    aiWorkerRef.current = aiWorker;
    setAiEngineStatus('loading');

    aiWorker.onmessage = (e: MessageEvent) => {
      const line = e.data;
      if (line === 'readyok') {
        setAiEngineStatus('ready');
      }

      // Parse bestmove from AI worker
      const bestmoveMatch = line.match(/^bestmove\s+(\S+)/);
      if (bestmoveMatch) {
        const bestMove = bestmoveMatch[1];
        handleAiBestMoveRef.current(bestMove);
      }
    };

    aiWorker.postMessage('uci');
    aiWorker.postMessage('isready');
    return aiWorker;
  };

  // Stop both engines and any sound when leaving the page
  useEffect(() => {
    return () => {
      aiWorkerRef.current?.terminate();
      workerRef.current?.terminate();
      aiWorkerRef.current = null;
      workerRef.current = null;
      if (evalTimeoutRef.current) clearTimeout(evalTimeoutRef.current);
      stopSpeaking();
    };
  }, []);

  // Load API key from local storage on mount
  useEffect(() => {
    const savedKey = localStorage.getItem('chess_narrator_gemini_key');
    if (savedKey) {
      setGeminiApiKey(savedKey);
      setUseGemini(true);
    }
  }, []);

  // Save key to local storage
  const handleSaveApiKey = (key: string) => {
    setGeminiApiKey(key);
    if (key.trim()) {
      localStorage.setItem('chess_narrator_gemini_key', key.trim());
      setUseGemini(true);
    } else {
      localStorage.removeItem('chess_narrator_gemini_key');
      setUseGemini(false);
    }
  };

  // Start the analysis engine. Called when the first position needs a score.
  const startEngine = () => {
    const worker = new Worker(ENGINE_URL);
    workerRef.current = worker;
    setEngineStatus('loading');

    worker.onmessage = (e: MessageEvent) => {
      const line = e.data;
      
      // Parse Stockfish logs
      if (line === 'readyok') {
        setEngineStatus(prev => prev === 'loading' ? 'ready' : prev);
      }

      // Parse score updates
      const cpMatch = line.match(/score cp (-?\d+)/);
      const mateMatch = line.match(/score mate (-?\d+)/);
      if ((cpMatch || mateMatch) && evaluatingFenRef.current) {
        const mateIn = mateMatch ? parseInt(mateMatch[1]) : 0;
        const score = cpMatch ? parseInt(cpMatch[1])
          : mateIn > 0 ? (10000 - mateIn * 100) : (-10000 - mateIn * 100);
        if (/ multipv 2 /.test(line)) tempSecondScoreRef.current = score;
        else tempScoreRef.current = score;
      }

      // Parse bestmove completion
      const bestmoveMatch = line.match(/^bestmove\s+(\S+)/);
      if (bestmoveMatch && evaluatingFenRef.current) {
        if (evalTimeoutRef.current) clearTimeout(evalTimeoutRef.current);
        const finishedFen = evaluatingFenRef.current;
        const bestMove = bestmoveMatch[1];
        const rawScore = tempScoreRef.current;
        
        // Normalize score to White's perspective
        const activeColor = finishedFen.split(' ')[1] || 'w';
        const normalizedScore = activeColor === 'w' ? rawScore : -rawScore;

        // A cancelled search stopped early, so its answer is thrown away
        if (discardRef.current) {
          // nothing to save
        } else if (evaluatingLinesRef.current === 2) {
          const second = tempSecondScoreRef.current;
          const gap = second === null ? 0 : winChance(rawScore) - winChance(second);
          setGapCache(prev => ({ ...prev, [finishedFen]: gap }));
        } else {
          setEvalCache(prev => ({ ...prev, [finishedFen]: normalizedScore }));
          setBestMovesCache(prev => ({ ...prev, [finishedFen]: bestMove }));
          const finishedDepth = evaluatingDepthRef.current;
          setDepthCache(prev => ({ ...prev, [finishedFen]: finishedDepth }));
        }
        
        discardRef.current = false;
        evaluatingFenRef.current = null;
        setEngineStatus('ready');
      }
    };

    // Initialize UCI protocol
    worker.postMessage('uci');
    worker.postMessage('isready');
  };

  // Populate evaluation queue when moves list or start FEN changes
  useEffect(() => {
    // Nothing to analyse on an untouched board. Loading a position or starting a match queues its own.
    if (moves.length === 0) return;

    const fensToEval: string[] = [];
    
    // Include starting position if not evaluated
    if (evalCache[loadedFenStart] === undefined) {
      fensToEval.push(loadedFenStart);
    }
    
    // Include all moves FENs if not evaluated
    for (const m of moves) {
      if (evalCache[m.fen] === undefined) {
        fensToEval.push(m.fen);
      }
    }
    
    if (fensToEval.length > 0) {
      setEvalQueue(prev => {
        // Filter out items already in queue
        const newItems = fensToEval.filter(f => !prev.includes(f));
        return [...prev, ...newItems];
      });
    }
  }, [moves, loadedFenStart, evalCache]);

  // Opening names download with the first move or game, not with the page
  const [openingNames, setOpeningNames] = useState<OpeningNames | null>(null);
  useEffect(() => {
    if (moves.length === 0 || openingNames) return;
    loadOpenings().then(setOpeningNames).catch((err) => console.warn('No opening names:', err));
  }, [moves, openingNames]);
  const opening = React.useMemo(() => (openingNames ? findOpening(moves, openingNames) : null), [moves, openingNames]);

  // Run the next search: quick looks first, then the deeper pass
  const toRefine = unrefined([loadedFenStart, ...moves.map(m => m.fen)], evalCache, depthCache);
  const toCompare = uncompared(loadedFenStart, moves, bestMovesCache, gapCache);
  useEffect(() => {
    if (evalQueue.length > 0 && !workerRef.current) {
      startEngine();
      return;
    }
    if (engineStatus !== 'ready' || !workerRef.current || evaluatingFenRef.current) return;
    const next = nextSearch(evalQueue, toRefine, toCompare);
    if (next) {
      const nextFen = next.fen;
      setEvalQueue(prev => prev.filter(f => f !== nextFen));
      
      setEngineStatus('evaluating');
      evaluatingFenRef.current = nextFen;
      // Starting the deeper pass with a clear memory gave scores closer to Lichess's than building on the quick one
      if (next.depth === DEEP_DEPTH && evaluatingDepthRef.current !== DEEP_DEPTH) newGameRef.current = true;
      evaluatingDepthRef.current = next.depth;
      if (next.lines !== evaluatingLinesRef.current) {
        evaluatingLinesRef.current = next.lines;
        workerRef.current.postMessage(`setoption name MultiPV value ${next.lines}`);
      }
      tempScoreRef.current = 0;
      tempSecondScoreRef.current = null;
      
      if (newGameRef.current) {
        workerRef.current.postMessage('ucinewgame'); // clears its memory
        newGameRef.current = false;
      }
      workerRef.current.postMessage(`position fen ${nextFen}`);
      workerRef.current.postMessage(`go depth ${next.depth}`);

      if (evalTimeoutRef.current) clearTimeout(evalTimeoutRef.current);
      evalTimeoutRef.current = setTimeout(() => {
        // Out of time: the engine answers "stop" with its best move and score so far, and onmessage saves them
        if (evaluatingFenRef.current === nextFen) workerRef.current?.postMessage('stop');
      }, 3000);
    }
  }, [evalQueue, engineStatus, moves, loadedFenStart, evalCache, depthCache, bestMovesCache, gapCache]);

  // Save a loaded game once all three passes are done. If moves were added to it, it is no longer that game.
  useEffect(() => {
    if (!unsavedGameRef.current || moves.length === 0 || evalQueue.length > 0 || toRefine.length > 0 || toCompare.length > 0) return;
    if (gameKey(loadedFenStart, moves) !== unsavedGameRef.current) return;
    const positions = [loadedFenStart, ...moves.map(m => m.fen)];
    if (positions.some(fen => depthCache[fen] !== DEEP_DEPTH)) return;
    saveAnalysis(unsavedGameRef.current, { evalCache, bestMovesCache, gapCache });
    unsavedGameRef.current = '';
  }, [moves, loadedFenStart, evalQueue, evalCache, bestMovesCache, depthCache, gapCache]);

  // Stop the running search and throw away its answer. The engine only becomes 'ready' again
  // once its last "bestmove" arrives, so that reply can't be mistaken for the next position's.
  const cancelSearch = () => {
    if (!evaluatingFenRef.current || !workerRef.current) return;
    if (evalTimeoutRef.current) clearTimeout(evalTimeoutRef.current);
    discardRef.current = true;
    workerRef.current.postMessage('stop');
  };

  // Evaluate a new FEN immediately. One that is already waiting or running keeps its place: the
  // engine's scores depend on what it searched before, so clicking around must not change the order.
  const prioritizeEvaluation = (fen: string) => {
    if (evalCache[fen] !== undefined || evaluatingFenRef.current === fen || evalQueue.includes(fen)) return;
    
    // Put this FEN at the front of the queue
    setEvalQueue(prev => [fen, ...prev.filter(f => f !== fen)]);

    // Interrupt current evaluation if it is running and is NOT this fen
    if (engineStatus === 'evaluating' && evaluatingFenRef.current !== fen) {
      cancelSearch();
    }
  };

  // Who played a move, and its number, come from the position before it: a game can start with
  // Black to move, or at any move number, so counting moves from the start gets both wrong.
  const fenBefore = (index: number) => (index <= 0 ? loadedFenStart : moves[index - 1].fen);
  const isWhiteMove = (index: number) => isWhiteToMove(fenBefore(index));
  const getMoveNumber = (index: number) => parseInt(fenBefore(index).split(' ')[5]) || 1;

  // "12.Nf3" for White, "12...Nf6" for Black
  const getMoveLabel = (index: number) => `${getMoveNumber(index)}${isWhiteMove(index) ? '.' : '...'}${moves[index].san}`;

  // The moves as text, like "1. e4 e5 2. Nf3"
  const getMovesText = () => moves.map((m, i) => {
    if (isWhiteMove(i)) return `${getMoveNumber(i)}. ${m.san}`;
    return i === 0 ? `${getMoveNumber(i)}... ${m.san}` : m.san;
  }).join(' ');

  // Helper to check if it is the player's turn
  const getIsPlayersTurn = () => {
    if (gameMode !== 'play') return true;
    if (gameStatus !== 'active') return false;
    const tempChess = new Chess(loadedFenStart);
    for (let i = 0; i <= currentMoveIndex; i++) {
      tempChess.move(moves[i].san);
    }
    const activeColor = tempChess.turn();
    return (actualPlayerColor === 'white' && activeColor === 'w') || 
           (actualPlayerColor === 'black' && activeColor === 'b');
  };
  const isPlayersTurn = getIsPlayersTurn();
  const canMove = gameMode !== 'play' || (gameStatus === 'active' && !isAiThinking && isPlayersTurn);

  const selectedSquare = canMove && tapped?.fen === positionFen ? tapped.square : null;
  const targets = React.useMemo(
    () => (selectedSquare && targetsFrom(positionFen, selectedSquare)) || {},
    [positionFen, selectedSquare]
  );
  const promotion = canMove && promoting?.fen === positionFen ? promoting : null;

  // Apply AI move on the board
  const applyAiMove = (bestMove: string) => {
    if (bestMove === '(none)' || bestMove === 'none') {
      // AI has no moves, probably checkmate or stalemate
      return;
    }

    try {
      const from = bestMove.slice(0, 2);
      const to = bestMove.slice(2, 4);
      const promotion = bestMove.slice(4, 5) || undefined;

      const tempChess = new Chess(loadedFenStart);
      for (let i = 0; i <= currentMoveIndex; i++) {
        tempChess.move(moves[i].san);
      }

      const newMove = playMove(tempChess, { from, to, promotion });

      const updatedMoves = [...moves.slice(0, currentMoveIndex + 1), newMove];
      setMoves(updatedMoves);
      
      // Trigger evaluation for this new FEN immediately
      prioritizeEvaluation(newMove.fen);

      setCurrentMoveIndex(updatedMoves.length - 1);
      setPositionFen(newMove.fen);
      setIsAiThinking(false);

      // Check if game is over
      if (tempChess.isGameOver()) {
        if (tempChess.isCheckmate()) {
          setGameStatus('checkmate');
        } else if (tempChess.isDraw() || tempChess.isStalemate() || tempChess.isThreefoldRepetition() || tempChess.isInsufficientMaterial()) {
          setGameStatus('draw');
        }
      }
    } catch (e) {
      console.error("Error applying AI move:", e);
      setIsAiThinking(false);
    }
  };

  // Keep callback ref updated
  useEffect(() => {
    handleAiBestMoveRef.current = (bestMove: string) => {
      applyAiMove(bestMove);
    };
  });

  // Trigger AI move search
  const triggerAiMove = (currentMoves: MoveItem[], currentIndex: number) => {
    if (isAiThinking || gameStatus !== 'active') return;

    const tempChess = new Chess(loadedFenStart);
    for (let i = 0; i <= currentIndex; i++) {
      tempChess.move(currentMoves[i].san);
    }

    if (tempChess.isGameOver()) return;

    setIsAiThinking(true);
    setAiEngineStatus('thinking');

    let skillLevel = 6;
    let depth = 6;
    switch (aiDifficulty) {
      case 'easy':
        skillLevel = 0;
        depth = 2;
        break;
      case 'medium':
        skillLevel = 6;
        depth = 6;
        break;
      case 'hard':
        skillLevel = 12;
        depth = 10;
        break;
      case 'master':
        skillLevel = 20;
        depth = 15;
        break;
    }

    const aiWorker = aiWorkerRef.current ?? startAiEngine();
    aiWorker.postMessage(`setoption name Skill Level value ${skillLevel}`);
    aiWorker.postMessage(`position fen ${tempChess.fen()}`);
    
    // Add artificial delay for human-like speed
    const delay = aiDifficulty === 'easy' ? 400 : (aiDifficulty === 'medium' ? 800 : 0);
    
    setTimeout(() => {
      if (aiWorkerRef.current) {
        aiWorkerRef.current.postMessage(`go depth ${depth}`);
      }
    }, delay);
  };

  // Listen for turn shifts to trigger AI player
  useEffect(() => {
    if (gameMode !== 'play' || gameStatus !== 'active' || isAiThinking) return;
    // Looking back at an earlier move is not a new turn, and a reply there would erase the rest of the game
    if (currentMoveIndex !== moves.length - 1) return;

    const tempChess = new Chess(loadedFenStart);
    for (let i = 0; i <= currentMoveIndex; i++) {
      tempChess.move(moves[i].san);
    }

    const activeColor = tempChess.turn();
    const isPlayersTurn = (actualPlayerColor === 'white' && activeColor === 'w') || 
                          (actualPlayerColor === 'black' && activeColor === 'b');

    if (!isPlayersTurn && !tempChess.isGameOver()) {
      triggerAiMove(moves, currentMoveIndex);
    }
  }, [currentMoveIndex, moves, gameMode, gameStatus, actualPlayerColor, aiDifficulty]);


  // Clear autoplay on unmount
  useEffect(() => {
    return () => {
      if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current);
    };
  }, []);

  // Handle autoplay stepping (waits for audio narration to finish)
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const step = () => {
      if (!isPlaying) return;

      // If audio is currently playing, check again in 500ms
      if (isPlayingAudio) {
        timeoutId = setTimeout(step, 500);
        return;
      }

      setCurrentMoveIndex((prevIndex) => {
        if (prevIndex < moves.length - 1) {
          const nextIndex = prevIndex + 1;
          setPositionFen(moves[nextIndex].fen);
          
          // Schedule next step in 3500ms
          timeoutId = setTimeout(step, 3500);
          return nextIndex;
        } else {
          setIsPlaying(false);
          return prevIndex;
        }
      });
    };

    if (isPlaying) {
      // Start the autoplay timer
      timeoutId = setTimeout(step, 3500);
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isPlaying, isPlayingAudio, moves]);

  useEffect(unlockSoundsOnTap, []);

  // Play a sound when the move on the board changes
  const prevMoveIndexRef = useRef(currentMoveIndex);
  useEffect(() => {
    if (currentMoveIndex !== prevMoveIndexRef.current) {
      const prev = prevMoveIndexRef.current;
      prevMoveIndexRef.current = currentMoveIndex;
      
      // Play sound on stepping forward or backward
      if (currentMoveIndex > -1) {
        const move = moves[currentMoveIndex];
        if (move) {
          // A draw by repetition doesn't show in the position, only in the game's status
          const isLastMove = currentMoveIndex === moves.length - 1;
          playSound(isLastMove && gameMode === 'play' && gameStatus !== 'active' ? 'end' : soundFor(move));
        }
      } else if (currentMoveIndex === -1 && prev > -1) {
        playSound('move'); // Board reset sound
      }
    }
  }, [currentMoveIndex, moves]);

  // Handle narration typing animation
  useEffect(() => {
    if (!narratorText) {
      setDisplayedNarration('');
      return;
    }

    setDisplayedNarration('');
    let index = 0;
    const interval = setInterval(() => {
      setDisplayedNarration((prev) => {
        if (index < narratorText.length) {
          const nextChar = narratorText.charAt(index);
          index++;
          return prev + nextChar;
        } else {
          clearInterval(interval);
          return prev;
        }
      });
    }, 15); // Fast, readable typewriter animation

    return () => clearInterval(interval);
  }, [narratorText]);

  // The graph shows White's winning chances: the top edge is a win for White, the bottom one for Black
  const chartWidth = 500;
  const chartHeight = 120;
  const chartPadding = 15;
  const chartPoints = [loadedFenStart, ...moves.map(m => m.fen)].map((fen, i) => {
    const score = evalCache[fen];
    const chance = score === undefined ? null : winChance(score);
    return {
      index: i - 1,
      chance,
      x: chartPadding + i * ((chartWidth - chartPadding * 2) / Math.max(1, moves.length)),
      y: chartPadding + (1 - (chance ?? 50) / 100) * (chartHeight - chartPadding * 2), // level until it has a score
    };
  });
  const chartPathD = moves.length === 0 ? '' : chartPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');

  // Slide the line to its new scores. Only this effect sets the path, and a newer score stops the slide in progress,
  // so the line always ends on its dots. With a different number of moves there is nothing to slide between.
  useEffect(() => {
    const path = chartPathRef.current;
    if (!path) return;
    const shown = path.getAttribute('d') ?? '';
    if (shown.split('L').length !== chartPathD.split('L').length) {
      path.setAttribute('d', chartPathD);
      return;
    }
    const slide = animate(path, { d: [shown, chartPathD], ease: 'outQuad', duration: 350 });
    return () => { slide.cancel(); };
  }, [chartPathD]);

  // Whichever voice is speaking
  const stopSpeaking = () => {
    speechRef.current++;
    stopGeminiAudio();
    hushLines();
    hush();
    setIsPlayingAudio(false);
  };

  // Speak narrator commentary (TTS)
  const speakText = (text: string) => {
    stopSpeaking();
    const speech = speechRef.current;

    const cleanText = text
      .replace(/\[.*?\]/g, '') // strip brackets
      .replace(/Challenge!/g, '') // strip challenge exclamation
      .replace(/\b\d+\.\s*(\.+\s*)?/g, '') // strip move numbers like "1." or "12. ..."
      .replace(/[+#]/g, '') // strip check (+) and checkmate (#) symbols
      .trim();
    
    if (!cleanText) return;

    // If Gemini is enabled and key is available, use Gemini TTS
    if (useGemini && geminiApiKey.trim()) {
      setIsPlayingAudio(true);
      speakTextWithGemini(cleanText, narratorPersonality, geminiApiKey)
        .then(() => {
          setIsPlayingAudio(false);
          setTtsStatus('success');
          setTtsErrorMessage('');
        })
        .catch((err) => {
          console.error("Gemini TTS playback failed, falling back to Web Speech:", err);
          setTtsStatus('error');
          setTtsErrorMessage(err.message || String(err));
          fallbackSpeak(cleanText);
        });
    } else if (isNarratorLine(text)) {
      // The commentators' better voice, or the browser's if that one can't
      setIsPlayingAudio(true);
      sayLine('analyst', text).then((wasSaid) => {
        if (speech !== speechRef.current) return; // stopped, or something else is being said
        setIsPlayingAudio(false);
        if (!wasSaid) fallbackSpeak(cleanText);
      });
    } else {
      // Otherwise use fallback local browser speech synthesis
      fallbackSpeak(cleanText);
    }
  };

  const fallbackSpeak = (cleanText: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const selectedVoice = getBestLocalVoice(voices, narratorPersonality);
    
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }
    
    // Choose pitch and rate based on personality
    if (narratorPersonality === 'pirate') {
      utterance.pitch = 0.7;
      utterance.rate = 0.9;
    } else if (narratorPersonality === 'grandmaster') {
      utterance.pitch = 0.85;
      utterance.rate = 0.95;
    } else if (narratorPersonality === 'supportive') {
      utterance.pitch = 1.05;
      utterance.rate = 1.0;
    } else {
      utterance.pitch = 1.0;
      utterance.rate = 1.05;
    }
    
    const speech = speechRef.current;
    const finish = () => {
      if (speech === speechRef.current) setIsPlayingAudio(false);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    
    setIsPlayingAudio(true);
    window.speechSynthesis.speak(utterance);
  };

  // Trigger narration logic when current position changes
  useEffect(() => {
    const activeFen = currentMoveIndex === -1 ? loadedFenStart : moves[currentMoveIndex]?.fen;
    if (!activeFen) return;

    // Check if settings or FEN changed to prevent redundant commentary triggers
    const settingsChanged = lastSettingsRef.current.personality !== narratorPersonality || lastSettingsRef.current.useGemini !== useGemini;
    const alreadyNarrated = lastNarratedFenRef.current === activeFen && !settingsChanged;
    // The deeper pass can change a verdict. Then the comment is rewritten, but not read aloud again.
    const verdict = getMoveQualityInfo(currentMoveIndex)?.quality ?? '';
    const isCorrection = alreadyNarrated && verdict !== lastNarratedQualityRef.current;
    if (alreadyNarrated && !isCorrection) {
      return;
    }
    const narrationId = ++narrationIdRef.current;
    lastNarratedQualityRef.current = verdict;

    if (currentMoveIndex === -1) {
      setNarratorText(NARRATOR.ready);
      lastNarratedFenRef.current = activeFen;
      lastSettingsRef.current = { personality: narratorPersonality, useGemini };
      return;
    }

    const move = moves[currentMoveIndex];
    if (!move) return;
    const fen_curr = move.fen;
    const fen_prev = currentMoveIndex === 0 ? loadedFenStart : (moves[currentMoveIndex - 1]?.fen || loadedFenStart);
    
    prioritizeEvaluation(fen_curr);
    prioritizeEvaluation(fen_prev);

    const score_curr = evalCache[fen_curr];
    const score_prev = evalCache[fen_prev];

    if (score_curr === undefined || score_prev === undefined) {
      setNarratorText("Calculating evaluation of this junction... Hang on.");
      return;
    }

    // Mark as narrated (or in progress) so we don't trigger it again
    lastNarratedFenRef.current = activeFen;
    lastSettingsRef.current = { personality: narratorPersonality, useGemini };

    const isWhite = isWhiteMove(currentMoveIndex);
    const change = isWhite ? (score_curr - score_prev) : (score_prev - score_curr);
    const prevFen = currentMoveIndex === 0 ? loadedFenStart : moves[currentMoveIndex - 1]?.fen;
    const bestMove = bestMovesCache[prevFen] || '';
    
    const qualityInfo = getMoveQualityInfo(currentMoveIndex);
    const baseQuality = qualityInfo ? qualityInfo.quality : 'good';

    // The narrator has no lines for book moves, so it treats them as good ones
    const narrationQuality = baseQuality === 'book' ? 'good' : baseQuality;

    const tempChessForEnd = new Chess(loadedFenStart);
    for (let i = 0; i <= currentMoveIndex; i++) {
      tempChessForEnd.move(moves[i].san);
    }
    const isCheckmate = tempChessForEnd.isCheckmate();
    const isDraw = tempChessForEnd.isDraw();

    const generateCommentary = async () => {
      let response = '';
      if (useGemini && geminiApiKey.trim()) {
        setNarratorText("Consulting Gemini AI's chess wits...");
        response = await generateGeminiCommentary(
          move, 
          narrationQuality, 
          change / 100, 
          bestMove, 
          narratorPersonality, 
          geminiApiKey,
          isCheckmate,
          isDraw
        );
      } else {
        response = getWittyCritique(move, narrationQuality as any, change, narratorPersonality);
        if (isDraw) {
          const drawComments = {
            sarcastic: " And it's a draw. Neither of you could find a way to win. Fascinating.",
            supportive: " The game ended in a draw! A very hard-fought battle by both sides.",
            grandmaster: " Draw. The position is completely simplified or drawn by rule. Standard resolution.",
            pirate: " Shiver me timbers, it's a draw! No loot for either of us today!"
          };
          response += drawComments[narratorPersonality] || drawComments.sarcastic;
        }
      }

      if (narrationId === narrationIdRef.current) {
        setNarratorText(response);
        if (autoSpeak && !isCorrection) speakText(response);
      }
    };

    generateCommentary();
  }, [currentMoveIndex, moves, loadedFenStart, evalCache, bestMovesCache, gapCache, opening, narratorPersonality, useGemini, geminiApiKey, autoSpeak]);

  // On phones the box and its list are far below the board
  const showBoard = () => {
    const board = document.getElementById('board');
    if (board && board.getBoundingClientRect().top < 0) board.scrollIntoView({ block: 'start' });
  };

  // Opens a game, seen and told from one side if a side is given
  const openGame = async ({ startFen, moves: loadedMoves, details }: PgnGame, color?: 'white' | 'black') => {
    const loadId = ++loadIdRef.current;
    setIsPlaying(false);
    const key = gameKey(startFen, loadedMoves);
    const saved = await loadAnalysis(key);
    if (loadId !== loadIdRef.current) return;
    unsavedGameRef.current = saved ? '' : key;

    // Interrupt any current evaluation
    cancelSearch();
    newGameRef.current = true;

    if (color) setBoardOrientation(color);
    setFanSide(color ?? null);
    setMoves(loadedMoves);
    setLoadedGame(details && { details, moves: loadedMoves });
    setLoadedFenStart(startFen);
    
    // Reset caches for the new game but keep the score of the usual starting position
    const positions = [startFen, ...loadedMoves.map(m => m.fen)];
    setEvalCache(saved?.evalCache ?? (startFen === SAMPLE_FEN ? { [SAMPLE_FEN]: START_SCORE } : {}));
    setBestMovesCache(saved?.bestMovesCache ?? {});
    setGapCache(saved?.gapCache ?? {});
    setDepthCache(saved ? Object.fromEntries(positions.map(fen => [fen, DEEP_DEPTH])) : {});
    setEvalQueue(saved ? [] : positions);

    setCurrentMoveIndex(-1);
    setPositionFen(startFen);

    // Reset narration tracking
    lastNarratedFenRef.current = null;
    setShowGameReview(false);
    setGameReviewText('');
    setIsGeneratingReview(false);
    showBoard();
  };

  // Returns what went wrong, or nothing
  const handleLoadPgn = async (pgn: string, color?: 'white' | 'black') => {
    try {
      await openGame(readPgn(pgn), color);
      return '';
    } catch (err) {
      if (err instanceof PgnError) return err.message;
      console.error('Could not open the game:', err);
      return 'Something went wrong. Try again.';
    }
  };

  // Open the game in the page's address
  useEffect(() => {
    if (!isSharedGame) return;
    try {
      const game = unpackGame(window.location.search);
      openGame(game, game.side ?? undefined);
    } catch {
      setHasStarted(false);
      setLinkError("This link is broken, so its game can't be opened. Ask for it again, or open a game of your own.");
    }
  }, []);

  // Set up a position that readInput has checked
  const handleLoadFen = (fen: string) => {
    loadIdRef.current++;
    setIsPlaying(false);

    // Interrupt any current evaluation
    cancelSearch();
    newGameRef.current = true;

    setMoves([]);
    setLoadedGame(null);
    setFanSide(null);
    setLoadedFenStart(fen);
    setEvalCache({});
    setBestMovesCache({});
    setDepthCache({});
    setGapCache({});
    setEvalQueue([fen]);

    setCurrentMoveIndex(-1);
    setPositionFen(fen);

    // Reset narration tracking
    lastNarratedFenRef.current = null;
    setShowGameReview(false);
    setGameReviewText('');
    setIsGeneratingReview(false);
    showBoard();
  };

  const handleStartPlayGame = () => {
    loadIdRef.current++;
    setIsPlaying(false);
    
    let chosenColor: 'white' | 'black' = 'white';
    if (playerColor === 'random') {
      chosenColor = Math.random() < 0.5 ? 'white' : 'black';
    } else {
      chosenColor = playerColor;
    }
    
    setActualPlayerColor(chosenColor);
    setBoardOrientation(chosenColor);
    setFanSide(chosenColor);
    
    setMoves([]);
    setLoadedGame(null);
    const startFen = loadedFenStart || SAMPLE_FEN;
    setLoadedFenStart(startFen);
    
    setEvalCache({});
    setBestMovesCache({});
    setDepthCache({});
    setGapCache({});
    setEvalQueue([startFen]);
    
    setCurrentMoveIndex(-1);
    setPositionFen(startFen);
    
    setGameStatus('active');
    setIsAiThinking(false);
    
    lastNarratedFenRef.current = null;
    setShowGameReview(false);
    setGameReviewText('');
    setIsGeneratingReview(false);
  };

  const handleResign = () => {
    setGameStatus('resigned');
    playSound('end');
    setIsPlaying(false);
    
    const resignationComments = {
      sarcastic: "Folding the tent already? I suppose saving yourself the embarrassment is a strategy.",
      supportive: "It was a tough game, but resigning shows great respect and sportsmanship. Let's analyze and improve!",
      grandmaster: "A standard decision. The position was lost positional chess. Resignation is the proper etiquette here.",
      pirate: "Arrr! Ye raised the white flag! Safe voyage back to land, matey!"
    };
    
    const comment = resignationComments[narratorPersonality] || resignationComments.sarcastic;
    setNarratorText(comment);
    if (autoSpeak) speakText(comment);
  };

  // Jump to specific index in moves history
  const jumpToMove = (index: number) => {
    if (isAiThinking) return; // its reply belongs to the position on the board now
    setIsPlaying(false);
    if (index < -1 || index >= moves.length) return;
    setCurrentMoveIndex(index);
    if (index === -1) {
      setPositionFen(loadedFenStart);
    } else {
      setPositionFen(moves[index].fen);
    }
  };

  const flipBoard = () => setBoardOrientation(prev => prev === 'white' ? 'black' : 'white');

  useBoardKeys({
    back: () => jumpToMove(currentMoveIndex - 1),
    forward: () => jumpToMove(currentMoveIndex + 1),
    flip: flipBoard,
    play: moves.length > 0 ? () => setIsPlaying(!isPlaying) : undefined,
  });

  // Tap a piece to see its moves, then tap where it should go
  const handleSquareClick = (square: string) => {
    if (!canMove) return;
    if (selectedSquare && targets[square]) {
      movePiece(selectedSquare, square);
    } else if (square !== selectedSquare && targetsFrom(positionFen, square)) {
      setTapped({ fen: positionFen, square });
    } else {
      setTapped(null);
    }
  };

  // Plays a tapped or dragged move. Without a piece to promote to, a promotion opens the picker instead.
  const movePiece = (sourceSquare: string, targetSquare: string, promoteTo?: string) => {
    if (!canMove) return false;

    if (!promoteTo && targetsFrom(positionFen, sourceSquare)?.[targetSquare]?.isPromotion) {
      setTapped(null);
      setPromoting({ fen: positionFen, from: sourceSquare, to: targetSquare });
      return false;
    }

    try {
      const tempChess = new Chess(loadedFenStart);
      
      // Replay moves up to current index
      for (let i = 0; i <= currentMoveIndex; i++) {
        tempChess.move(moves[i].san);
      }

      const newMove = playMove(tempChess, {
        from: sourceSquare,
        to: targetSquare,
        promotion: promoteTo,
      });

      const updatedMoves = [...moves.slice(0, currentMoveIndex + 1), newMove];
      setMoves(updatedMoves);
      
      // Trigger evaluation for this new FEN immediately
      prioritizeEvaluation(newMove.fen);

      setCurrentMoveIndex(updatedMoves.length - 1);
      setPositionFen(newMove.fen);

      // Check if game is over
      if (gameMode === 'play') {
        if (tempChess.isGameOver()) {
          if (tempChess.isCheckmate()) {
            setGameStatus('checkmate');
          } else if (tempChess.isDraw() || tempChess.isStalemate() || tempChess.isThreefoldRepetition() || tempChess.isInsufficientMaterial()) {
            setGameStatus('draw');
          }
        }
      }

      return true;
    } catch (e) {
      return false;
    }
  };

  // The rules live in src/lib/grade.ts
  const gradedGame = { moves, startFen: loadedFenStart, evalCache, bestMovesCache, gapCache, bookMoves: opening?.moves };
  const getMoveQualityInfo = (index: number) => gradeMove(index, gradedGame);
  const better = betterMove(currentMoveIndex, gradedGame);

  // Helper to calculate summary statistics for white and black
  const calculateStats = () => {
    const whiteStats = { brilliant: 0, best: 0, excellent: 0, good: 0, book: 0, interesting: 0, dubious: 0, mistake: 0, blunder: 0, only_move: 0, unclear: 0 };
    const blackStats = { brilliant: 0, best: 0, excellent: 0, good: 0, book: 0, interesting: 0, dubious: 0, mistake: 0, blunder: 0, only_move: 0, unclear: 0 };
    
    moves.forEach((move, idx) => {
      const isWhite = isWhiteMove(idx);
      const stats = isWhite ? whiteStats : blackStats;
      
      const qualityInfo = getMoveQualityInfo(idx);
      if (qualityInfo) {
        const q = qualityInfo.quality;
        if (q in stats) {
          stats[q as keyof typeof stats]++;
        } else {
          stats.good++;
        }
      } else {
        stats.good++;
      }
    });
    
    return { whiteStats, blackStats };
  };

  // Check if all moves in the game have been evaluated
  const isGameFullyEvaluated = () => {
    if (moves.length === 0) return false;
    if (evalCache[loadedFenStart] === undefined) return false;
    for (const m of moves) {
      if (evalCache[m.fen] === undefined) return false;
    }
    return true;
  };

  // Get count of evaluated positions
  const getEvaluatedCount = () => {
    let count = 0;
    if (evalCache[loadedFenStart] !== undefined) count++;
    moves.forEach(m => {
      if (evalCache[m.fen] !== undefined) count++;
    });
    return count;
  };

  // Find the turning point of the game (the error that gave up the most winning chances)
  const getTurningPoint = () => {
    const worst = turningPoint(gradedGame);
    if (!worst) return { idx: -1, player: '', drop: 0 };
    return { idx: worst.index, player: isWhiteMove(worst.index) ? 'White' : 'Black', drop: worst.lost };
  };

  // Offline local fallback report card summary builder
  const generateLocalReportCard = (
    whiteAccuracy: string,
    blackAccuracy: string,
    whiteStats: any,
    blackStats: any,
    personality: string
  ) => {
    const turningPoint = getTurningPoint();
    let turningText = '';
    if (turningPoint.idx !== -1) {
      const moveStr = getMoveLabel(turningPoint.idx);
      turningText = `The critical turning point was on move ${moveStr}, where ${turningPoint.player}'s winning chances fell by ${Math.round(turningPoint.drop)} points out of 100.`;
    }

    let intro = '';
    let comparison = '';
    let advice = '';

    if (personality === 'pirate') {
      intro = `Ahoy! A fine battle on the high seas! White fought with an accuracy of ${whiteAccuracy}, while Black sailed with ${blackAccuracy}.`;
      if (turningText) {
        comparison = ` Shiver me timbers! ${turningText} This is where the crew walked the plank!`;
      }
      advice = ` Keep yer eyes on the horizon and guard yer treasure next time, ye scallywags!`;
    } else if (personality === 'sarcastic') {
      intro = `Well, that was certainly a game of chess. White played with ${whiteAccuracy} accuracy, and Black managed ${blackAccuracy}.`;
      if (turningText) {
        comparison = ` ${turningText} Stockfish wept. A truly historic donation of material.`;
      } else {
        comparison = ` Surprisingly, neither side blundered into oblivion. A miracle.`;
      }
      advice = ` Perhaps both of you should practice against a brick wall. It might make fewer mistakes.`;
    } else if (personality === 'grandmaster') {
      intro = `The match concluded with White showing an accuracy of ${whiteAccuracy}, compared to Black's ${blackAccuracy}.`;
      if (turningText) {
        comparison = ` Positional balance collapsed under pressure. ${turningText} This tactical error determined the outcome.`;
      }
      advice = ` Refine your opening setups and focus on calculating forcing lines.`;
    } else {
      intro = `What a fantastic game! White's accuracy was ${whiteAccuracy}, and Black's was ${blackAccuracy}.`;
      if (turningText) {
        comparison = ` ${turningText} Don't worry, mistakes are the best way to learn!`;
      }
      advice = ` Focus on keeping your pieces defended and look out for forks. Keep practicing!`;
    }

    return `${intro}${comparison}${advice}`;
  };

  // Render the post-game review panel
  const renderGameReview = () => {
    const { whiteStats, blackStats } = calculateStats();
    const accuracy = gameAccuracy([loadedFenStart, ...moves.map(m => m.fen)], evalCache);
    // A side that never moved has no accuracy
    const whiteAccuracy = accuracy.white === null ? 'n/a' : `${accuracy.white}%`;
    const blackAccuracy = accuracy.black === null ? 'n/a' : `${accuracy.black}%`;

    // Filter key moments (Brilliants, Blunders, Mistakes)
    const keyMoments: { idx: number; move: MoveItem; qualityInfo: any }[] = [];
    moves.forEach((move, idx) => {
      const qualityInfo = getMoveQualityInfo(idx);
      if (qualityInfo && (qualityInfo.quality === 'brilliant' || qualityInfo.quality === 'blunder' || qualityInfo.quality === 'mistake')) {
        keyMoments.push({ idx, move, qualityInfo });
      }
    });

    const handleGenerateReview = async () => {
      setIsGeneratingReview(true);
      try {
        let review = '';
        if (useGemini && geminiApiKey.trim()) {
          const turningPoint = getTurningPoint();
          let turningPointText = '';
          if (turningPoint.idx !== -1) {
            const moveStr = getMoveLabel(turningPoint.idx);
            turningPointText = `The critical turning point occurred on move ${moveStr} when ${turningPoint.player} made an error that cut their winning chances by ${Math.round(turningPoint.drop)} points out of 100.`;
          }

          const pgnString = getMovesText();

          const prompt = `You are a professional, witty chess coach and analyst. Write a post-game "report card" summary for this chess match in the voice of a ${narratorPersonality} chess commentator.
Here are the game details:
Moves played: ${pgnString}
White Accuracy: ${whiteAccuracy}
Black Accuracy: ${blackAccuracy}
White Move Breakdown: Brilliants: ${whiteStats.brilliant}, Bests: ${whiteStats.best}, Excellents: ${whiteStats.excellent}, Goods: ${whiteStats.good}, Books: ${whiteStats.book}, Mistakes: ${whiteStats.mistake}, Blunders: ${whiteStats.blunder}
Black Move Breakdown: Brilliants: ${blackStats.brilliant}, Bests: ${blackStats.best}, Excellents: ${blackStats.excellent}, Goods: ${blackStats.good}, Books: ${blackStats.book}, Mistakes: ${blackStats.mistake}, Blunders: ${blackStats.blunder}
${turningPointText}

Please write a cohesive, engaging summary paragraph of about 80-120 words. Focus on the overall narrative of the game, how the players started, the critical turning point, and what they need to work on. Speak directly to the players or the reader. Keep the tone highly customized to your ${narratorPersonality} personality (e.g. dry sarcastic jabs for sarcastic, pirate lingo for pirate, supportive advice for supportive, and strict academic positional analysis for grandmaster). Do not include FEN coordinates or raw score change numbers.`;

          review = await askGemini(prompt, geminiApiKey, 1000);
        } else {
          review = generateLocalReportCard(whiteAccuracy, blackAccuracy, whiteStats, blackStats, narratorPersonality);
        }
        setGameReviewText(review);
      } catch (err: any) {
        console.error("Game Review API Error:", err);
        const fallback = generateLocalReportCard(whiteAccuracy, blackAccuracy, whiteStats, blackStats, narratorPersonality);
        setGameReviewText(`[Gemini Error: ${err.message}]. Fallback:\n\n${fallback}`);
      } finally {
        setIsGeneratingReview(false);
      }
    };

    return (
      <div className="flex flex-col gap-5 flex-grow animate-fadeIn">
        {/* 1. Accuracy Panels */}
        <div className="grid grid-cols-2 gap-4">
          <div className="border border-brand-hairline rounded-md p-4 bg-brand-canvas shadow-lvl2 text-center flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase text-brand-body">White Accuracy</span>
            <span className="text-3xl font-sans font-semibold text-brand-ink">{whiteAccuracy}</span>
          </div>

          <div className="border border-brand-hairline rounded-md p-4 bg-brand-canvas shadow-lvl2 text-center flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase text-brand-body">Black Accuracy</span>
            <span className="text-3xl font-sans font-semibold text-brand-ink">{blackAccuracy}</span>
          </div>
        </div>

        {/* 2. AI Coach Review Summary */}
        <div className="border border-brand-hairline rounded-md p-4 bg-brand-canvas-soft2 flex flex-col gap-3">
          <div className="flex justify-between items-center select-none">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-brand-ink">
              AI Coach Report Card
            </h3>
            {gameReviewText && (
              <button
                onClick={() => speakText(gameReviewText)}
                className="p-1.5 rounded-sm border border-brand-hairline bg-brand-canvas hover:bg-brand-canvas-soft2 text-brand-body hover:text-brand-ink transition-colors cursor-pointer"
                title="Listen to summary"
                aria-label="Listen to report card summary"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"></path>
                </svg>
              </button>
            )}
          </div>

          {gameReviewText ? (
            <p className="text-xs font-sans text-brand-body leading-relaxed whitespace-pre-line animate-fadeIn">
              {gameReviewText}
            </p>
          ) : (
            <div className="py-4 text-center">
              <p className="text-xs text-brand-body mb-3">
                Get a personalized tactical breakdown of your match.
              </p>
              <button
                onClick={handleGenerateReview}
                disabled={isGeneratingReview || toRefine.length > 0} // the accuracy can still move a lot until the deep pass ends
                className="px-4 py-2 rounded-pill text-xs font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer shadow-lvl2"
              >
                {isGeneratingReview ? 'Analyzing Game Narrative...' : toRefine.length > 0 ? 'Checking the scores...' : 'Generate Game Review'}
              </button>
            </div>
          )}
        </div>

        {/* 3. Key Moments Navigation */}
        <div className="flex-grow">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-brand-ink mb-3 select-none">
            Key Moments ({keyMoments.length})
          </h3>
          {keyMoments.length > 0 ? (
            <div className="flex flex-wrap gap-2 max-h-[160px] overflow-y-auto pr-1">
              {keyMoments.map(({ idx, move, qualityInfo }) => {
                const isSelected = idx === currentMoveIndex;
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setCurrentMoveIndex(idx);
                      setPositionFen(move.fen);
                    }}
                    className={`px-2.5 py-1.5 rounded-sm text-xs font-mono transition-all border flex items-center gap-1.5 cursor-pointer shadow-lvl1 hover:shadow-lvl2 ${
                      isSelected
                        ? 'border-brand-accent bg-brand-accent/5 text-brand-ink ring-1 ring-brand-accent'
                        : 'border-brand-hairline bg-brand-canvas text-brand-body hover:text-brand-ink'
                    }`}
                  >
                    <span>{qualityInfo.icon}</span>
                    <span className="font-semibold text-brand-ink">
                      {getMoveLabel(idx)}
                    </span>
                    <span className={`text-[10px] lowercase ${qualityInfo.colorClass}`}>
                      ({qualityInfo.label})
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-mono text-brand-mute italic py-2">
              No major blunders or mistakes detected. An exceptionally clean game!
            </p>
          )}
        </div>
      </div>
    );
  };

  // If moves were tried out since, the result no longer belongs to the game on the board
  const currentDetails = loadedGame && (moves === loadedGame.moves ? loadedGame.details : { ...loadedGame.details, result: undefined });

  // The commentators need every score, and the verdicts must not change halfway through
  const canBroadcast = isGameFullyEvaluated() && evalQueue.length === 0 && toRefine.length + toCompare.length === 0;

  const startBroadcast = (game: BeatGame, details: GameDetails | null, side: Side | null = null) => {
    setIsPlaying(false);
    stopGeminiAudio();
    hush();
    unlockVoices(); // it has to happen during this tap
    setBroadcast({ game, details, side });
  };

  // Helper to copy FEN or PGN to clipboard
  const handleCopyText = (type: 'fen' | 'pgn' | 'link') => {
    const textToCopy = type === 'fen' ? positionFen
      : type === 'pgn' ? getMovesText()
      : shareLink(window.location.origin, { startFen: loadedFenStart, moves }, currentDetails, fanSide,
        canBroadcast ? turningPoint(gradedGame)?.index : undefined);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        setCopiedText(type);
        setTimeout(() => setCopiedText(null), 2000);
      }, () => window.prompt('Copy this:', textToCopy)); // the browser wouldn't let us copy
    }
  };

  // Highlight squares from the last move based on move quality
  const getCustomSquareStyles = () => {
    const selected = selectedSquare ? { [selectedSquare]: { backgroundColor: 'rgba(250, 204, 21, 0.35)' } } : {};
    if (currentMoveIndex === -1 || !moves[currentMoveIndex]) return selected;
    const lastMove = moves[currentMoveIndex];
    
    const styles: Record<string, any> = {
      [lastMove.from]: {
        backgroundColor: 'rgba(0, 112, 243, 0.12)',
      }
    };
    
    const qualityInfo = getMoveQualityInfo(currentMoveIndex);
    if (qualityInfo) {
      const highlightColors: Record<string, string> = {
        book: 'rgba(139, 90, 43, 0.25)',
        brilliant: 'rgba(38, 198, 218, 0.25)',
        best: 'rgba(16, 185, 129, 0.25)',
        excellent: 'rgba(102, 187, 106, 0.25)',
        only_move: 'rgba(148, 163, 184, 0.25)',
        unclear: 'rgba(120, 144, 156, 0.25)',
        interesting: 'rgba(236, 64, 122, 0.25)',
        dubious: 'rgba(171, 71, 188, 0.25)',
        mistake: 'rgba(249, 115, 22, 0.25)',
        blunder: 'rgba(239, 68, 68, 0.25)',
        good: 'rgba(0, 112, 243, 0.15)',
      };
      
      const bgColor = highlightColors[qualityInfo.quality] || 'rgba(0, 112, 243, 0.25)';
      styles[lastMove.to] = { backgroundColor: bgColor };
    } else {
      styles[lastMove.to] = { backgroundColor: 'rgba(0, 112, 243, 0.25)' };
    }
    
    return { ...styles, ...selected };
  };

  // Render the winning chances graph, with a mark on the move that changed the game
  const renderEvalChart = () => {
    if (moves.length === 0) return null;

    const width = chartWidth;
    const height = chartHeight;
    const padding = chartPadding;
    const turningIdx = getTurningPoint().idx;
    const turning = turningIdx === -1 ? null : { ...chartPoints[turningIdx + 1], quality: getMoveQualityInfo(turningIdx)! };
    const turningPercent = turning ? (turning.x / width) * 100 : 0;

    return (
      <div className="mt-4 bg-brand-canvas border border-brand-hairline rounded-md p-4 shadow-lvl2 w-full max-w-[500px]">
        <div className="text-xs font-mono font-bold text-brand-ink mb-3 flex justify-between items-center select-none">
          <span>Winning Chances</span>
          <span className="text-[10px] text-brand-body font-normal">Click point to jump to move</span>
        </div>
        {turning && (
          <button
            onClick={() => jumpToMove(turning.index)}
            // Shifted by as much as it is moved along, so it covers the line below it and never leaves the box
            style={{ left: `${turningPercent}%`, transform: `translateX(-${turningPercent}%)` }}
            className="relative flex items-center gap-1.5 h-7 max-sm:h-11 px-2 rounded-sm border border-brand-hairline-strong bg-brand-canvas hover:bg-brand-canvas-soft2 text-[11px] font-mono text-brand-ink whitespace-nowrap cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
          >
            <span aria-hidden="true" className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold text-white ${turning.quality.badgeColor}`}>
              {turning.quality.icon}
            </span>
            Turning point: {getMoveLabel(turning.index)}
          </button>
        )}
        <div className="relative w-full">
          <svg className="block w-full h-auto overflow-visible" viewBox={`0 0 ${width} ${height}`}>
            {/* Midline (even chances) */}
            <line 
              x1={padding} 
              y1={height / 2} 
              x2={width - padding} 
              y2={height / 2} 
              stroke="var(--color-brand-hairline-strong)" 
              strokeDasharray="2 3"
              strokeWidth="1"
              opacity="0.4"
            />
            
            {/* Advantage labels */}
            <text x={padding + 5} y={padding + 8} className="text-[8px] font-mono fill-brand-body" opacity="0.6">White wins</text>
            <text x={padding + 5} y={height - padding + 5} className="text-[8px] font-mono fill-brand-body" opacity="0.6">Black wins</text>
            
            {/* Main Line path (Animated via Anime.js) */}
            {chartPathD && (
              <path 
                ref={chartPathRef}
                fill="none" 
                stroke="var(--color-brand-accent)" 
                strokeWidth="2.5" 
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            
            {/* Turning point: a line down from its label, and a ring around its dot */}
            {turning && (
              <g data-turning-point stroke="var(--color-brand-ink)" fill="none" pointerEvents="none">
                <line x1={turning.x} y1={0} x2={turning.x} y2={turning.y - 9} strokeWidth="1.5" />
                <circle cx={turning.x} cy={turning.y} r={9} strokeWidth="1.5" />
              </g>
            )}

            {/* Clickable node points */}
            {chartPoints.map((pt, i) => {
              const isActive = currentMoveIndex === pt.index;
              return (
                <g key={i} className="group cursor-pointer" onClick={() => jumpToMove(pt.index)}>
                  {isActive ? (
                    <motion.circle 
                      cx={pt.x} 
                      cy={pt.y} 
                      initial={{ r: 3.5 }}
                      animate={{ r: [3.5, 6.5, 5.5] }}
                      transition={{ type: 'spring', stiffness: 300, damping: 15 }}
                      fill="var(--color-brand-accent)" 
                      stroke="var(--color-brand-accent)" 
                      strokeWidth={2}
                    />
                  ) : (
                    <circle 
                      cx={pt.x} 
                      cy={pt.y} 
                      r={3.5} 
                      fill="var(--color-brand-canvas)" 
                      stroke="var(--color-brand-accent)" 
                      strokeWidth={1.5}
                      className="transition-all hover:scale-150 duration-150"
                    />
                  )}
                  <title>
                    {pt.index === -1 ? 'Start' : `Move ${getMoveNumber(pt.index)} ${isWhiteMove(pt.index) ? 'White' : 'Black'}`} ({pt.chance === null ? 'no score yet' : `White ${Math.round(pt.chance)}%`})
                  </title>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  };

  // Render moves statistics summary dashboard
  const renderStatsSummary = () => {
    if (moves.length === 0) return null;
    const { whiteStats, blackStats } = calculateStats();
    
    const categories = [
      { key: 'brilliant', label: 'Brilliant (!!)', colorClass: 'text-[#26c6da] font-extrabold' },
      { key: 'best', label: 'Best Move (!)', colorClass: 'text-emerald-500 font-bold' },
      { key: 'excellent', label: 'Excellent (★)', colorClass: 'text-[#66bb6a] font-bold' },
      { key: 'good', label: 'Good Move (!)', colorClass: 'text-emerald-600 font-medium' },
      { key: 'book', label: 'Book Move (📖)', colorClass: 'text-[#8b5a2b]' },
      { key: 'only_move', label: 'Only Move (□)', colorClass: 'text-slate-400 font-semibold' },
      { key: 'unclear', label: 'Unclear Position (∞)', colorClass: 'text-[#78909c]' },
      { key: 'interesting', label: 'Interesting (!?)', colorClass: 'text-[#ec407a]' },
      { key: 'dubious', label: 'Inaccuracy (?!)', colorClass: 'text-[#ab47bc]' },
      { key: 'mistake', label: 'Mistake (?)', colorClass: 'text-amber-500' },
      { key: 'blunder', label: 'Blunder (??)', colorClass: 'text-red-500 font-bold' },
    ];
    
    return (
      <div className="mt-4 pt-4 border-t border-brand-hairline">
        <h3 className="text-xs font-mono font-bold text-brand-ink mb-3 uppercase tracking-wider select-none">
          Game Statistics
        </h3>
        <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono items-center">
          <div className="text-left font-semibold text-brand-ink pl-1">White</div>
          <div className="text-brand-body text-[10px] uppercase">Category</div>
          <div className="text-right font-semibold text-brand-ink pr-1">Black</div>
          
          {categories.map(({ key, label, colorClass }) => (
            <React.Fragment key={key}>
              <div className={`text-left pl-1 ${colorClass}`}>
                {whiteStats[key as keyof typeof whiteStats]}
              </div>
              <div className="text-brand-body text-[10px]">{label}</div>
              <div className={`text-right pr-1 ${colorClass}`}>
                {blackStats[key as keyof typeof blackStats]}
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  };

  // Format move list in rows of 2 (White, Black) with badges
  const renderMoveList = () => {
    const rows = [];
    // If Black moves first, the first row has no White move
    for (let i = isWhiteMove(0) ? 0 : -1; i < moves.length; i += 2) {
      const moveNum = getMoveNumber(Math.max(i, 0));
      const whiteMove = i >= 0 ? moves[i] : null;
      const blackMove = moves[i + 1];

      const whiteQuality = getMoveQualityInfo(i);
      const blackQuality = getMoveQualityInfo(i + 1);

      rows.push(
        <div key={moveNum} className="grid grid-cols-12 gap-2 py-1.5 px-3 border-b border-brand-hairline hover:bg-brand-canvas-soft2/50 text-sm font-mono items-center">
          <span className="col-span-2 text-brand-body text-xs">{moveNum}.</span>
          
          {whiteMove ? (
            <button
              onClick={() => jumpToMove(i)}
              className={`col-span-5 text-left py-0.5 px-2 rounded-sm transition-colors flex items-center justify-between gap-1.5 focus-visible:ring-1 focus-visible:ring-brand-accent ${
                currentMoveIndex === i 
                  ? 'bg-brand-accent/10 text-brand-accent font-semibold border border-brand-accent/30' 
                  : 'text-brand-ink hover:bg-brand-canvas-soft2'
              }`}
              aria-label={`Jump to move ${moveNum} white ${whiteMove.san}`}
            >
              <span>{whiteMove.san}</span>
              {whiteQuality && (
                <span 
                  className={`w-2 h-2 rounded-full shrink-0 ${whiteQuality.badgeColor}`} 
                  title={whiteQuality.label}
                />
              )}
            </button>
          ) : (
            <span className="col-span-5 px-2 text-brand-mute">...</span>
          )}

          {blackMove ? (
            <button
              onClick={() => jumpToMove(i + 1)}
              className={`col-span-5 text-left py-0.5 px-2 rounded-sm transition-colors flex items-center justify-between gap-1.5 focus-visible:ring-1 focus-visible:ring-brand-accent ${
                currentMoveIndex === i + 1 
                  ? 'bg-brand-accent/10 text-brand-accent font-semibold border border-brand-accent/30' 
                  : 'text-brand-ink hover:bg-brand-canvas-soft2'
              }`}
              aria-label={`Jump to move ${moveNum} black ${blackMove.san}`}
            >
              <span>{blackMove.san}</span>
              {blackQuality && (
                <span 
                  className={`w-2 h-2 rounded-full shrink-0 ${blackQuality.badgeColor}`} 
                  title={blackQuality.label}
                />
              )}
            </button>
          ) : (
            <span className="col-span-5"></span>
          )}
        </div>
      );
    }

    if (moves.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-6 text-center select-none">
          <p className="text-brand-body font-sans text-sm mb-1.5">No moves to display.</p>
          <p className="text-[11px] text-brand-mute font-mono">Paste PGN to analyze a full game, or move pieces manually.</p>
        </div>
      );
    }

    return <div className="divide-y divide-brand-hairline overflow-y-auto max-h-[340px] pr-1">{rows}</div>;
  };

  // Calculate height and stats for the vertical evaluation bar
  const getEvaluationBarStats = () => {
    const activeFen = currentMoveIndex === -1 ? loadedFenStart : (moves[currentMoveIndex]?.fen || loadedFenStart);
    const scoreVal = evalCache[activeFen] ?? (activeFen === SAMPLE_FEN ? START_SCORE : undefined);
    
    if (scoreVal === undefined) {
      return {
        percent: 50,
        displayEval: '...'
      };
    }

    // Centipawn to pawns. Cap at +/- 8 pawns
    let pawnScore = scoreVal / 100;
    
    // Check if score represents mate
    const isMateVal = Math.abs(scoreVal) >= 8000;
    let displayEval = '';
    
    if (isMateVal) {
      const movesToMate = Math.round((10000 - Math.abs(scoreVal)) / 100);
      displayEval = `M${movesToMate}`;
      pawnScore = scoreVal > 0 ? 8 : -8;
    } else {
      displayEval = pawnScore > 0 ? `+${pawnScore.toFixed(1)}` : pawnScore.toFixed(1);
    }

    // Map -8 to +8 pawns onto 5% to 95% evaluation bar height
    let percent = 50 + (pawnScore / 8) * 45;
    percent = Math.max(5, Math.min(95, percent));

    return {
      percent,
      displayEval
    };
  };

  // Define CustomSquareRenderer to render evaluation badges/icons directly on the board
  const CustomSquareRenderer = React.useCallback(({ piece, square, children }: any) => {
    const currentMove = (currentMoveIndex !== -1 && moves[currentMoveIndex]) ? moves[currentMoveIndex] : null;
    const isDestination = currentMove && currentMove.to === square;
    
    let badge = null;
    if (isDestination) {
      const qualityInfo = getMoveQualityInfo(currentMoveIndex);
      if (qualityInfo && qualityInfo.icon && qualityInfo.badgeColor) {
        badge = (
          <div 
            className={`absolute top-0.5 right-0.5 z-10 w-4 h-4 md:w-5 md:h-5 rounded-full flex items-center justify-center text-[8px] md:text-[10px] font-bold text-white shadow-md select-none pointer-events-none ${qualityInfo.badgeColor}`}
            title={qualityInfo.label}
          >
            {qualityInfo.icon}
          </div>
        );
      }
    }

    const highlightStyle = getCustomSquareStyles()[square] || {};

    return (
      <div style={{ position: 'relative', width: '100%', height: '100%', ...highlightStyle }}>
        {children}
        {badge}
        {targets[square] && (
          <div
            data-target={square}
            className={`absolute z-10 rounded-full pointer-events-none ${
              targets[square].isCapture ? 'inset-[4%] border-[5px] border-black/40' : 'inset-[34%] bg-black/40'
            }`}
          />
        )}
      </div>
    );
  }, [currentMoveIndex, moves, evalCache, bestMovesCache, gapCache, opening, selectedSquare, targets]);

  // Calculate evaluation progress for loaded PGN games
  const getEvaluationProgress = () => {
    if (moves.length === 0) return { percent: 100, evaluated: 0, total: 0 };
    const allFens = [loadedFenStart, ...moves.map(m => m.fen)];
    const evaluatedCount = allFens.filter(f => evalCache[f] !== undefined).length;
    const total = allFens.length;
    const percent = Math.min(100, Math.round((evaluatedCount / total) * 100));
    return { percent, evaluated: evaluatedCount, total };
  };
  const { percent: pgnEvalPercent, evaluated: pgnEvalEvaluated, total: pgnEvalTotal } = getEvaluationProgress();

  const { percent: evalPercent, displayEval } = getEvaluationBarStats();
  const refineCount = toRefine.length + toCompare.length;

  // Helper to render the Narrator Box in a responsive layout
  const renderNarratorBox = (displayClass: string) => {
    return (
      <div className={`bg-brand-canvas border border-brand-hairline rounded-md p-5 sm:p-6 shadow-lvl3 relative overflow-hidden flex flex-col gap-4 w-full ${displayClass}`}>
        {/* Header */}
        <div className="flex justify-between items-center border-b border-brand-hairline pb-3 select-none">
          <div className="flex items-center gap-2">
            <div className="relative flex h-2 w-2">
              <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${isPlayingAudio ? 'animate-ping bg-emerald-400' : 'bg-brand-accent'}`}></span>
              <span className={`relative inline-flex rounded-full h-2 w-2 ${isPlayingAudio ? 'bg-emerald-500' : 'bg-brand-accent'}`}></span>
            </div>
            <h2 className="text-xs font-mono tracking-wider uppercase text-brand-ink font-bold">
              Narrator Panel
            </h2>
          </div>
          
          {/* Audio narration toggle */}
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-mono text-brand-body cursor-pointer flex items-center gap-1 select-none">
              <input 
                type="checkbox" 
                checked={autoSpeak} 
                onChange={(e) => setAutoSpeak(e.target.checked)} 
                className="rounded-xs border-brand-hairline accent-brand-primary w-3.5 h-3.5"
              />
              Auto-Speak
            </label>

            <button
              onClick={() => {
                if (isPlayingAudio) {
                  stopSpeaking();
                } else {
                  speakText(narratorText);
                }
              }}
              className={`p-1.5 rounded-sm border transition-colors focus-visible:ring-1 focus-visible:ring-brand-accent ${
                isPlayingAudio 
                  ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10' 
                  : 'border-brand-hairline text-brand-ink hover:bg-brand-canvas-soft2'
              }`}
              title="Speak Narration"
              aria-label="Toggle narration speech"
            >
              {isPlayingAudio ? (
                <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path>
                </svg>
              ) : (
                <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Narration critique display */}
        <div className="min-h-[120px] sm:min-h-[96px] flex items-start gap-3">
          {/* Avatar icon */}
          <div className="w-10 h-10 rounded-sm bg-brand-primary border border-brand-hairline flex items-center justify-center shrink-0 text-brand-on-primary shadow-inner select-none font-bold uppercase">
            {narratorPersonality.charAt(0)}
          </div>

          {/* Typewritten comment text */}
          <div className="flex-grow">
            <AnimatePresence mode="wait">
              <motion.div
                key={narratorText}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <p className="text-sm text-brand-ink leading-relaxed font-sans min-h-[80px] sm:min-h-[56px]">
                  {displayedNarration}
                  <span className="inline-block w-1.5 h-3 bg-brand-accent ml-0.5 animate-pulse" />
                </p>
              </motion.div>
            </AnimatePresence>
            
            {/* Dynamic move rating sub-label */}
            {currentMoveIndex !== -1 && getMoveQualityInfo(currentMoveIndex) && (
              <div className="mt-2 text-xs font-mono flex items-center gap-1.5 select-none">
                <span className={getMoveQualityInfo(currentMoveIndex)!.colorClass}>
                  {getMoveQualityInfo(currentMoveIndex)!.label}
                </span>
                <span className="text-brand-body">
                  (Eval change: {getMoveQualityInfo(currentMoveIndex)!.change > 0 ? '+' : ''}
                  {getMoveQualityInfo(currentMoveIndex)!.change.toFixed(2)})
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Soundwave animation when playing audio */}
        {isPlayingAudio && (
          <div className="flex justify-center items-end gap-[3px] h-6 bg-emerald-500/10 border border-emerald-500/20 rounded-sm p-1">
            <span className="w-[3px] h-3 bg-emerald-500 rounded-pill animate-bounce" style={{ animationDelay: '0.1s' }} />
            <span className="w-[3px] h-5 bg-emerald-400 rounded-pill animate-bounce" style={{ animationDelay: '0.2s' }} />
            <span className="w-[3px] h-2 bg-emerald-500 rounded-pill animate-bounce" style={{ animationDelay: '0.3s' }} />
            <span className="w-[3px] h-4 bg-emerald-400 rounded-pill animate-bounce" style={{ animationDelay: '0.4s' }} />
            <span className="w-[3px] h-1 bg-emerald-500 rounded-pill animate-bounce" style={{ animationDelay: '0.5s' }} />
          </div>
        )}
      </div>
    );
  };

  // Name, rating, score and clock for one side. The score only shows while the moves are still the ones that were played.
  const renderPlayer = (color: 'white' | 'black') => {
    if (!loadedGame) return null;
    const { details, moves: playedMoves } = loadedGame;
    const [whiteScore, blackScore] = details.result?.replaceAll('1/2', '½').split('-') ?? [];

    let last = currentMoveIndex;
    while (last >= 0 && isWhiteMove(last) !== (color === 'white')) last--;
    return (
      <PlayerBar
        color={color}
        player={details[color]}
        score={moves === playedMoves ? (color === 'white' ? whiteScore : blackScore) : undefined}
        clock={last >= 0 ? moves[last].clock : details.startClock}
      />
    );
  };

  // Until there is a game, the page is only a broadcast to watch, a sentence and a button
  const isStartScreen = !hasStarted && moves.length === 0;

  // So Play answers at once. If it fails, Play asks for it again.
  useEffect(() => {
    if (isStartScreen) loadBroadcast().catch(() => {});
  }, [isStartScreen]);

  // Once their games are on screen, the next visit counts new ones from here
  const markGamesSeen = () => {
    if (player && playerGames.length > 0) savePlayer(player.site, player.name, playerGames);
  };

  const startPlaying = () => {
    setHasStarted(true);
    setGameMode('play');
    handleStartPlayGame();
  };

  return (
    <div className="w-full flex flex-col gap-6 max-sm:gap-2">
      {broadcast && (
        <Suspense fallback={null}>
          <Broadcast
            {...broadcast}
            orientation={broadcast.side ?? boardOrientation}
            look={look}
            onClose={() => setBroadcast(null)}
          />
        </Suspense>
      )}
      {radio && (
        <Suspense fallback={null}>
          <Radio {...radio} onClose={() => setRadio(null)} />
        </Suspense>
      )}

      {!isStartScreen && <h1 className="sr-only">{HEADLINE}</h1>}

      {/* Mode Selection Tabs */}
      {!isStartScreen && <div className="flex gap-2 sm:border-b border-brand-hairline sm:pb-4 select-none">
        <button
          onClick={() => {
            setGameMode('analysis');
            setGameStatus('active');
            setIsAiThinking(false);
          }}
          className={`px-5 py-2 rounded-pill text-sm font-semibold transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
            gameMode === 'analysis'
              ? 'bg-brand-primary text-brand-on-primary shadow-sm'
              : 'text-brand-body hover:bg-brand-canvas-soft2 border border-transparent'
          }`}
        >
          Analysis Board
        </button>
        <button
          onClick={startPlaying}
          className={`px-5 py-2 rounded-pill text-sm font-semibold transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
            gameMode === 'play'
              ? 'bg-brand-primary text-brand-on-primary shadow-sm'
              : 'text-brand-body hover:bg-brand-canvas-soft2 border border-transparent'
          }`}
        >
          Play Against AI
        </button>
      </div>}

      {/* Game Analysis Progress Bar. Hidden on phones, where it would push the board down: the line under the board counts too. */}
      {pgnEvalPercent < 100 && (
        <div className="max-sm:hidden w-full bg-brand-canvas border border-brand-hairline rounded-md p-4 mb-6 shadow-lvl2 select-none animate-pulse">
          <div className="flex justify-between items-center text-xs font-mono mb-2">
            <span className="text-brand-ink font-bold flex items-center gap-1.5">
              <svg className="animate-spin h-3.5 w-3.5 text-brand-accent" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Analyzing Game...
            </span>
            <span className="text-brand-body">{pgnEvalPercent}% ({pgnEvalEvaluated}/{pgnEvalTotal} positions)</span>
          </div>
          <div className="w-full bg-brand-canvas-soft2 rounded-full h-2 overflow-hidden border border-brand-hairline">
            <div 
              className="bg-brand-accent h-full transition-all duration-300 ease-out" 
              style={{ width: `${pgnEvalPercent}%` }}
            />
          </div>
        </div>
      )}

      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-8 w-full min-w-0 ${
        isStartScreen ? 'max-sm:gap-6 content-start lg:content-center items-center min-h-[calc(100dvh-8rem)]' : 'items-start'
      }`}>
        
        {/* LEFT COLUMN: Chessboard, Navigation, Evaluation Bar and Evaluation Line Chart */}
        <div id="board" className="lg:col-span-7 flex flex-col items-center w-full min-w-0 scroll-mt-20">
          
          {isStartScreen ? (
            <Showcase look={look} orientation={boardOrientation} onPlay={() => startBroadcast(openShowcase(), SHOWCASE_DETAILS)} />
          ) : <>
          {renderPlayer(boardOrientation === 'white' ? 'black' : 'white')}

          {/* Chessboard & Eval Bar Container: edge to edge on phones, with the bar lying flat above the board */}
          <div className="flex max-sm:flex-col sm:gap-4 items-stretch w-full max-w-[500px] h-auto max-sm:-mx-4 max-sm:w-[calc(100%+2rem)]">
            
            {/* Evaluation Bar: fixed colours, because white always means White in both themes */}
            <div className="max-sm:h-3 sm:w-5 md:w-6 shrink-0 relative sm:rounded-md bg-[#262626] sm:border border-brand-hairline overflow-hidden select-none shadow-lvl1">
              {/* White advantage fill: grows up from the bottom, or from the left on phones */}
              <motion.div 
                className="absolute bottom-0 left-0 bg-[#f4f4f4] max-sm:h-full max-sm:w-(--white-share) sm:w-full sm:h-(--white-share)"
                initial={false}
                animate={{ '--white-share': `${evalPercent}%` } as any}
                transition={{ type: 'spring', stiffness: 85, damping: 16 }}
              />
              {/* Numeric Evaluation text overlay */}
              <div className="absolute max-sm:left-2 max-sm:inset-y-0 max-sm:leading-3 sm:inset-x-0 sm:top-3 text-center text-[9px] font-mono font-bold z-10 mix-blend-difference text-[#f4f4f4] select-none">
                {displayEval}
              </div>
              
              {/* Soft division line at the halfway mark */}
              <div className="absolute max-sm:inset-y-0 max-sm:left-1/2 max-sm:w-px sm:inset-x-0 sm:top-1/2 sm:h-px bg-brand-hairline-strong/40 z-5" />
            </div>
   
            {/* Chessboard container */}
            <div 
              className="flex-grow sm:rounded-md overflow-hidden sm:border border-brand-hairline bg-brand-canvas shadow-lvl2 sm:p-2 flex items-center justify-center relative"
            >
              <div className="w-full aspect-square sm:max-h-[460px] relative">
                <Chessboard 
                  key={loadedFenStart + boardOrientation}
                  options={{
                    position: positionFen,
                    onPieceDrop: ({ sourceSquare, targetSquare }) => targetSquare ? movePiece(sourceSquare, targetSquare) : false,
                    onSquareClick: ({ square }) => handleSquareClick(square),
                    dragActivationDistance: 8, // a finger wobbles a little, and that should still count as a tap
                    boardOrientation: boardOrientation,
                    squareRenderer: CustomSquareRenderer,
                    squareStyles: getCustomSquareStyles(),
                    arrows: better ? [{ startSquare: better.from, endSquare: better.to, color: look.arrow }] : [],
                    ...look.boardOptions,
                    allowDragging: canMove
                  }}
                />
                {promotion && (
                  <PromotionPicker
                    square={promotion.to}
                    orientation={boardOrientation}
                    pieces={look.pieceSet}
                    onPick={(piece) => movePiece(promotion.from, promotion.to, piece)}
                    onCancel={() => setPromoting(null)}
                  />
                )}
              </div>

              {/* Game Over Banner Overlay */}
              {gameMode === 'play' && gameStatus !== 'active' && (
                <div className="absolute inset-0 bg-brand-canvas/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center select-none animate-fadeIn z-20">
                  <div className="bg-brand-canvas border border-brand-hairline rounded-md p-6 shadow-lvl5 max-w-xs flex flex-col gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-mono uppercase tracking-wider text-brand-mute">Game Over</span>
                      <h3 className="text-xl font-sans font-bold tracking-tight text-brand-ink">
                        {gameStatus === 'checkmate' && (
                          isWhiteMove(moves.length - 1)
                            ? (actualPlayerColor === 'white' ? 'Victory! You Won' : 'Defeat! AI Won')
                            : (actualPlayerColor === 'black' ? 'Victory! You Won' : 'Defeat! AI Won')
                        )}
                        {gameStatus === 'draw' && 'Draw Game'}
                        {gameStatus === 'resigned' && 'You Resigned'}
                      </h3>
                      <p className="text-xs text-brand-body font-sans mt-1">
                        {gameStatus === 'checkmate' && 'Checkmate has been delivered on the board.'}
                        {gameStatus === 'draw' && 'The game ended in a draw (stalemate, repetition, or material).'}
                        {gameStatus === 'resigned' && 'You surrendered the match.'}
                      </p>
                    </div>
                    
                    <button
                      onClick={handleStartPlayGame}
                      className="w-full py-2 rounded-pill text-xs font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-hidden cursor-pointer"
                    >
                      Play Again
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {renderPlayer(boardOrientation)}
 
        {/* Move Step Controls: on phones they come last in this column, so they stick to the bottom of the screen until you scroll past it */}
        <div className="flex items-center gap-1 sm:gap-2 sm:mt-4 w-full max-w-[500px] bg-brand-canvas border border-brand-hairline sm:rounded-md sm:p-2 justify-center shadow-lvl2 max-sm:order-last max-sm:sticky max-sm:bottom-0 max-sm:z-30 max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:border-x-0">
          <button
            onClick={() => jumpToMove(-1)}
            disabled={currentMoveIndex === -1}
            className="max-sm:flex-1 max-sm:h-11 flex items-center justify-center p-2 rounded-sm text-brand-ink hover:bg-brand-canvas-soft2 border border-transparent hover:border-brand-hairline disabled:opacity-30 disabled:hover:bg-transparent transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
            aria-label="Go to starting position"
          >
            <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 19l-7-7 7-7m8 14l-7-7 7-7"></path>
            </svg>
          </button>
          
          <button
            onClick={() => jumpToMove(currentMoveIndex - 1)}
            disabled={currentMoveIndex === -1}
            className="max-sm:flex-1 max-sm:h-11 flex items-center justify-center p-2 rounded-sm text-brand-ink hover:bg-brand-canvas-soft2 border border-transparent hover:border-brand-hairline disabled:opacity-30 disabled:hover:bg-transparent transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
            title="Previous move (Left arrow)"
            aria-label="Go to previous move"
          >
            <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path>
            </svg>
          </button>
 
          {/* Autoplay Play/Pause Button */}
          {moves.length > 0 && (
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="max-sm:flex-1 max-sm:h-9 justify-center px-2.5 sm:px-4 py-1.5 rounded-pill text-xs font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-hidden flex items-center gap-1.5"
              title={isPlaying ? "Pause (Space)" : "Autoplay (Space)"}
              aria-label={isPlaying ? "Pause autoplay" : "Play autoplay"}
            >
              {isPlaying ? (
                <>
                  <svg aria-hidden="true" className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <rect x="4" y="4" width="6" height="16" rx="1"></rect>
                    <rect x="14" y="4" width="6" height="16" rx="1"></rect>
                  </svg>
                  <span className="hidden sm:inline">Pause</span>
                </>
              ) : (
                <>
                  <svg aria-hidden="true" className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M8 5v14l11-7z"></path>
                  </svg>
                  <span className="hidden sm:inline">Autoplay</span>
                </>
              )}
            </button>
          )}

          {/* Flip Board Button */}
          <button
            onClick={flipBoard}
            className="max-sm:flex-1 max-sm:h-11 flex items-center justify-center p-2 rounded-sm text-brand-ink hover:bg-brand-canvas-soft2 border border-transparent hover:border-brand-hairline transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
            title="Flip Board (F)"
            aria-label="Flip board orientation"
          >
            <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 6H16"></path>
            </svg>
          </button>
 
          <button
            onClick={() => jumpToMove(currentMoveIndex + 1)}
            disabled={moves.length === 0 || currentMoveIndex === moves.length - 1}
            className="max-sm:flex-1 max-sm:h-11 flex items-center justify-center p-2 rounded-sm text-brand-ink hover:bg-brand-canvas-soft2 border border-transparent hover:border-brand-hairline disabled:opacity-30 disabled:hover:bg-transparent transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
            title="Next move (Right arrow)"
            aria-label="Go to next move"
          >
            <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
            </svg>
          </button>
 
          <button
            onClick={() => jumpToMove(moves.length - 1)}
            disabled={moves.length === 0 || currentMoveIndex === moves.length - 1}
            className="max-sm:flex-1 max-sm:h-11 flex items-center justify-center p-2 rounded-sm text-brand-ink hover:bg-brand-canvas-soft2 border border-transparent hover:border-brand-hairline disabled:opacity-30 disabled:hover:bg-transparent transition-all focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
            aria-label="Go to end of game"
          >
            <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path>
            </svg>
          </button>
        </div>
        
        {/* Engine Status Bar */}
        <div className="flex justify-between w-full max-w-[500px] mt-2 px-1 text-[11px] font-mono text-brand-body select-none">
          {gameMode === 'play' ? (
            <>
              <span>Mode: <span className="text-brand-ink">Play vs AI</span></span>
              {isAiThinking ? (
                <span className="animate-pulse text-brand-accent font-semibold flex items-center gap-1">
                  <svg className="animate-spin h-3 w-3 text-brand-accent" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  AI is thinking...
                </span>
              ) : (
                <span className="text-emerald-500 font-semibold">{isPlayersTurn ? 'Your Turn' : "AI's Turn"}</span>
              )}
            </>
          ) : (
            <>
              <span>Status: <span className="text-brand-ink capitalize">{engineStatus}</span></span>
              {evalQueue.length === 0 && refineCount > 0 && <span className="text-brand-body">Double-checking: {refineCount} left</span>}
              {evalQueue.length > 0 && <span className="animate-pulse text-brand-accent font-semibold">Analyzing queue: {evalQueue.length} positions left</span>}
            </>
          )}
        </div>

        {gameMode === 'analysis' && moves.length > 0 && (<>
          <div role="group" aria-label="Whose side the commentators are on" className="mt-4 w-full max-w-[500px] flex items-center gap-2">
            <span className="shrink-0 text-sm text-brand-body">Cheer for</span>
            {(['white', null, 'black'] as const).map((option) => (
              <button
                key={option ?? 'neither'}
                type="button"
                aria-pressed={fanSide === option}
                onClick={() => setFanSide(option)}
                className={`flex-1 min-w-0 min-h-11 px-2 truncate rounded-sm text-sm border transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
                  fanSide === option
                    ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-semibold'
                    : 'border-brand-hairline text-brand-body hover:bg-brand-canvas-soft2'
                }`}
              >
                {option ? sideName(option, currentDetails) : 'Neither'}
              </button>
            ))}
          </div>
          <button
            onClick={() => startBroadcast({ ...gradedGame, startClock: loadedGame?.details.startClock }, currentDetails, fanSide)}
            disabled={!canBroadcast}
            className="mt-3 w-full max-w-[500px] min-h-11 px-5 py-2.5 rounded-pill text-sm font-semibold bg-brand-accent text-white hover:opacity-90 disabled:opacity-50 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 focus-visible:outline-hidden cursor-pointer disabled:cursor-default"
          >
            {canBroadcast ? 'Watch the broadcast' : 'Getting the broadcast ready…'}
          </button>
          {canBroadcast && (
            <button
              onClick={() => {
                setIsPlaying(false);
                stopGeminiAudio();
                hush();
                setRadio({ game: { ...gradedGame, startClock: loadedGame?.details.startClock }, details: currentDetails, side: fanSide });
              }}
              className="mt-2 w-full max-w-[500px] min-h-11 px-5 py-2.5 rounded-pill text-sm font-semibold border border-brand-hairline-strong text-brand-ink hover:bg-brand-canvas-soft2 transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer"
            >
              Listen on the radio
            </button>
          )}
        </>)}

        {/* AI Narrator Box for Mobile Viewports */}
        {renderNarratorBox('flex lg:hidden mt-4')}
 
        {/* Winning chances graph */}
        {renderEvalChart()}
        </>}
      </div>

      {isStartScreen ? (
        <div className="lg:col-span-5 flex flex-col items-center lg:items-start gap-4 sm:gap-6 text-center lg:text-left">
          <h1 className="text-2xl sm:text-3xl xl:text-4xl font-semibold tracking-tight text-brand-ink text-balance">{HEADLINE}</h1>
          {linkError && <p role="alert" className="text-base text-brand-danger max-w-sm">{linkError}</p>}
          {player && (
            <WelcomeBack
              player={player}
              onGames={setPlayerGames}
              onOpen={(game) => {
                markGamesSeen();
                setHasStarted(true);
                handleLoadPgn(game.pgn, game.userColor);
              }}
              onForget={() => {
                forgetPlayer();
                setPlayer(null);
                setPlayerGames([]);
              }}
            />
          )}
          <button
            onClick={() => {
              markGamesSeen();
              flushSync(() => setHasStarted(true)); // the box has to exist before it can take the cursor
              document.getElementById('chess-input')?.focus();
            }}
            className={`px-8 py-3 rounded-pill text-base font-semibold transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
              player ? 'border border-brand-hairline-strong text-brand-ink' : 'bg-brand-primary text-brand-on-primary'
            }`}
          >
            {player ? 'Analyze another game' : 'Analyze a game'}
          </button>
          <button
            onClick={startPlaying}
            className="py-2 text-sm text-brand-body hover:text-brand-ink underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden rounded-xs cursor-pointer"
          >
            or play against the computer
          </button>
        </div>
      ) : (
 
      /* RIGHT COLUMN: AI Narrator, Inputs & Move history */
      <div className="lg:col-span-5 flex flex-col gap-6 w-full min-w-0">
        
        {/* AI NARRATOR BOX (Desktop) */}
        {renderNarratorBox('hidden lg:flex')}
 
        {/* INPUT POSITION / PGN CARD */}
        <div className="bg-brand-canvas border border-brand-hairline rounded-md p-6 shadow-lvl2 relative">
          
          {/* Settings Drawer Button */}
          <button
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
            className="absolute top-4 right-4 p-1.5 rounded-sm border border-brand-hairline hover:bg-brand-canvas-soft2 transition-colors text-brand-body hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-brand-accent"
            title="Settings"
            aria-label="Settings: board, pieces, narrator"
            aria-expanded={isSettingsOpen}
          >
            <svg aria-hidden="true" className={`w-4 h-4 transition-transform duration-300 ${isSettingsOpen ? 'rotate-90 text-brand-accent' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
            </svg>
          </button>
 
          {/* Settings Drawer Content */}
          {isSettingsOpen && (
            <div className="border border-brand-hairline bg-brand-canvas-soft2 rounded-md p-4 mb-4 flex flex-col gap-4 animate-fadeIn">
              <h3 className="text-xs font-mono font-bold text-brand-ink border-b border-brand-hairline pb-1.5 select-none">
                Settings
              </h3>

              <LookPicker look={look} />
              
              {/* Personality selection */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-brand-body select-none">Narrator Personality</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['sarcastic', 'supportive', 'grandmaster', 'pirate'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setNarratorPersonality(p)}
                      className={`relative px-3 py-1.5 rounded-sm text-xs font-mono capitalize border transition-colors duration-200 select-none ${
                        narratorPersonality === p
                          ? 'border-brand-accent text-brand-accent font-semibold shadow-xs'
                          : 'border-brand-hairline hover:bg-brand-canvas hover:border-brand-hairline-strong text-brand-body'
                      }`}
                    >
                      {narratorPersonality === p && (
                        <motion.div
                          layoutId="active-personality-pill"
                          className="absolute inset-0 bg-brand-accent/5 rounded-sm pointer-events-none"
                          transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                        />
                      )}
                      <span className="relative z-10">{p}</span>
                    </button>
                  ))}
                </div>
              </div>
 
              {/* Gemini Key Config */}
              <div className="flex flex-col gap-2 pt-2 border-t border-brand-hairline">
                <div className="flex justify-between items-center select-none">
                  <span className="text-[11px] font-mono text-brand-body">Use Gemini API</span>
                  <input 
                    type="checkbox"
                    checked={useGemini}
                    onChange={(e) => setUseGemini(e.target.checked)}
                    disabled={!geminiApiKey.trim()}
                    className="rounded-xs border-brand-hairline accent-brand-accent w-3.5 h-3.5 disabled:opacity-40"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="gemini-key" className="text-[9px] font-mono text-brand-body select-none">
                    Insert Gemini API Key (saves locally in browser)
                  </label>
                  <input
                    id="gemini-key"
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => handleSaveApiKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full bg-brand-canvas border border-brand-hairline rounded-sm px-2.5 py-1 text-xs font-mono text-brand-ink focus-visible:ring-1 focus-visible:ring-brand-accent focus-visible:outline-hidden"
                  />
                  {ttsStatus === 'error' && (
                    <span className="text-[9px] text-rose-400 font-mono mt-1 leading-normal select-none">
                      ⚠️ Gemini TTS failed: {ttsErrorMessage} (Fell back to browser voice).
                    </span>
                  )}
                  {ttsStatus === 'success' && (
                    <span className="text-[9px] text-emerald-400 font-mono mt-1 select-none">
                      ✨ Gemini TTS Active
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
 
          {/* Tabs for PGN/FEN or Play vs AI Panel */}
          {gameMode === 'play' ? (
            <div className="flex flex-col gap-5">
              <h3 className="text-xs font-mono font-bold text-brand-ink uppercase tracking-wider select-none">
                Play vs AI Setup
              </h3>
              
              {/* Play As selection */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-brand-body select-none">Play As</span>
                <div className="flex gap-2">
                  {(['white', 'black', 'random'] as const).map((color) => (
                    <button
                      key={color}
                      onClick={() => setPlayerColor(color)}
                      className={`flex-grow px-3 py-1.5 rounded-sm text-xs font-mono capitalize border transition-all cursor-pointer ${
                        playerColor === color
                          ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-semibold shadow-xs'
                          : 'border-brand-hairline hover:bg-brand-canvas hover:border-brand-hairline-strong text-brand-body'
                      }`}
                    >
                      {color === 'white' ? '⚪ White' : color === 'black' ? '⚫ Black' : '🔀 Random'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Difficulty selection */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-brand-body select-none">AI Difficulty</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['easy', 'medium', 'hard', 'master'] as const).map((diff) => (
                    <button
                      key={diff}
                      onClick={() => setAiDifficulty(diff)}
                      className={`px-3 py-1.5 rounded-sm text-xs font-mono capitalize border transition-all cursor-pointer ${
                        aiDifficulty === diff
                          ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-semibold shadow-xs'
                          : 'border-brand-hairline hover:bg-brand-canvas hover:border-brand-hairline-strong text-brand-body'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              {/* Controls */}
              <div className="flex gap-2 pt-2 border-t border-brand-hairline mt-2">
                <button
                  onClick={handleStartPlayGame}
                  className="flex-grow px-4 py-2 rounded-pill text-sm font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-hidden cursor-pointer"
                >
                  {gameStatus === 'active' && moves.length > 0 ? 'Restart Game' : 'Start Match'}
                </button>
                {gameStatus === 'active' && moves.length > 0 && (
                  <button
                    onClick={handleResign}
                    className="px-4 py-2 rounded-pill text-sm font-semibold bg-brand-canvas text-brand-danger border border-brand-danger/20 hover:bg-brand-danger/5 transition-all focus-visible:ring-2 focus-visible:ring-brand-danger/50 focus-visible:outline-hidden cursor-pointer"
                  >
                    Resign
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <h2 className="text-base font-semibold text-brand-ink mb-3 pr-10">Open a game</h2>
              <GameImport inputId="chess-input" samplePgn={SAMPLE_PGN} initialGames={playerGames} onPgn={handleLoadPgn} onFen={handleLoadFen} onShared={(game) => openGame(game, game.side ?? undefined)} />
            </>
          )}
        </div>
 
        {/* Moves History Card Container */}
        <div className="bg-brand-canvas border border-brand-hairline rounded-md p-6 shadow-lvl2 flex flex-col flex-grow min-h-[300px]">
          <div className="flex justify-between items-center border-b border-brand-hairline pb-3 mb-3 select-none">
            <div className="flex gap-2">
              <button
                onClick={() => setShowGameReview(false)}
                className={`text-xs font-mono font-bold uppercase tracking-wider px-3 py-1.5 rounded-sm transition-all cursor-pointer ${
                  !showGameReview 
                    ? 'bg-brand-canvas-soft2 text-brand-ink border border-brand-hairline shadow-sm' 
                    : 'text-brand-body hover:text-brand-ink hover:bg-brand-canvas-soft2/50 border border-transparent'
                }`}
              >
                Moves List
              </button>
              <button
                onClick={() => {
                  if (moves.length > 0 && isGameFullyEvaluated()) {
                    setShowGameReview(true);
                  }
                }}
                disabled={moves.length === 0}
                className={`text-xs font-mono font-bold uppercase tracking-wider px-3 py-1.5 rounded-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  showGameReview 
                    ? 'bg-brand-canvas-soft2 text-brand-ink border border-brand-hairline shadow-sm' 
                    : 'text-brand-body hover:text-brand-ink hover:bg-brand-canvas-soft2/50 border border-transparent'
                }`}
                title={moves.length === 0 ? 'Play some moves first' : (!isGameFullyEvaluated() ? 'Engine is still evaluating...' : 'View post-game report card')}
              >
                Game Review
              </button>
            </div>
            
            {/* Show evaluation progress if queue is running */}
            {moves.length > 0 && !isGameFullyEvaluated() && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-brand-accent animate-pulse">
                  Analyzing ({getEvaluatedCount()}/{moves.length + 1})
                </span>
                <div className="w-16 sm:w-24 bg-brand-canvas-soft2 h-1 rounded-full overflow-hidden border border-brand-hairline">
                  <div 
                    className="bg-brand-accent h-full transition-all duration-300"
                    style={{ width: `${(getEvaluatedCount() / (moves.length + 1)) * 100}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>

          {showGameReview ? (
            renderGameReview()
          ) : (
            <>
              {opening && (
                <p className="text-xs font-sans text-brand-body mb-3">
                  Opening: <span className="font-semibold text-brand-ink">{opening.name}</span>
                </p>
              )}
              {renderMoveList()}

              {/* Move quality statistics */}
              {renderStatsSummary()}

              {/* Copy Buttons */}
              {moves.length > 0 && (
                <div className="flex gap-2 mt-4 pt-4 border-t border-brand-hairline justify-end">
                  <button
                    onClick={() => handleCopyText('link')}
                    className="px-3 py-1.5 rounded-sm text-xs font-mono font-bold bg-brand-primary text-brand-on-primary hover:opacity-90 transition-opacity cursor-pointer shadow-lvl1"
                  >
                    {copiedText === 'link' ? 'Copied link!' : 'Copy link'}
                  </button>
                  <button
                    onClick={() => handleCopyText('pgn')}
                    className="px-3 py-1.5 rounded-sm text-xs font-mono border border-brand-hairline bg-brand-canvas hover:bg-brand-canvas-soft2 text-brand-ink transition-colors flex items-center gap-1.5 cursor-pointer shadow-lvl1 hover:shadow-lvl2"
                  >
                    {copiedText === 'pgn' ? 'Copied PGN!' : 'Copy PGN'}
                  </button>
                  <button
                    onClick={() => handleCopyText('fen')}
                    className="px-3 py-1.5 rounded-sm text-xs font-mono border border-brand-hairline bg-brand-canvas hover:bg-brand-canvas-soft2 text-brand-ink transition-colors flex items-center gap-1.5 cursor-pointer shadow-lvl1 hover:shadow-lvl2"
                  >
                    {copiedText === 'fen' ? 'Copied FEN!' : 'Copy FEN'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
 
      </div>
      )}
 
    </div>
  </div>
  );
}

// ==========================================
// WITTY NARRATOR COMMENTS LOCAL ENGINE
// ==========================================
function getWittyCritique(
  move: MoveItem, 
  quality: 'only_move' | 'brilliant' | 'blunder' | 'mistake' | 'dubious' | 'interesting' | 'unclear' | 'excellent' | 'best' | 'good', 
  change: number,
  personality: 'sarcastic' | 'supportive' | 'grandmaster' | 'pirate'
) {
  if (move.san.includes('#')) {
    const checkmateComments = {
      sarcastic: [
        `And that's checkmate. Game over. Go read a book or something.`,
        `Checkmate. The king is dead, long live the king. Or in this case, just go to the next game.`
      ],
      supportive: [
        `Checkmate! What a beautifully played game. Well done!`,
        `And there is checkmate! A brilliant finish to a wonderful game.`
      ],
      grandmaster: [
        `Checkmate. A well-executed mating net. The game is concluded.`,
        `Checkmate. The defense collapsed under precise calculation.`
      ],
      pirate: [
        `Checkmate, matey! The ship has sunk to the bottom of the sea!`,
        `Ahoy! Checkmate! The enemy captain has surrendered his sword!`
      ]
    };
    const list = checkmateComments[personality] || checkmateComments.sarcastic;
    const hash = (move.san.charCodeAt(0) || 0) + (move.san.charCodeAt(move.san.length - 1) || 0) + quality.length;
    return list[hash % list.length];
  }

  const pieceName = {
    p: 'Pawn',
    n: 'Knight',
    b: 'Bishop',
    r: 'Rook',
    q: 'Queen',
    k: 'King'
  }[move.piece] || 'piece';

  const isCapture = move.san.includes('x');
  const isCheck = move.san.includes('+');

  const sarcasticComments = {
    blunder: [
      `Wait, did you move your ${pieceName} there as a donation, or is this charity work?`,
      `Ah, the rare 'surrender the ${pieceName}' gambit. Let's see how that pays off.`,
      `Oh! The ${pieceName} decided to visit the shadow realm. Bon voyage!`,
      `Stockfish is currently compiling a report on how that move was mathematically a disaster.`,
      `Is this a new style of chess where the goal is to lose all your pieces? Because you're winning at it.`,
      `Walking a ${pieceName} straight into the guillotine. How noble.`,
      `I've seen random number generators play more sensible moves than that.`
    ],
    mistake: [
      `Not quite a disaster, but the engine is definitely shaking its virtual head.`,
      `That ${pieceName} move is a bit questionable. You might want to double-check your calculations.`,
      `You had better options, but I suppose this one keeps the game... interesting.`,
      `Giving your opponent a free pass. How generous of you!`
    ],
    dubious: [
      `Questionable. Very questionable. Are you setting a trap or just hoping for a miracle?`,
      `The engine is squinting at this move. It smells like a blunder, but feels like hope.`,
      `A bit sketchy. If your opponent has eyes, you might be in trouble.`
    ],
    interesting: [
      `Ambitious! It's not objectively correct, but it definitely makes things messy.`,
      `Speculative play. You're throwing gas on the fire, let's see who gets burned.`,
      `Bold choice. You've complicated the position. I hope you have a plan.`
    ],
    unclear: [
      `A complete mess. The engine says it's equal, but nobody has any idea what's going on.`,
      `Dynamically balanced chaos. Good luck navigating this minefield.`,
      `Equal evaluation, but the tension on this board is off the charts.`
    ],
    excellent: [
      `A very strong alternative. Not the engine's favorite, but highly respectable.`,
      `Excellent choice. You're keeping the pressure on with high-level positional play.`,
      `Very nice. The engine nods in approval of your strategic alternative.`
    ],
    best: [
      `Exactly what the doctor ordered. The absolute best move in the position.`,
      `Spot on! You found the top engine recommendation.`,
      `Perfect precision. The engine has nothing to complain about.`
    ],
    good: [
      `Solid move. Keeps the pressure on.`,
      `Good positional play. No complaints from the engine.`,
      `Keeping it simple and effective. A sensible choice.`
    ],
    only_move: [
      `Well, it's not like you had a choice. Literally.`,
      `Congratulations on finding the single legal move on the board. Groundbreaking.`,
      `A forced move. Even a random number generator would have got this one right.`
    ],
    brilliant: [
      `Wait, did your mouse slip, or are you actually a genius?`,
      `A sacrifice? The engine is calculating if you're a madman or a mastermind.`,
      `Oh! A move so brilliant even I didn't see it coming. Don't let it go to your head.`,
      `Stockfish is crying tears of joy in binary. Exceptional find!`
    ]
  };

  const grandmasterComments = {
    blunder: [
      `In my seventy years of chess, I have rarely seen a ${pieceName} misplaced so spectacularly.`,
      `This is a severe tactical oversight. You completely missed the opponent's counter-attack.`,
      `A rookie mistake. Grandmasters would resign on the spot after that blunder.`,
      `You've completely compromised your king safety. A direct path to checkmate.`
    ],
    mistake: [
      `A strategic error. You've given up control of the center.`,
      `This creates a long-term weakness in your pawn structure.`,
      `A passive choice. In this position, you must play dynamically.`
    ],
    dubious: [
      `A questionable decision. A disciplined opponent will easily exploit this opening.`,
      `A speculative choice. Against a strong defender, this will only lead to weakness.`
    ],
    interesting: [
      `An ambitious attempt to complicate the game. Speculative, but highly testing.`,
      `A bold choice. It creates tactical imbalances that require precise calculation.`
    ],
    unclear: [
      `The position remains highly complex and equal. Neither side has established a clear path.`,
      `A double-edged position. The evaluation is balanced, but the play is extremely delicate.`
    ],
    excellent: [
      `A highly favorable alternative. Positional accuracy is very high here.`,
      `Excellent positional squeeze. Maintaining a strong grip on the key squares.`
    ],
    best: [
      `The most precise continuation. The engine's top choice, maintaining absolute control.`,
      `Superb accuracy. Finding the required move to press the advantage.`
    ],
    good: [
      `A standard, correct developmental move.`,
      `A sensible trade. Maintains positional equilibrium.`
    ],
    only_move: [
      `A forced response. There was no escape route to avoid the threat.`,
      `When the king is under check, the path is narrow. This was the only legal option.`
    ],
    brilliant: [
      `A profound, highly intuitive sacrifice. This reminds me of Tal's finest combinations.`,
      `Extraordinary vision! This move completely disrupts the opponent's defensive structure.`,
      `Brilliant tactical execution. The sacrifice is fully justified by the dynamic compensation.`
    ]
  };

  const pirateComments = {
    blunder: [
      `Shiver me timbers! Ye just threw yer own ${pieceName} straight to the sharks!`,
      `Arrr! The captain is weeping! Ye walked yer own crewmate off the plank!`,
      `Ahoy! That move was absolute mutiny! The engine is ready to abandon ship!`,
      `Blimey! You've left yer treasures wide open for the takin'!`
    ],
    mistake: [
      `Avast! Ye lost yer bearings with that ${pieceName} move!`,
      `Ye had a treasure map and ye chose to dig in the mud instead!`
    ],
    dubious: [
      `A sketchy course ye're sailing. Ye might be heading straight for a sandbar!`,
      `Avast! That move looks like trouble. Are ye trying to bluff the navy?`
    ],
    interesting: [
      `A bold maneuver! Complications ahead! Prepare the cannons!`,
      `Speculative sailing, matey! It's risky, but it makes for a grand battle!`
    ],
    unclear: [
      `Stormy waters ahead! The map is blank and the compass is spinning!`,
      `Balanced on the edge of the blade! A wild sea fight!`
    ],
    excellent: [
      `A fine alternative course! Squeezing them hard!`,
      `Excellent sailing. Ye're keeping the pressure on their hull!`
    ],
    best: [
      `The captain's choice! The absolute best line to plunder their loot!`,
      `A bullseye shot! Exactly what was needed!`
    ],
    good: [
      `Solid sailing, matey. Keep yer eyes on the horizon.`,
      `Ye've secured the deck. A fine crewman's move.`
    ],
    only_move: [
      `Ye had yer back to the mast! There was only one escape route!`,
      `Only one plank to walk, matey! No other choice!`
    ],
    brilliant: [
      `Shiver me timbers! A legendary strike of genius! The crew is cheering!`,
      `Arrr! A brilliant sacrifice! Ye've out-navigated them completely!`
    ]
  };

  const supportiveComments = {
    blunder: [
      `Oh no! That was a tricky position. It's okay, we learn from our blunders!`,
      `Oops! Don't worry, even grandmasters overlook things. Let's see how we can defend now!`,
      `A tough break. Let's try to focus on piece coordination and keep fighting!`
    ],
    mistake: [
      `A small slip. Let's take a deep breath and look for ways to protect your pieces next turn.`,
      `Not the easiest move to find. You've got this, just stay focused!`
    ],
    dubious: [
      `A little risky, but we can work with this! Let's stay focused on defense.`,
      `A questionable path, but don't worry. Let's see how we can defend together.`
    ],
    interesting: [
      `That's a very creative idea! It makes the game interesting, let's see how it goes!`,
      `A bold and ambitious move. I love the creativity you're showing!`
    ],
    unclear: [
      `A very complex and balanced position. Take your time, you're doing great!`,
      `The game is equal but very dynamic. Trust your instincts!`
    ],
    excellent: [
      `Excellent alternative! You're playing really solid chess.`,
      `A wonderful choice. That keeps your position very strong.`
    ],
    best: [
      `Perfect! You found the absolute best move in the position. Excellent job!`,
      `Spot on! That was the engine's top choice. Keep up the great work!`
    ],
    good: [
      `Great job, very solid move.`,
      `Nice and steady. You're doing great!`
    ],
    only_move: [
      `A forced move, but you played it correctly. Good job staying calm!`,
      `That was the only legal move. Well done finding it under pressure!`
    ],
    brilliant: [
      `Oh my! That is an absolutely brilliant move! What incredible vision!`,
      `Wow! You found a beautiful piece sacrifice. That was amazing!`
    ]
  };

  let list = (sarcasticComments[quality] || sarcasticComments.good) as string[];
  if (personality === 'grandmaster') list = (grandmasterComments[quality] || grandmasterComments.good) as string[];
  else if (personality === 'pirate') list = (pirateComments[quality] || pirateComments.good) as string[];
  else if (personality === 'supportive') list = (supportiveComments[quality] || supportiveComments.good) as string[];

  // Pick pseudo-random comment based on move details to keep it deterministic but varied
  const hash = (move.san.charCodeAt(0) || 0) + (move.san.charCodeAt(move.san.length - 1) || 0) + quality.length;
  const index = hash % list.length;
  let comment = list[index];

  // Post-processing for specific events
  if (quality === 'blunder' && isCapture) {
    comment += ` And doing it while capturing? Double the confusion.`;
  }
  if (isCheck && (quality === 'excellent' || quality === 'best' || quality === 'good')) {
    comment += ` Check is always nice to see!`;
  }

  return comment;
}

// ==========================================
// GEMINI API NARRATOR CALLER
// ==========================================
// Sends one prompt and returns the reply. maxOutputTokens also counts the model's thinking, so leave
// room to spare: the prompts themselves say how long the answer should be.
async function askGemini(prompt: string, apiKey: string, maxOutputTokens: number): Promise<string> {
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

async function generateGeminiCommentary(
  move: MoveItem,
  quality: string,
  change: number,
  bestMove: string,
  personality: 'sarcastic' | 'supportive' | 'grandmaster' | 'pirate',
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
    return `[Gemini Error: ${error.message}]. Fallback: ` + getWittyCritique(move, quality as any, change * 100, personality);
  }
}
