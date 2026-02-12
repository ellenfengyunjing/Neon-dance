import React from 'react';
import { GameState, ScoreGrade } from '../types';

interface Props {
  gameState: GameState;
}

export const ScoreBoard: React.FC<Props> = ({ gameState }) => {
  const getGradeColor = (grade: ScoreGrade) => {
    switch (grade) {
      case ScoreGrade.PERFECT: return 'text-purple-400 scale-125';
      case ScoreGrade.GOOD: return 'text-green-400';
      case ScoreGrade.OK: return 'text-yellow-400';
      case ScoreGrade.MISS: return 'text-red-500';
      default: return 'text-gray-500';
    }
  };

  return (
    <div className="absolute top-0 left-0 w-full p-4 flex justify-between items-start z-20 pointer-events-none">
      {/* Left: Total Score */}
      <div className="bg-black/50 backdrop-blur-sm p-4 rounded-xl border border-white/10">
        <div className="text-gray-400 text-sm uppercase tracking-wider">Total Score</div>
        <div className="text-4xl font-bold text-white font-mono">{gameState.totalScore}</div>
      </div>

      {/* Center: Feedback */}
      <div className="flex flex-col items-center mt-10">
        <div className={`text-6xl font-black italic transition-all duration-100 drop-shadow-[0_0_15px_rgba(255,255,255,0.5)] ${getGradeColor(gameState.grade)}`}>
          {gameState.grade}
        </div>
        <div className="mt-2 text-xl text-white font-semibold">
          {gameState.currentScore > 0 ? `${gameState.currentScore} pts` : ''}
        </div>
      </div>

      {/* Right: Last Section Score */}
      <div className="bg-black/50 backdrop-blur-sm p-4 rounded-xl border border-white/10">
        <div className="text-gray-400 text-sm uppercase tracking-wider">Last Action</div>
        <div className="text-2xl font-bold text-neon-green text-right">
          {gameState.lastActionScore !== null ? gameState.lastActionScore : '--'}
        </div>
      </div>
    </div>
  );
};