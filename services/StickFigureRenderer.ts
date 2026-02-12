import { Keypoint } from '../types';
import { MIN_CONFIDENCE } from '../constants';

export class StickFigureRenderer {
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;

  // Neon Palette - Just Dance Pictogram Style
  private readonly COLOR_FILL = '#FF69B4'; // HotPink/Neon Pink
  private readonly COLOR_BORDER = '#FFFFFF'; // White Glow/Outline
  
  // Dimensions for "Pictogram" look
  private readonly WIDTH_OUTER = 20; // White border thickness
  private readonly WIDTH_INNER = 12; // Pink inner thickness

  constructor(ctx: CanvasRenderingContext2D, width: number, height: number) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
  }

  public clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  public draw(keypoints: Keypoint[]) {
    if (!keypoints || keypoints.length === 0) return;

    this.ctx.save();
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    // Slight shadow for the glow effect
    this.ctx.shadowBlur = 20;
    this.ctx.shadowColor = this.COLOR_FILL;

    const p = (i: number) => keypoints[i];
    // Use a slightly more lenient visibility check for rendering to prevent flickering
    const isVisible = (i: number) => (keypoints[i]?.score || 0) >= MIN_CONFIDENCE;

    // We define the body structure as paths
    // 0: Nose (Head center approx)
    // 5,6: Shoulders
    // 7,8: Elbows
    // 9,10: Wrists
    // 11,12: Hips
    // 13,14: Knees
    // 15,16: Ankles

    // Define segments to draw
    const segments = [
      [5, 7], [7, 9],   // Left Arm
      [6, 8], [8, 10],  // Right Arm
      [11, 13], [13, 15], // Left Leg
      [12, 14], [14, 16],  // Right Leg
    ];

    // Calculate mid-points for Torso
    let midShoulderX = 0, midShoulderY = 0, midHipX = 0, midHipY = 0;
    let hasTorso = false;

    if (isVisible(5) && isVisible(6) && isVisible(11) && isVisible(12)) {
       midShoulderX = (p(5).x + p(6).x) / 2;
       midShoulderY = (p(5).y + p(6).y) / 2;
       midHipX = (p(11).x + p(12).x) / 2;
       midHipY = (p(11).y + p(12).y) / 2;
       hasTorso = true;
    }

    // --- RENDER FUNCTION ---
    // We draw twice: First pass WHITE (Outline), Second pass PINK (Fill)
    const renderPass = (isBorder: boolean) => {
      this.ctx.lineWidth = isBorder ? this.WIDTH_OUTER : this.WIDTH_INNER;
      this.ctx.strokeStyle = isBorder ? this.COLOR_BORDER : this.COLOR_FILL;
      this.ctx.fillStyle = isBorder ? this.COLOR_BORDER : this.COLOR_FILL;

      this.ctx.beginPath();

      // 1. Torso
      if (hasTorso) {
        this.ctx.moveTo(midShoulderX, midShoulderY);
        this.ctx.lineTo(midHipX, midHipY);
      }

      // 2. Limbs
      segments.forEach(([start, end]) => {
        if (isVisible(start) && isVisible(end)) {
          this.ctx.moveTo(p(start).x, p(start).y);
          this.ctx.lineTo(p(end).x, p(end).y);
        }
      });
      
      // Shoulders connection (visual improvement)
      if (hasTorso && isVisible(5) && isVisible(6)) {
          this.ctx.moveTo(p(5).x, p(5).y);
          this.ctx.lineTo(p(6).x, p(6).y);
      }
      // Hips connection
      if (hasTorso && isVisible(11) && isVisible(12)) {
          this.ctx.moveTo(p(11).x, p(11).y);
          this.ctx.lineTo(p(12).x, p(12).y);
      }

      this.ctx.stroke();

      // 3. Head (Circle)
      if (isVisible(0)) {
        // Calculate dynamic radius based on torso or default
        let radius = 25;
        if (hasTorso) {
            const torsoH = Math.hypot(midShoulderX - midHipX, midShoulderY - midHipY);
            radius = Math.max(20, torsoH * 0.15); 
        }
        
        // Draw head
        this.ctx.beginPath();
        // Adjust radius for border vs inner
        const r = isBorder ? radius : radius - (this.WIDTH_OUTER - this.WIDTH_INNER)/2;
        this.ctx.arc(p(0).x, p(0).y, r, 0, 2 * Math.PI);
        this.ctx.fill();
      }
    };

    // --- EXECUTE PASSES ---
    // Pass 1: Border
    renderPass(true);
    // Pass 2: Inner
    renderPass(false);

    this.ctx.restore();
  }
}