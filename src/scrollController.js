import * as THREE from 'three';

/**
 * Central deterministic Scroll & Animation Controller.
 *
 * Timeline mapping:
 * - 0.00 .. 0.003 : Idle assembled hero state. Phone upright, straight-facing (0 deg), video playing.
 * - 0.003 .. 0.15 : Video paused immediately (frame preserved). Phone rotates smoothly 0 -> -30 deg around Y.
 *                   All components remain assembled.
 * - 0.15 .. 1.00  : Phone stays at -30 deg Y-rotation; ExplodedView GLB clip scrubs deterministically
 *                   from frame 35 (35/360) to frame 360 (end).
 * - Reverse scroll: Deterministically reverses disassembly, returns rotation to 0 deg, and resumes
 *                   video from its preserved timestamp when scroll returns to 0.
 */
export class ScrollAnimationController {
  constructor({
    mixer,
    explodedAction,
    clipDuration,
    masterNode,
    videoController,
    reducedMotion = false,
    onStateChange = null,
  }) {
    this.mixer = mixer;
    this.explodedAction = explodedAction;
    this.clipDuration = clipDuration;
    this.masterNode = masterNode;
    this.videoController = videoController;
    this.reducedMotion = reducedMotion;
    this.onStateChange = onStateChange;

    this.targetProgress = 0;
    this.smoothedProgress = 0;
    this.rotationProgress = 0;
    this.explodeProgress = 0;

    this.IDLE_THRESHOLD = 0.003;
    this.ROTATE_END = 0.15;
    this.GLB_DISASSEMBLY_START = 35 / 360; // Frame 35 is where disassembly starts in ExplodedView
    this.MAX_ROT_Y = -Math.PI / 6;         // -30 degrees left around vertical Y-axis

    this.state = 'IDLE'; // 'IDLE' | 'ROTATING' | 'EXPLODING' | 'EXPLODED'
    this._videoDebounceTimer = null;
  }

  setTargetProgress(progress) {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    this.targetProgress = clamped;

    // Immediate video pause on first scroll away from top
    if (clamped > this.IDLE_THRESHOLD) {
      if (this._videoDebounceTimer) {
        clearTimeout(this._videoDebounceTimer);
        this._videoDebounceTimer = null;
      }
      this.videoController.pause();
    } else {
      // Debounce resume slightly to avoid play/pause churn during rapid scroll
      if (!this._videoDebounceTimer) {
        this._videoDebounceTimer = setTimeout(() => {
          this._videoDebounceTimer = null;
          if (this.targetProgress <= this.IDLE_THRESHOLD && this.smoothedProgress <= 0.01) {
            this.videoController.resume();
          }
        }, 90);
      }
    }
  }

  _smoothstep(edge0, edge1, x) {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  update() {
    if (this.reducedMotion) {
      this.smoothedProgress = this.targetProgress;
    } else {
      this.smoothedProgress += (this.targetProgress - this.smoothedProgress) * 0.20;
      if (Math.abs(this.targetProgress - this.smoothedProgress) < 0.0002) {
        this.smoothedProgress = this.targetProgress;
      }
    }

    const p = this.smoothedProgress;

    // 1. Rotation progress (0..0.15 -> 0..1)
    this.rotationProgress = this._smoothstep(0, this.ROTATE_END, p);
    const targetRotY = this.MAX_ROT_Y * this.rotationProgress;

    // 2. Exploded disassembly progress (0.15..1.0 -> 0..1)
    this.explodeProgress = p <= this.ROTATE_END
      ? 0
      : THREE.MathUtils.clamp((p - this.ROTATE_END) / (1 - this.ROTATE_END), 0, 1);

    // 3. Scrub GLB ExplodedView deterministically (never accumulates)
    if (this.mixer && this.explodedAction) {
      const glbNorm = this.explodeProgress === 0
        ? 0
        : THREE.MathUtils.lerp(this.GLB_DISASSEMBLY_START, 0.999, this.explodeProgress);
      this.explodedAction.time = glbNorm * this.clipDuration;
      this.mixer.update(0);
    }

    // 4. Apply single coherent vertical Y-axis rotation (zero X/Z tilt)
    if (this.masterNode) {
      this.masterNode.rotation.set(0, targetRotY, 0);
    }

    // 5. Resume video only once fully reassembled at idle
    if (p <= this.IDLE_THRESHOLD && this.targetProgress <= this.IDLE_THRESHOLD) {
      if (this.videoController.video && this.videoController.video.paused && !this._videoDebounceTimer) {
        this.videoController.resume();
      }
    }

    // 6. State classification
    let nextState = 'IDLE';
    if (p > 0.96) nextState = 'EXPLODED';
    else if (p > this.ROTATE_END) nextState = 'EXPLODING';
    else if (p > this.IDLE_THRESHOLD) nextState = 'ROTATING';

    if (nextState !== this.state) {
      this.state = nextState;
    }

    if (this.onStateChange) {
      this.onStateChange({
        progress: p,
        rotationProgress: this.rotationProgress,
        explodeProgress: this.explodeProgress,
        state: this.state,
      });
    }
  }
}
