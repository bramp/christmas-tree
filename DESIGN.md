# Architecture Design Document: 3D Christmas Tree Simulator & LED Mapper

> **Purpose:** This document defines the software architecture, module boundaries, and TypeScript interfaces for the browser-based 3D Christmas tree simulator and on-device 3D LED mapping system. See [ALGORITHM.md](ALGORITHM.md) for the mathematical and computer-vision specification, and [TODO.md](TODO.md) for the implementation task list.

---

## 0. Tech Stack & Core Architectural Decisions

* **Language & Build:** TypeScript (strict ESM, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`), Vite, HTML5 Canvas.
* **Quality & Tooling:** Uniform `Makefile` interface (`all`, `install`, `format`, `format-check`, `analyze`, `test`, `test-ci`, `fix`, `upgrade`), ESLint flat config, Prettier, Vitest, and SHA-pinned GitHub Actions (`test.yml`, `deploy.yml`, `dependabot-auto-merge.yml`).
* **3D Viewport & Simulation:** `three` (`OrbitControls`, `EffectComposer`, `UnrealBloomPass`, `CubeCamera`).
* **Linear Algebra & Optimization (Later Phases):** `ml-matrix` (SVD, eigendecomposition, matrix inversion) + custom pure-TypeScript Levenberg-Marquardt solver.
  * *Why pure TypeScript over OpenCV.js?* For 128 LEDs and 30–60 keyframes, pure TypeScript runs in milliseconds on-device, avoids multi-megabyte WASM bundles, and eliminates manual C++ memory management (`.delete()`) bugs.
* **UI Controls:** `lil-gui` for toggling tree appearance, simulation realism knobs, and stepping through reconstruction stages.
* **Core Invariant:**
  1. The **3D Christmas Tree Scene (`src/scene/`)** works standalone as an interactive virtual tree that a user can pan, zoom, and orbit around in the browser.
  2. The **CV & SfM modules (`src/cv/`, `src/sfm/`)** never import `three` or access ground-truth simulation coordinates—they consume only raw `ImageData`, `CameraIntrinsics`, and flash-cycle metadata via `FrameSource`.

---

## 1. Repository Structure & Core Data Contracts

```text
src/
├── types/
│   └── core.ts              # Shared interfaces (Vec3, FrameSource, Observations, Pose, etc.)
├── scene/
│   ├── christmasTree.ts     # Procedural 3D tree, branches, star/trunk, and 128 LED strand
│   ├── ornaments.ts         # Reflective baubles with on-demand CubeCamera updates
│   └── viewer.ts            # Three.js renderer, camera, OrbitControls, post-processing
├── protocol/
│   └── flashProtocol.ts     # 12-step Gray code + parity/Hamming encoder & decoder
├── sources/
│   ├── simulatorSource.ts   # Wraps viewer/scene into a FrameSource + GroundTruth exporter
│   └── cameraSource.ts      # getUserMedia + WebSocket/BLE hardware sync
├── cv/
│   ├── blobDetector.ts      # Background subtraction + sub-pixel centroid detection
│   └── cycleTracker.ts      # Short-window tracking across a flash cycle + bit decoding
├── sfm/
│   ├── geometry.ts          # Normalized 8-point Essential Matrix, DLT triangulation, PnP
│   ├── bundleAdjuster.ts    # Levenberg-Marquardt with Huber robust loss
│   ├── pipeline.ts          # Incremental SfM orchestrator + Catmull-Rom spline interpolation
│   └── alignment.ts         # Umeyama/Procrustes alignment (for simulator evaluation)
├── ui/
│   ├── controls.ts          # lil-gui panel for tree & simulation parameters
│   └── debugOverlay.ts      # 2D blob overlay & 3D reconstructed points/frustums/error vectors
└── main.ts                  # Application entry point
```

### Core TypeScript Interfaces (`src/types/core.ts`)

```ts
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
  stepInCycle: number;      // 0..11 within the current 12-frame flash cycle
  frameType: FlashFrameType;
  bitIndex?: number;        // 0..9 if frameType === 'DATA_BIT' (7 Gray + 3 parity)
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
  ledId: number;            // 0..127
  u: number;                // Sub-pixel X
  v: number;                // Sub-pixel Y
  confidence: number;       // 0..1 based on SNR and bit margin
  intensity: number;        // Peak brightness (helps rank real vs. reflection)
}

export interface KeyframeObservations {
  cycleIndex: number;
  observations: LedObservation[];
}

export interface ReconstructionResult {
  ledPositions: Map<number, Vec3>; // ledId -> 3D point
  interpolatedIds: Set<number>;    // LEDs recovered via spline interpolation
  cameraPoses: Map<number, CameraPose>; // cycleIndex -> pose
  meanReprojectionErrorPx: number;
}

