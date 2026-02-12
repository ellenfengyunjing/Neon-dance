import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PoseDetector } from './services/PoseDetector';
import { ScoreEngine } from './services/ScoreEngine';
import { StickFigureRenderer } from './services/StickFigureRenderer';
import { useGameLoop } from './hooks/useGameLoop';
import { ScoreBoard } from './components/ScoreBoard';
import { VIDEO_WIDTH, VIDEO_HEIGHT } from './constants';
import { GameState, ScoreGrade, Keypoint } from './types';

export default function App() {
  // --- Refs ---
  const videoPlayerRef = useRef<HTMLVideoElement>(null);
  const webcamRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null); // User/Mirror canvas
  
  const scoreEngineRef = useRef<ScoreEngine>(new ScoreEngine());
  const rendererRef = useRef<StickFigureRenderer | null>(null);
  
  // Smoothing Refs
  const previousUserPoseRef = useRef<Keypoint[] | null>(null);
  
  // UI Debounce refs
  const lastGradeUpdateRef = useRef<number>(0);

  // --- State ---
  const [gameState, setGameState] = useState<GameState>({
    totalScore: 0,
    currentScore: 0,
    currentAction: "Follow the Dancer!",
    grade: ScoreGrade.NONE,
    lastActionScore: 0,
    isPlaying: false,
    isLoading: true,
    gameStatus: 'intro'
  });

  const [videoSource, setVideoSource] = useState<string>("");
  const [isVideoReady, setIsVideoReady] = useState<boolean>(false);
  const [fileName, setFileName] = useState<string>("");

  // --- Initialization ---
  useEffect(() => {
    const init = async () => {
      await PoseDetector.getInstance().initialize();
      
      // Webcam Setup
      if (webcamRef.current && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, facingMode: 'user' }
          });
          webcamRef.current.srcObject = stream;
          await new Promise((resolve) => {
             if(webcamRef.current) webcamRef.current.onloadedmetadata = () => resolve(true);
             else resolve(null);
          });
          webcamRef.current.play();
        } catch (e) {
          console.error("Camera access denied", e);
        }
      }

      // Renderer Setup
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) rendererRef.current = new StickFigureRenderer(ctx, VIDEO_WIDTH, VIDEO_HEIGHT);
      }

      setGameState(prev => ({ ...prev, isLoading: false }));
    };

    init();
  }, []);

  // --- Helper: Smooth Keypoints ---
  const smoothPose = (current: Keypoint[], previous: Keypoint[] | null): Keypoint[] => {
      if (!previous) return current;
      const alpha = 0.5; // Smoothing factor (0.0 - 1.0). Lower = more smooth/laggy. 0.5 is balanced.
      return current.map((kp, i) => {
          const prev = previous[i];
          // If previous point was low confidence, don't interp from it, jump to new one
          if ((prev.score || 0) < 0.1) return kp;
          
          return {
              ...kp,
              x: prev.x * (1 - alpha) + kp.x * alpha,
              y: prev.y * (1 - alpha) + kp.y * alpha,
              // Keep current score to allow rapid confidence drops if occluded
              score: kp.score 
          };
      });
  };

  // --- Core Game Loop ---
  const gameLoop = useCallback(async () => {
    if (!webcamRef.current || !rendererRef.current || !videoPlayerRef.current) return;
    if (webcamRef.current.readyState < 2) return;
    
    // Sync pause state
    if (!gameState.isPlaying && !videoPlayerRef.current.paused) {
        videoPlayerRef.current.pause();
    }

    const detector = PoseDetector.getInstance();

    // 1. Detect Poses (Parallel for performance)
    const userPromise = detector.estimatePoses(webcamRef.current);
    const teacherPromise = (gameState.isPlaying && videoPlayerRef.current.readyState >= 2) 
        ? detector.estimatePoses(videoPlayerRef.current) 
        : Promise.resolve([]);

    const [userPoses, teacherPoses] = await Promise.all([userPromise, teacherPromise]);
    
    // 2. Clear Canvas
    rendererRef.current.clear();

    // 3. Process User Pose & Render
    if (userPoses.length > 0) {
      const rawKeypoints = userPoses[0].keypoints;
      const smoothedKeypoints = smoothPose(rawKeypoints, previousUserPoseRef.current);
      
      // Update ref for next frame
      previousUserPoseRef.current = smoothedKeypoints;

      rendererRef.current.draw(smoothedKeypoints);
      
      // 4. Scoring Logic
      if (gameState.isPlaying && teacherPoses.length > 0) {
          // Use smoothed for rendering, but raw or smoothed for scoring? 
          // MoveNet Thunder is stable, smoothing helps visualization. 
          // Let's use smoothed for consistent visual feedback.
          const result = scoreEngineRef.current.comparePoses(smoothedKeypoints, teacherPoses[0].keypoints);

          if (result.grade !== ScoreGrade.NONE) {
               setGameState(prev => ({
                   ...prev,
                   totalScore: prev.totalScore + Math.floor(result.score / 10),
               }));
          }

          const now = Date.now();
          if (now - lastGradeUpdateRef.current > 200) {
              lastGradeUpdateRef.current = now;
              setGameState(prev => ({
                  ...prev,
                  grade: result.grade,
                  currentScore: result.score
              }));
          }
      }
    } else {
        // If user disappears, keep last known or clear? 
        previousUserPoseRef.current = null;
    }

  }, [gameState.isPlaying, gameState.gameStatus]);

  useGameLoop(gameLoop, true); 

  // --- Handlers ---
  const startGame = async () => {
    if (!videoSource || !isVideoReady) {
        alert("Please upload a video first.");
        return;
    }
    setGameState(prev => ({ ...prev, isPlaying: true, gameStatus: 'playing', totalScore: 0 }));
    scoreEngineRef.current.reset();
    previousUserPoseRef.current = null; // Reset smoothing

    if (videoPlayerRef.current) {
        try {
            videoPlayerRef.current.currentTime = 0;
            await videoPlayerRef.current.play();
        } catch (e) {
            console.error("Play failed", e);
        }
    }
  };

  const togglePause = () => {
    if (!videoPlayerRef.current) return;
    if (gameState.isPlaying) {
        videoPlayerRef.current.pause();
        setGameState(prev => ({ ...prev, isPlaying: false }));
    } else {
        videoPlayerRef.current.play();
        setGameState(prev => ({ ...prev, isPlaying: true }));
    }
  };

  const resetToHome = () => {
    if (videoPlayerRef.current) {
        videoPlayerRef.current.pause();
        videoPlayerRef.current.currentTime = 0;
    }
    setVideoSource("");
    setFileName("");
    setIsVideoReady(false);
    previousUserPoseRef.current = null;
    setGameState({
        totalScore: 0,
        currentScore: 0,
        currentAction: "Follow the Dancer!",
        grade: ScoreGrade.NONE,
        lastActionScore: 0,
        isPlaying: false,
        isLoading: false,
        gameStatus: 'intro'
    });
  };

  const handleVideoEnded = () => {
    setGameState(prev => ({ 
        ...prev, 
        isPlaying: false, 
        gameStatus: 'result',
        grade: ScoreGrade.NONE
    }));
  };
  
  const handleCanPlay = () => {
      setIsVideoReady(true);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
        const url = URL.createObjectURL(file);
        setVideoSource(url);
        setFileName(file.name);
        setIsVideoReady(false);
    }
  };

  useEffect(() => {
      return () => {
          if (videoSource && videoSource.startsWith('blob:')) {
              URL.revokeObjectURL(videoSource);
          }
      };
  }, [videoSource]);

  const getFinalRating = (score: number) => {
    if (score > 10000) return "Legendary! 👑";
    if (score > 5000) return "Superstar! 🌟";
    if (score > 2000) return "Great Moves! 🔥";
    return "Nice Try! 🎵";
  };

  return (
    <div className="w-screen h-screen bg-slate-950 text-white flex flex-col font-sans overflow-hidden">
      
      {/* Score Overlay */}
      {gameState.gameStatus === 'playing' && <ScoreBoard gameState={gameState} />}

      {/* Exit Button (Visible during Gameplay) */}
      {gameState.gameStatus === 'playing' && (
          <button 
             onClick={resetToHome}
             className="absolute top-6 right-6 z-50 bg-red-600/80 hover:bg-red-500 text-white font-bold py-2 px-6 rounded-full border-2 border-white/20 backdrop-blur-sm transition-transform hover:scale-105 active:scale-95 shadow-lg flex items-center gap-2"
          >
              <span>EXIT</span>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
              </svg>
          </button>
      )}

      {/* Main Split Screen */}
      <div className="flex-1 flex relative items-center justify-center p-8 gap-8">
        
        {/* Left: Video Stage */}
        <div className="w-1/2 aspect-[3/4] max-h-[80vh] relative flex items-center justify-center rounded-3xl overflow-hidden shadow-[0_0_40px_rgba(255,0,255,0.3)] border-4 border-slate-800 bg-black">
           
           {!videoSource && (
               <div className="text-slate-500 font-mono text-center px-4">
                   <div className="text-4xl mb-4">📺</div>
                   Waiting for video upload...
               </div>
           )}

           <video 
              ref={videoPlayerRef}
              key={videoSource}
              src={videoSource}
              className={`w-full h-full object-cover ${!videoSource ? 'hidden' : ''}`}
              onEnded={handleVideoEnded}
              onCanPlay={handleCanPlay}
              preload="auto"
              muted={false} 
              playsInline
           />
           
           {/* Feedback Overlay on Video */}
           {gameState.gameStatus === 'playing' && gameState.isPlaying && gameState.grade !== ScoreGrade.NONE && (
               <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
                 <div className={`text-6xl font-black italic tracking-tighter drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)] animate-bounce 
                    ${gameState.grade === ScoreGrade.PERFECT ? 'text-fuchsia-400 scale-150' : 
                      gameState.grade === ScoreGrade.GOOD ? 'text-cyan-400' : 'text-white/50'}`}>
                   {gameState.grade}
                 </div>
               </div>
           )}

           {/* Pause Overlay */}
           {gameState.gameStatus === 'playing' && !gameState.isPlaying && (
               <div className="absolute inset-0 bg-black/40 flex items-center justify-center backdrop-blur-sm z-10">
                   <div className="text-6xl font-black italic text-white tracking-widest border-4 border-white p-8 rounded-2xl bg-black/50">
                       PAUSED
                   </div>
               </div>
           )}
        </div>

        {/* Right: User Canvas (Mirror) */}
        <div className="w-1/2 aspect-[3/4] max-h-[80vh] bg-slate-900/50 rounded-3xl relative flex items-center justify-center border-4 border-slate-800 shadow-[0_0_40px_rgba(0,255,255,0.2)]">
            <video ref={webcamRef} className="absolute opacity-0 pointer-events-none" width={VIDEO_WIDTH} height={VIDEO_HEIGHT} playsInline muted />
            <canvas ref={canvasRef} width={VIDEO_WIDTH} height={VIDEO_HEIGHT} className="transform -scale-x-100 w-full h-full object-contain drop-shadow-2xl" />
            <div className="absolute top-4 left-6 text-slate-500 font-mono text-sm">YOU (MIRROR)</div>
        </div>
      </div>

      {/* Pause/Resume Controls */}
      {gameState.gameStatus === 'playing' && (
          <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 z-50">
              <button 
                onClick={togglePause}
                className="bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/30 text-white rounded-full p-4 w-16 h-16 flex items-center justify-center transition-all hover:scale-110 active:scale-95 shadow-lg"
              >
                  {gameState.isPlaying ? (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-8 h-8">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
                      </svg>
                  ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-8 h-8 ml-1">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z" />
                      </svg>
                  )}
              </button>
          </div>
      )}

      {/* Intro Screen */}
      {gameState.gameStatus === 'intro' && (
        <div className="absolute inset-0 bg-slate-900 z-50 flex flex-col items-center justify-center overflow-hidden">
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-purple-900 via-slate-950 to-black"></div>
          <div className="relative z-10 flex flex-col items-center text-center max-w-3xl px-6">
            <h1 className="text-8xl font-black mb-2 text-white italic drop-shadow-[0_0_15px_rgba(255,255,255,0.8)] tracking-tighter">NEON</h1>
            <h1 className="text-8xl font-black mb-8 text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-fuchsia-500 italic tracking-tighter drop-shadow-2xl">DANCE</h1>
            
            {gameState.isLoading ? (
               <div className="flex flex-col items-center gap-4">
                 <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                 <div className="text-xl text-cyan-200 font-mono animate-pulse">Initializing Vision AI...</div>
               </div>
            ) : (
              <div className="flex flex-col gap-8 items-center w-full max-w-md">
                 {!videoSource ? (
                    <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-cyan-500/50 border-dashed rounded-3xl cursor-pointer bg-slate-800/50 hover:bg-slate-800 transition-colors group">
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                            <p className="mb-2 text-xl font-bold text-gray-300">Upload Dance Video</p>
                            <p className="text-xs text-gray-500">MP4, WebM (Landscape)</p>
                        </div>
                        <input type="file" className="hidden" accept="video/mp4,video/webm" onChange={handleFileUpload} />
                    </label>
                 ) : (
                    <div className="flex flex-col items-center gap-6 w-full animate-fade-in">
                        <div className="bg-slate-800/80 px-6 py-4 rounded-xl border border-cyan-500/30 flex items-center gap-4 w-full">
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-white truncate">{fileName}</p>
                                <p className="text-xs text-green-400 font-mono mt-0.5">{isVideoReady ? "Ready to Play" : "Loading..."}</p>
                            </div>
                            <button onClick={() => { setVideoSource(""); setIsVideoReady(false); }} className="text-gray-400 hover:text-white p-2">✕</button>
                        </div>
                        <button 
                            onClick={startGame}
                            disabled={!isVideoReady}
                            className={`px-16 py-6 font-black text-3xl italic rounded-full transition-all shadow-[0_0_30px_rgba(255,255,255,0.4)] w-full bg-white text-black hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                            START GAME
                        </button>
                    </div>
                 )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Result Screen */}
      {gameState.gameStatus === 'result' && (
        <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-xl z-50 flex flex-col items-center justify-center">
           <h2 className="text-6xl font-black mb-8 italic text-white">STAGE CLEAR</h2>
           <div className="text-9xl font-black text-transparent bg-clip-text bg-gradient-to-b from-yellow-300 to-yellow-600 drop-shadow-lg mb-12">{gameState.totalScore}</div>
           <div className="text-5xl text-white mb-16 font-bold animate-bounce">{getFinalRating(gameState.totalScore)}</div>
           <button 
             onClick={resetToHome}
             className="px-10 py-4 border-4 border-white text-white hover:bg-white hover:text-black rounded-full text-2xl font-bold transition-all hover:scale-105 flex items-center gap-3"
           >
             BACK TO HOME
           </button>
        </div>
      )}
    </div>
  );
}