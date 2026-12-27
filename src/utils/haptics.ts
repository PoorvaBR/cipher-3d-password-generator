/**
 * Tactile haptic feedback wrapper using navigator.vibrate where supported.
 */

export type HapticPattern =
  | 'tap'
  | 'toggleOn'
  | 'toggleOff'
  | 'tick'
  | 'generate'
  | 'ringStop'
  | 'copy'
  | 'blocked';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  toggleOn: [8, 22, 12],
  toggleOff: 12,
  tick: 5,
  generate: [18, 26, 12],
  ringStop: 4,
  copy: [14, 34, 24],
  blocked: [28, 36, 28],
};

let hapticsEnabled = true;
let lastTickMs = 0;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

export function triggerHaptic(pattern: HapticPattern): void {
  if (!hapticsEnabled) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }

  if (pattern === 'tick') {
    const now = performance.now();
    if (now - lastTickMs < 28) return;
    lastTickMs = now;
  }

  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Ignore vibration permission/unsupported errors gracefully
  }
}
