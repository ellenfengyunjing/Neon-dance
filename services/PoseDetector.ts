// We access these via the global window object populated by the UMD scripts in index.html
declare const tf: any;
declare const poseDetection: any;

export class PoseDetector {
  private static instance: PoseDetector;
  private detector: any = null;

  private constructor() {}

  public static getInstance(): PoseDetector {
    if (!PoseDetector.instance) {
      PoseDetector.instance = new PoseDetector();
    }
    return PoseDetector.instance;
  }

  public async initialize(): Promise<void> {
    if (this.detector) return;

    // tf is available globally
    await tf.ready();
    console.log('TFJS Ready');

    const model = poseDetection.SupportedModels.MoveNet;
    // Switching to THUNDER for better accuracy (solves "incomplete body parts" issue)
    const detectorConfig = {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_THUNDER,
    };
    
    this.detector = await poseDetection.createDetector(model, detectorConfig);
    console.log('MoveNet Thunder Loaded');
  }

  public async estimatePoses(video: HTMLVideoElement | null): Promise<any[]> {
    if (!this.detector || !video) return [];

    // Robust check for video readiness to prevent internal TFJS errors
    // videoWidth/videoHeight being 0 is a common cause of the 'yMin' error
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return [];
    }
    
    try {
      const poses = await this.detector.estimatePoses(video, {
        maxPoses: 1,
        flipHorizontal: false, // We handle flipping in CSS/Rendering to keep math consistent
      });
      return poses;
    } catch (error: any) {
      // MoveNet specific error handling: 'yMin' error can happen during initialization or seeking
      // This is an internal TFJS error when cropping an invalid frame
      if (error?.message && error.message.includes('yMin')) {
          return [];
      }
      console.error("Pose estimation error:", error);
      return [];
    }
  }
}