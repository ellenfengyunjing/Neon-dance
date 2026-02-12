import { Keypoint, ScoreGrade } from '../types';
import { SCORING_THRESHOLDS } from '../constants';

export class ScoreEngine {
  private scoreBuffer: number[] = [];
  private readonly BUFFER_SIZE = 10; // Smooth over ~0.3 seconds at 30fps
  private currentSectionScores: number[] = [];
  
  // Normalization: Center pose at hips and scale by torso size
  public normalizePose(keypoints: Keypoint[]): Keypoint[] | null {
    // Indices: 5=L_Shoulder, 6=R_Shoulder, 11=L_Hip, 12=R_Hip
    const p = (i: number) => keypoints[i];
    
    // Check confidence of torso
    const torsoIndices = [5, 6, 11, 12];
    if (torsoIndices.some(i => (p(i)?.score || 0) < 0.3)) return null;

    // Calculate center (midpoint of hips)
    const centerX = (p(11).x + p(12).x) / 2;
    const centerY = (p(11).y + p(12).y) / 2;

    // Calculate scale (Torso height)
    const midShoulderX = (p(5).x + p(6).x) / 2;
    const midShoulderY = (p(5).y + p(6).y) / 2;
    
    const torsoHeight = Math.hypot(midShoulderX - centerX, midShoulderY - centerY);
    if (torsoHeight < 10) return null; // Too small/far away

    const scale = 1 / torsoHeight;

    return keypoints.map(kp => ({
      x: (kp.x - centerX) * scale,
      y: (kp.y - centerY) * scale,
      score: kp.score,
      name: kp.name
    }));
  }

  // Calculate weighted distance between two normalized poses
  private calculatePoseError(userPose: Keypoint[], teacherPose: Keypoint[]): number {
    let totalError = 0;
    let totalWeight = 0;

    // Joints to compare (Arms and Legs are most important for dance)
    const joints = [
        { idx: 7, weight: 1.5 }, { idx: 8, weight: 1.5 }, // Elbows
        { idx: 9, weight: 2.0 }, { idx: 10, weight: 2.0 }, // Wrists (High importance)
        { idx: 13, weight: 1.0 }, { idx: 14, weight: 1.0 }, // Knees
        { idx: 15, weight: 1.2 }, { idx: 16, weight: 1.2 }  // Ankles
    ];

    for (const j of joints) {
        const u = userPose[j.idx];
        const t = teacherPose[j.idx];

        // Only compare if both are confident
        if ((u.score || 0) > 0.3 && (t.score || 0) > 0.3) {
            const dist = Math.hypot(u.x - t.x, u.y - t.y);
            totalError += dist * j.weight;
            totalWeight += j.weight;
        }
    }

    if (totalWeight === 0) return 1.0; 
    return totalError / totalWeight;
  }

  // Main comparison function
  public comparePoses(userKeypoints: Keypoint[], teacherKeypoints: Keypoint[]): { score: number, grade: ScoreGrade, rawError: number } {
    const normUser = this.normalizePose(userKeypoints);
    const normTeacher = this.normalizePose(teacherKeypoints);

    if (!normTeacher) return { score: 0, grade: ScoreGrade.NONE, rawError: 0 };
    if (!normUser) return { score: 0, grade: ScoreGrade.MISS, rawError: 1 };

    const error = this.calculatePoseError(normUser, normTeacher);
    
    // Convert error to 0-100 score
    let frameScore = Math.max(0, 100 - (error * 100));
    
    // Smooth the score
    this.scoreBuffer.push(frameScore);
    if (this.scoreBuffer.length > this.BUFFER_SIZE) this.scoreBuffer.shift();
    const avgScore = this.scoreBuffer.reduce((a, b) => a + b, 0) / this.scoreBuffer.length;

    // Determine Grade
    let grade = ScoreGrade.MISS;
    if (error < SCORING_THRESHOLDS.PERFECT) grade = ScoreGrade.PERFECT;
    else if (error < SCORING_THRESHOLDS.GOOD) grade = ScoreGrade.GOOD;
    else if (error < SCORING_THRESHOLDS.OK) grade = ScoreGrade.OK;

    this.currentSectionScores.push(avgScore);

    return { 
        score: Math.round(avgScore), 
        grade, 
        rawError: error 
    };
  }

  public addScore(score: number) {}

  public getAverageScore(): number {
      if (this.currentSectionScores.length === 0) return 0;
      return this.currentSectionScores.reduce((a, b) => a + b, 0) / this.currentSectionScores.length;
  }

  public reset() {
    this.scoreBuffer = [];
    this.currentSectionScores = [];
  }
}