export interface Keypoint {
  x: number;
  y: number;
  score?: number;
  name?: string;
}

export interface Pose {
  keypoints: Keypoint[];
  score?: number;
}

export interface StandardPoseFrame {
  time: number; // Seconds
  actionName: string; // e.g., "Raise Arms"
  keypoints: Keypoint[]; // Normalized keypoints
}

export enum ScoreGrade {
  PERFECT = 'Perfect',
  GOOD = 'Good',
  OK = 'OK',
  MISS = 'Miss',
  NONE = ''
}

export interface GameState {
  totalScore: number;
  currentScore: number;
  currentAction: string;
  grade: ScoreGrade;
  lastActionScore: number | null;
  isPlaying: boolean;
  isLoading: boolean;
  gameStatus: 'intro' | 'playing' | 'result';
}