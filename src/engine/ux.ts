import type { GameState } from './types';

/** True when starting a new run would discard meaningful progress. */
export function needsNewGameConfirm(state: GameState, canUndo: boolean): boolean {
  return state.score > 0 || canUndo;
}

/** Default ¾ camera yaw/pitch (degrees from front). */
export const DEFAULT_CAMERA_YAW_DEG = 22;
export const DEFAULT_CAMERA_PITCH_DEG = 17;
export const DEFAULT_CAMERA_DISTANCE = 10.5;

/** World-space camera position for the default ¾ view. */
export function defaultCameraPosition(
  yawDeg = DEFAULT_CAMERA_YAW_DEG,
  pitchDeg = DEFAULT_CAMERA_PITCH_DEG,
  distance = DEFAULT_CAMERA_DISTANCE,
): [number, number, number] {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  return [
    Math.sin(yaw) * Math.cos(pitch) * distance,
    Math.sin(pitch) * distance + 0.15,
    Math.cos(yaw) * Math.cos(pitch) * distance,
  ];
}
