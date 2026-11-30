export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Mat3 = number[]; // 9-element row-major 3x3 matrix

export interface CameraIntrinsics {
  width: number;
  height: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  k1?: number; // Optional radial distortion
  k2?: number;
}

export interface CameraPose {
  R: Mat3; // World-to-camera rotation (3x3)
  t: Vec3; // World-to-camera translation
}

export type FlashFrameType = 'SYNC_ALL_ON' | 'DARK_ALL_OFF' | 'DATA_BIT';

export interface FramePacket {
  frameIndex: number;
  cycleIndex: number;
  stepInCycle: number; // 0..11 within the current 12-frame flash cycle
  frameType: FlashFrameType;
  bitIndex?: number; // 0..9 if frameType === 'DATA_BIT' (7 Gray + 3 parity)
  imageData: ImageData;
  timestampMs: number;
}

export interface FrameSource {
  readonly intrinsics: CameraIntrinsics;
  start(): Promise<void>;
  stop(): void;
  /** Advances/captures the next synchronized frame */
  nextFrame(): Promise<FramePacket | null>;
}

export interface LedObservation {
  ledId: number; // 0..127
  u: number; // Sub-pixel X
  v: number; // Sub-pixel Y
  confidence: number; // 0..1 based on SNR and bit margin
  intensity: number; // Peak brightness (helps rank real vs. reflection)
}

export interface KeyframeObservations {
  cycleIndex: number;
  observations: LedObservation[];
}

export interface ReconstructionResult {
  ledPositions: Map<number, Vec3>; // ledId -> 3D point
  interpolatedIds: Set<number>; // LEDs recovered via spline interpolation
  cameraPoses: Map<number, CameraPose>; // cycleIndex -> pose
  meanReprojectionErrorPx: number;
}

export interface GroundTruth {
  ledPositions: Map<number, Vec3>;
  cameraPoses: Map<number, CameraPose>;
}
