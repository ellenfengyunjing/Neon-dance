import React, { useRef, useEffect } from 'react';
import { StickFigureRenderer } from '../services/StickFigureRenderer';
import { PoseDetector } from '../services/PoseDetector';
import { VIDEO_WIDTH, VIDEO_HEIGHT } from '../constants';

interface Props {
  onPoseDetected: (keypoints: any[]) => void;
  isActive: boolean;
}

export const StickFigureView: React.FC<Props> = ({ onPoseDetected, isActive }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<StickFigureRenderer | null>(null);

  // Setup Webcam
  useEffect(() => {
    const startCamera = async () => {
      if (videoRef.current && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, facingMode: 'user' }
          });
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
          };
        } catch (err) {
          console.error("Error accessing webcam:", err);
          alert("Permission denied or no camera found.");
        }
      }
    };
    startCamera();

    return () => {
      // Cleanup stream
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  // Init Renderer
  useEffect(() => {
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        rendererRef.current = new StickFigureRenderer(ctx, VIDEO_WIDTH, VIDEO_HEIGHT);
      }
    }
  }, []);

  // Detection Loop (Called externally by parent loop, or separate internal loop)
  // To keep React structure clean, we'll expose a method or use an effect driven by the parent loop.
  // However, for best webcam sync, we usually check webcam readiness here.
  
  // We use a mutable ref for the loop logic to avoid passing large objects through props constantly
  const processFrame = async () => {
    if (!videoRef.current || !rendererRef.current || !isActive || videoRef.current.readyState < 2) return;

    const detector = PoseDetector.getInstance();
    const poses = await detector.estimatePoses(videoRef.current);

    rendererRef.current.clear();
    
    if (poses.length > 0) {
      const pose = poses[0];
      rendererRef.current.draw(pose.keypoints);
      onPoseDetected(pose.keypoints);
    }
  };

  // Expose processing function to parent via a custom hook or just run it here? 
  // The requirements asked for a unified game loop. 
  // Let's attach this logic to the animation frame from the parent, 
  // but since the parent controls the loop, we might need a Ref to this component's process method.
  // Simplification: We'll actually run the detection *inside* this component to ensure webcam sync,
  // but rate-limit it.
  
  // Actually, adhering to "GameEngine.ts" request, let's keep it simple:
  // This component just sets up the DOM. The logic runs in the GameEngine.
  // We attach the refs to the parent? No, standard React: pass refs down or expose data up.
  // Let's make this component responsible for *rendering* the stick figure when passed data,
  // and *capturing* the webcam.
  
  return (
    <div className="relative w-full h-full bg-slate-900 border-l border-slate-700 flex items-center justify-center overflow-hidden">
      {/* Hidden Video Input */}
      <video
        ref={videoRef}
        className="absolute opacity-0 pointer-events-none"
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
        playsInline
        muted
      />
      
      {/* Visual Canvas - Mirrored */}
      <canvas
        ref={canvasRef}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
        className="transform -scale-x-100 object-contain w-full h-full max-h-[80vh]"
      />
    </div>
  );
};

// We actually need to export a way to access the video element for the detector in the parent
export const useWebcamRef = () => useRef<HTMLVideoElement>(null);
export const useCanvasRef = () => useRef<HTMLCanvasElement>(null);