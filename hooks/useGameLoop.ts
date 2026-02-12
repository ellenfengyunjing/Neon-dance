import { useEffect, useRef } from 'react';
import { FPS_LIMIT } from '../constants';

export const useGameLoop = (
  callback: (deltaTime: number) => void,
  isActive: boolean
) => {
  const requestRef = useRef<number | undefined>(undefined);
  const previousTimeRef = useRef<number | undefined>(undefined);
  const lastFrameTimeRef = useRef<number>(0);
  const interval = 1000 / FPS_LIMIT;

  const animate = (time: number) => {
    if (previousTimeRef.current !== undefined) {
      const deltaTime = time - previousTimeRef.current;
      const elapsed = time - lastFrameTimeRef.current;

      if (elapsed > interval) {
        lastFrameTimeRef.current = time - (elapsed % interval);
        callback(deltaTime);
      }
    } else {
      lastFrameTimeRef.current = time;
    }

    previousTimeRef.current = time;
    requestRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => {
    if (isActive) {
      requestRef.current = requestAnimationFrame(animate);
    } else {
      if (requestRef.current !== undefined) {
        cancelAnimationFrame(requestRef.current);
      }
      previousTimeRef.current = undefined;
    }

    return () => {
      if (requestRef.current !== undefined) {
        cancelAnimationFrame(requestRef.current);
      }
    };
  }, [isActive, callback]); // dependencies
};