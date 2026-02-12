import { StandardPoseFrame } from './types';

export const VIDEO_WIDTH = 640;
export const VIDEO_HEIGHT = 480;
export const FPS_LIMIT = 30;
export const MIN_CONFIDENCE = 0.2; // Lower threshold to keep limbs visible even if detection is weak

// Scoring Constants
export const SCORING_THRESHOLDS = {
  PERFECT: 0.25, // Normalized distance error less than this
  GOOD: 0.45,
  OK: 0.65
};

// Skeleton Connections for visualization
export const POSE_CONNECTIONS = [
  [11, 5], [5, 6], [6, 12], [12, 11], // Torso
  [5, 7], [7, 9], // Left Arm
  [6, 8], [8, 10], // Right Arm
  [11, 13], [13, 15], // Left Leg
  [12, 14], [14, 16]  // Right Leg
];

// Placeholder for type compatibility
export const STANDARD_DANCE_DATA: StandardPoseFrame[] = [];