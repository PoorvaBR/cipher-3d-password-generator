import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CryptexSceneController } from '../three/cryptexScene';

export interface CryptexViewportHandle {
  syncPassword: (password: string, pool: string, animateSpin: boolean) => void;
  updateSingleChar: (index: number, newChar: string, pool: string) => void;
  triggerCopyAnimation: () => void;
  resetCamera: () => void;
}

interface CryptexViewportProps {
  isDark: boolean;
  initialPassword: string;
  initialPool: string;
  onRingClick: (index: number) => void;
  onCrankClick: () => void;
  onRingLock: (index: number, total: number) => void;
}

export const CryptexViewport = forwardRef<CryptexViewportHandle, CryptexViewportProps>(
  function CryptexViewport(
    { isDark, initialPassword, initialPool, onRingClick, onCrankClick, onRingLock },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const controllerRef = useRef<CryptexSceneController | null>(null);
    const [contextFailed, setContextFailed] = useState(false);

    // Keep latest callbacks in refs so React updates never rebuild WebGL
    const callbacksRef = useRef({ onRingClick, onCrankClick, onRingLock });
    callbacksRef.current = { onRingClick, onCrankClick, onRingLock };

    const initialRef = useRef({ isDark, initialPassword, initialPool });

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let controller: CryptexSceneController | null = null;
      try {
        controller = new CryptexSceneController(
          container,
          initialRef.current.isDark,
          initialRef.current.initialPassword,
          initialRef.current.initialPool,
          {
            onRingClick: (idx) => callbacksRef.current.onRingClick(idx),
            onCrankClick: () => callbacksRef.current.onCrankClick(),
            onRingLock: (idx, total) => callbacksRef.current.onRingLock(idx, total),
            onContextLost: () => setContextFailed(true),
          },
        );
        controllerRef.current = controller;
      } catch {
        setContextFailed(true);
      }

      return () => {
        controller?.dispose();
        controllerRef.current = null;
      };
    }, []);

    useEffect(() => {
      controllerRef.current?.setDarkMode(isDark);
    }, [isDark]);

    useImperativeHandle(ref, () => ({
      syncPassword: (password, pool, animateSpin) => {
        controllerRef.current?.syncPassword(password, pool, animateSpin);
      },
      updateSingleChar: (index, newChar, pool) => {
        controllerRef.current?.updateSingleChar(index, newChar, pool);
      },
      triggerCopyAnimation: () => {
        controllerRef.current?.triggerCopyAnimation();
      },
      resetCamera: () => {
        controllerRef.current?.resetCamera();
      },
    }));

    return (
      <div className="relative h-full w-full overflow-hidden">
        <div
          ref={mountRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D mechanical password cryptex. Drag to orbit, click any ring to re-roll its character, or click the side crank to generate a new password."
        />
        {contextFailed && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-600 dark:bg-[#0c0f15] dark:text-slate-400">
            <div className="text-center px-6">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                3D Preview Unavailable
              </p>
              <p className="mt-1 text-sm">
                WebGL is disabled in this browser. All password generation controls remain fully active below.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  },
);
