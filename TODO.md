# Christmas Tree 3D LED Mapper TODO

See [DESIGN.md](DESIGN.md) for system architecture and [ALGORITHM.md](ALGORITHM.md) for the mathematical and computer-vision specification.

## Phase 1: Project Bootstrap

Scaffold the repository following the standards in `/Users/bramp/personal/update` (`project-updater` + `js-updater`):

- [x] Initialize `package.json` (`"type": "module"`, Node `>=20`, scripts for `dev`, `build`, `preview`, `lint`, `typecheck`, `test`) and commit `package-lock.json`
- [x] Add strict TypeScript config (`tsconfig.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`)
- [x] Add Vite configuration (`vite.config.ts`) and root `index.html`
- [x] Add ESLint flat config (`eslint.config.js` with `@eslint/js` + `typescript-eslint`), Prettier config/ignore (`.prettierrc`, `.prettierignore`), and Vitest smoke test
- [x] Add uniform `Makefile` (`all`, `install`, `format`, `format-check`, `analyze`, `test`, `test-ci`, `fix`, `upgrade`, `check-upgrade`)
- [x] Add `.gitignore`, `.pre-commit-config.yaml`, `LICENSE`, and standardized `README.md`
- [x] Add hardened, SHA-pinned GitHub Actions workflows (`.github/workflows/test.yml`, `.github/workflows/deploy.yml`, `.github/workflows/dependabot-auto-merge.yml`) and `.github/dependabot.yml` (with Friday schedule, cooldowns, and minor/patch grouping)
- [x] Verify `make test-ci` and `npm run build` pass cleanly

## Phase 2: MVP — Interactive Virtual Christmas Tree

Build a standalone 3D virtual Christmas tree in the browser that the user can pan, orbit, and zoom around:

- [x] Implement Three.js viewport (`src/scene/viewer.ts`) with responsive canvas, `PerspectiveCamera`, lighting, and damped `OrbitControls` (orbit, pan, zoom)
- [x] Implement procedural Christmas tree (`src/scene/christmasTree.ts`) with recursive fractal pine branches (`InstancedMesh` woody stems + needle clusters) and toggleable simple foliage cone (`2.0m` height, `0.7m` radius)
- [x] Generate 128 addressable LEDs (`src/scene/christmasTree.ts`) wrapped along a noisy helix on the tree surface, storing exact 3D coordinates (`Vec3`) and rendering emissive LED spheres with decorative color/twinkle animations
- [x] Add clean HUD control panel (`src/ui/controls.ts`) to toggle Fractal vs. Cone tree style, LEDs (`Twinkle` / `Steady` / `Off`), ornaments, star topper, LED wire, and auto-rotation
- [x] Wire up `src/main.ts` so opening the app launches the interactive 3D Christmas tree immediately

## Phase 3: Simulator Realism & Controls

Add visual realism and simulation controls to stress-test future CV/SfM stages:

- [x] Add reflective ornaments (`src/scene/ornaments.ts`) with metallic baubles and on-demand `CubeCamera` environment map updates when LED states change
- [ ] Add `EffectComposer` + `UnrealBloomPass` post-processing (`src/scene/viewer.ts`) to simulate LED glow and camera sensor saturation
- [ ] Add `lil-gui` control panel (`src/ui/controls.ts`) to toggle LED animation modes, branch density, ornament count/reflections, bloom strength/radius, and ambient light
- [ ] Add deterministic scripted camera walk mode (360° orbit + vertical sine wave + configurable Perlin handheld jitter) alongside interactive `OrbitControls`

## Phase 4: Core Contracts, Flash Protocol & `SimulatorFrameSource`

Connect the 3D simulator to the temporal coding protocol and frame extraction interface:

- [ ] Define core data contracts in `src/types/core.ts` (`Vec2`, `Vec3`, `Mat3`, `CameraIntrinsics`, `CameraPose`, `FramePacket`, `FrameSource`, `LedObservation`, `KeyframeObservations`, `ReconstructionResult`, `GroundTruth`)
- [ ] Implement 12-step flash protocol in `src/protocol/flashProtocol.ts` (`SYNC_ALL_ON`, `DARK_ALL_OFF`, 7-bit Gray code, 3 parity/Hamming check bits) with unit tests in Vitest covering single-bit error rejection
- [ ] Implement `SimulatorFrameSource` (`src/sources/simulatorSource.ts`) to drive the 3D tree LEDs with `FlashProtocol`, extract WebGL canvas pixels into `ImageData`, emit `FramePacket`s, and record `GroundTruth`

## Phase 5: Per-Cycle Blob Detection & Local Tracking

Detect and decode flashing LEDs from raw `FramePacket` streams without accessing 3D scene internals:

- [ ] Implement `src/cv/blobDetector.ts` (background subtraction against `DARK_ALL_OFF`, thresholding, 8-connected component labeling, size/elongation filtering, and intensity-weighted sub-pixel centroids) with unit tests on synthetic images
- [ ] Implement `src/cv/cycleTracker.ts` (initialize tracks on `SYNC_ALL_ON`, nearest-neighbor tracking across steps `2..11`, bit decoding via `flashProtocol`, duplicate-ID reflection retention, and `KeyframeObservations` output)
- [ ] Add 2D canvas debug overlay (`src/ui/debugOverlay.ts`) drawing detected blob centroids and decoded `ledId` labels live over captured frames

## Phase 6: Markerless 3D Reconstruction (SfM & Bundle Adjustment)

Recover 3D LED coordinates and 6-DoF camera trajectory purely from 2D `KeyframeObservations`:

- [ ] Implement multi-view geometry primitives in `src/sfm/geometry.ts` using `ml-matrix` (normalized 8-point `estimateEssentialMatrixRansac` with 4-pose cheirality check, `triangulatePointDLT` with Gauss-Newton refinement, and `solvePnPRansac`) with synthetic geometry unit tests
- [ ] Implement pure-TypeScript Levenberg-Marquardt Bundle Adjustment in `src/sfm/bundleAdjuster.ts` (Rodrigues axis-angle camera parameterization + Huber robust loss)
- [ ] Implement incremental SfM orchestrator in `src/sfm/pipeline.ts` (widest-baseline two-view bootstrap, incremental PnP + triangulation loop, periodic/final Bundle Adjustment, consecutive-LED scale normalization, and Catmull-Rom spline interpolation for occluded LEDs)

## Phase 7: 3D Visual Debugger & Ground-Truth Evaluator

Compare reconstructed 3D LED positions against simulator ground truth:

- [ ] Implement Umeyama / Procrustes similarity alignment (`src/sfm/alignment.ts`) and error metrics (RMSE, max error, % directly triangulated, % interpolated)
- [ ] Extend `src/ui/debugOverlay.ts` to render reconstructed 3D LED spheres colored by error (`< 1 cm` green, `1–3 cm` yellow, `> 3 cm` red), ground-truth error line segments, and wireframe camera frustums in the Three.js scene

## Phase 8: Real-World Camera Capture & Hardware Sync

Swap `SimulatorFrameSource` for a real camera and physical LED controller:

- [ ] Implement `CameraFrameSource` (`src/sources/cameraSource.ts`) using `navigator.mediaDevices.getUserMedia` with exposure/focus lock constraints and camera intrinsics configuration
- [ ] Add WebSocket / autonomous brightness-sync protocol for stepping an external microcontroller (ESP32 / WLED) through the 12-frame flash cycle
- [ ] Add JSON export (`[{ id, x, y, z }, ...]`) for importing recovered 3D coordinates into WLED, xLights, or custom shader animations