export interface GroundTruth {
  ledPositions: Map<number, Vec3>;
  cameraPoses: Map<number, CameraPose>;
}
```

---

## 2. Module Specifications

### 2.1 Interactive 3D Christmas Tree (`src/scene/`)

* **Procedural Tree & Branches (`christmasTree.ts`):**
  * Trunk cylinder and base foliage cone (height `2.0m`, radius `0.7m`) with dark green matte material.
  * 30–50 randomized branch cylinders/cones protruding from the trunk to give depth and create realistic partial occlusions.
  * **128 Addressable LEDs:** Placed along a noisy helix wrapping the tree surface (exact `Vec3` coordinates stored for `GroundTruth`). Rendered as small emissive spheres whose color/visibility can be driven either by decorative animation patterns (MVP) or by `FlashProtocol` during calibration.
* **Interactive Viewport (`viewer.ts`):**
  * Responsive WebGL canvas with `PerspectiveCamera` and `OrbitControls` (damping enabled) so the user can smoothly pan, zoom, and orbit around the virtual tree.
* **Reflective Ornaments (`ornaments.ts`):**
  * 10–15 mirrored baubles (`radius: 0.04m–0.07m`, `MeshStandardMaterial({ metalness: 1.0, roughness: 0.05 })`).
  * Optional `THREE.WebGLCubeRenderTarget(64)` + `THREE.CubeCamera` per ornament to produce realistic specular LED glints.
  * **Performance rule:** Only call `cubeCamera.update(renderer, scene)` when the LED state changes, hiding the ornament itself during its own cubemap update.
* **Post-Processing & Camera Motion (`viewer.ts`, `controls.ts`):**
  * `UnrealBloomPass` (toggleable strength/radius) to simulate LED glow and camera sensor saturation.
  * Configurable ambient lighting and additive sensor noise.
  * **Scripted Walk Mode:** Deterministic 360° orbit with vertical sine wave and optional Perlin handheld jitter for repeatable SfM regression tests.

### 2.2 Flash Protocol & Simulator Frame Source (`src/protocol/`, `src/sources/simulatorSource.ts`)

* **Flash Protocol (`flashProtocol.ts`):**
  * Pure functions encoding/decoding the 12-step cycle defined in [ALGORITHM.md](ALGORITHM.md):
    * `isLedOn(ledId: number, stepInCycle: number): boolean`
    * `decodeBits(bits: readonly number[]): { ledId: number; valid: boolean }`
* **Simulator Frame Source (`simulatorSource.ts`):**
  * Steps the 3D scene through the flash protocol + scripted camera trajectory, extracts WebGL canvas pixels into `ImageData`, and yields `FramePacket`s alongside `GroundTruth`.

### 2.3 Per-Cycle Blob Detection & Tracking (`src/cv/`)

* **Blob Detector (`blobDetector.ts`):**
  * Subtracts the cycle's `DARK_ALL_OFF` frame luma, thresholds, runs 8-connected component labeling, filters out noise/elongated streaks, and computes intensity-weighted sub-pixel centroids $(u, v)$.
* **Short-Window Cycle Tracker (`cycleTracker.ts`):**
  * Initializes tracks at Step `0` (`SYNC_ALL_ON`), associates blobs across Steps `2..11` within a local search radius, decodes the 10-bit code via `flashProtocol`, retains duplicate-ID reflection candidates for geometric pruning, and outputs `KeyframeObservations`.

### 2.4 Markerless SfM & Bundle Adjustment (`src/sfm/`)

* **Multi-View Geometry (`geometry.ts`):**
  * `estimateEssentialMatrixRansac`: Normalized 8-point algorithm in RANSAC using `ml-matrix` SVD + 4-pose cheirality check.
  * `triangulatePointDLT`: Multi-view Direct Linear Transform + 3–5 Gauss-Newton reprojection polish iterations.
  * `solvePnPRansac`: Camera pose registration from $\ge 6$ 2D–3D correspondences.
* **Bundle Adjustment (`bundleAdjuster.ts`):**
  * Pure-TypeScript Levenberg-Marquardt solver parameterizing cameras via 6-DoF (Rodrigues axis-angle + translation) and LEDs via 3D $(X, Y, Z)$ under a Huber robust loss ($\delta \approx 2.0\text{ px}$).
* **Incremental Pipeline (`pipeline.ts`):**
  * Two-view bootstrap ($\ge 15$ shared LEDs with widest baseline), incremental PnP + triangulation loop, periodic and final Bundle Adjustment, strand-spacing scale normalization (`0.08m`), and Catmull-Rom spline interpolation for occluded LEDs.

### 2.5 Visual Debugger & Real-World Capture (`src/sfm/alignment.ts`, `src/ui/debugOverlay.ts`, `src/sources/cameraSource.ts`)

* **Umeyama Alignment (`alignment.ts`):**
  * Aligns reconstructed `ledPositions` to `GroundTruth.ledPositions` via similarity transform $(s, R, t)$ and computes RMSE / max error metrics.
* **Debug Overlay (`debugOverlay.ts`):**
  * 2D overlay drawing detected blob circles and decoded `ledId` labels.
  * 3D overlay rendering reconstructed LED spheres colored by error (`< 1 cm` green, `1–3 cm` yellow, `> 3 cm` red), ground-truth error vectors, and wireframe camera frustums.
* **Real-World Camera Source (`cameraSource.ts`):**
  * `getUserMedia` rear camera stream, WebSocket/autonomous sync with microcontroller (ESP32/WLED), and JSON coordinate export (`[{ id, x, y, z }, ...]`).
