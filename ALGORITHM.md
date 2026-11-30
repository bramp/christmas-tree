# Algorithm Specification: Markerless LED-Only 3D Reconstruction

> **Purpose:** This document defines the mathematical and computer-vision pipeline for recovering 3D LED coordinates and 6-DoF camera poses from a moving handheld video. See [DESIGN.md](DESIGN.md) for software architecture and module contracts, and [TODO.md](TODO.md) for the implementation roadmap.

---

## Core Problem

Recover the 3D coordinates $\{X_j\}_{j=0}^{N-1}$ (with $N = 128$ LEDs) and the 6-DoF camera poses $\{R_i, t_i\}$ from a single moving handheld video, handling camera motion *during* flash cycles, branch occlusions, and false specular reflections on ornaments.

---

## Stage 1: Flash Protocol & Temporal Sync

Because the camera moves continuously during capture, a bare 7-bit binary code is fragile if a branch momentarily blocks an LED mid-cycle or if a pixel straddles a bit transition.

* **Encoding (12 frames per cycle):**
  * **Step `0` — `SYNC_ALL_ON`:** All 128 LEDs ON. Detects all currently visible LED centroids and marks cycle boundaries.
  * **Step `1` — `DARK_ALL_OFF`:** All 128 LEDs OFF. Captures ambient room light and static scene clutter for background subtraction.
  * **Steps `2..8` — 7 Data bits (Gray code):** Encodes `ledId` in `0..127` via $g = \text{id} \oplus (\text{id} \gg 1)$ so adjacent strand LEDs differ by only 1 bit.
  * **Steps `9..11` — 3 Error-detection bits (Hamming(10,7) / XOR parity subsets):** Detects and rejects single-bit flips caused by momentary branch occlusion or ornament glints instead of injecting corrupted IDs into the 3D solver.
* **Cadence:** Run the cycle continuously at **15–30 Hz** (e.g., 2 video frames per flash step at 60 fps) so one full 12-step decode takes ~0.4–0.8 seconds while walking slowly around the tree.

---

## Stage 2: Per-Cycle Blob Detection & Local Tracking

Because a handheld camera moves during a ~0.5-second cycle, an LED's pixel coordinates $(u, v)$ drift across the 12 frames of that cycle.

1. **Background Subtraction:** For each frame in the cycle, subtract the cycle's `DARK_ALL_OFF` luma buffer:
   $$\Delta I(u, v) = \max\bigl(0,\, I_{\text{step}}(u, v) - I_{\text{dark}}(u, v)\bigr)$$
2. **Connected Components & Sub-Pixel Centroids:** Threshold $\Delta I$, run 8-connected component labeling, filter out 1 px sensor noise or elongated glare streaks, and compute **intensity-weighted sub-pixel centroids** $(u, v)$ and peak brightness for every lit blob.
3. **Short-Window Tracking:** Initialize tracks from all blobs detected in Step `0` (`SYNC_ALL_ON`). Across Steps `2..11`, match each track to the nearest detected blob within a small search radius (e.g., `8–15 px`, optionally guided by median frame-to-frame translation of all visible blobs). If no blob is found within the radius, record bit `0` and propagate the track position.
4. **Decode & Reflection Handling:**
   * Decode each track's 10-bit sequence (7 Gray bits + 3 parity bits). Discard tracks that fail the parity check or have low SNR margin.
   * **Duplicate IDs (Specular Reflections):** If multiple tracks in the same cycle decode to the same `ledId` (one real LED and one mirrored bauble reflection), retain both as candidate observations weighted by intensity/circularity so Stage 3's RANSAC and robust loss can reject the ghost reflection geometrically.
5. **Output per Cycle (Keyframe $i$):** A set of observations $\{(j, u_{ij}, v_{ij}, w_{ij})\}$ mapping decoded `ledId` $j$ to its sub-pixel position at the cycle reference frame and confidence weight $w_{ij}$.

---

## Stage 3: Markerless Structure-from-Motion (SfM)

Treat each decoded flash cycle $i$ as a virtual **keyframe** with known 2D-to-ID correspondences:

1. **Two-View Bootstrap:**
   * Select two keyframes $(i_1, i_2)$ sharing $\ge 15$ common LEDs with a wide baseline (high median pixel parallax).
   * Estimate the **Essential Matrix** $E$ inside RANSAC using the normalized 8-point algorithm (with known camera intrinsics $K$), enforcing rank-2 singular values $(\sigma, \sigma, 0)$ via SVD.
   * Decompose $E$ into the 4 candidate relative poses $(R, t)$, pick the pose with the most triangulated points in front of both cameras (cheirality check), and refine initial 3D points via **Direct Linear Transform (DLT)** + Gauss-Newton reprojection polish.
2. **Incremental Registration (PnP):**
   * Repeatedly select the unregistered keyframe $i$ that observes the most already-triangulated 3D LEDs ($\ge 6$).
   * Estimate its camera pose $(R_i, t_i)$ using **PnP + RANSAC** (`solvePnPRansac`) followed by nonlinear pose refinement.
3. **Map Expansion (Triangulation):**
   * For any LED $j$ not yet in the 3D map that is observed in $\ge 2$ registered keyframes with sufficient viewing-ray parallax, triangulate $X_j$ via multi-view DLT and reject outliers with reprojection error $> 3.0\text{ px}$.
4. **Global Bundle Adjustment (BA):**
   * Run Levenberg-Marquardt Bundle Adjustment periodically (every 5 registered keyframes) and once after all keyframes are registered.
   * Parameterize camera rotations as 3-vector **axis-angle (Rodrigues)** and translations as 3-vectors (fixing $(R_0 = I, t_0 = 0)$ and one baseline scale coordinate to eliminate gauge freedom).
   * Jointly optimize all camera poses $\{R_i, t_i\}$ and 3D LED positions $\{X_j\}$ to minimize Huber-weighted 2D reprojection error:
     $$\min_{\{R_i, t_i\}, \{X_j\}} \sum_{i, j} v_{ij} \, \rho_{\text{Huber}}\!\left(\left\Vert x_{ij} - \pi(K, R_i, t_i, X_j) \right\Vert^2\right)$$
     where $\rho_{\text{Huber}}(\cdot)$ ($\delta \approx 2.0\text{ px}$) suppresses surviving ornament reflections and noisy centroids.

---

## Stage 4: Post-Processing & Normalization

* **Metric Scale & Up-Vector:** Monocular SfM recovers geometry up to an arbitrary similarity transform. Fix metric scale so the median 3D distance between consecutive strand LEDs (`id` and `id + 1`) equals the physical wire spacing (default `0.08m`), and align the vertical axis by fitting a cone/cylinder axis to the reconstructed point cloud (or using device gravity metadata when available).
* **Occlusion Completion:** For any `ledId` never observed in $\ge 2$ keyframes, interpolate its 3D coordinate using a **Catmull-Rom spline** through its nearest reconstructed neighbors along the LED strand.


