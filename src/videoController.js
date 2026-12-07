import * as THREE from 'three';

/**
 * Dedicated controller for the smartphone's live OLED screen VideoTexture.
 * Manages a single HTMLVideoElement, THREE.VideoTexture, poster fallback,
 * autoplay handling, and visibility-aware pause/resume without resetting timestamps.
 */
export class ScreenVideoController {
  constructor({
    videoSrc = '/videos/phone-screen-demo.mp4',
    posterSrc = '/videos/phone-screen-poster.jpg',
    displayAspect = 0.0671 / 0.1448, // Display_OLED_Panel physical X/Z ratio (~0.4634)
    videoAspect = 1080 / 2400,       // Source video 9:20 ratio (0.45)
    onAutoplayBlocked = null,
    onPlaybackResumed = null,
  } = {}) {
    this.videoSrc = videoSrc;
    this.posterSrc = posterSrc;
    this.displayAspect = displayAspect;
    this.videoAspect = videoAspect;
    this.onAutoplayBlocked = onAutoplayBlocked;
    this.onPlaybackResumed = onPlaybackResumed;

    this.video = null;
    this.texture = null;
    this.posterTexture = null;
    this.targetMaterial = null;

    this.isReady = false;
    this.hasFailed = false;
    this.wantsPlay = true;
    this.isPlaying = false;
    this.pausedTimestamp = 0;

    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    this._onUserUnlock = this._handleUserUnlock.bind(this);
  }

  /**
   * Configures UV cover mapping so 9:20 video fills the 0.4634 rounded OLED
   * without stretching or black borders. flipY = false matches glTF UV convention.
   */
  _configureTexture(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.flipY = false;

    if (this.displayAspect > this.videoAspect) {
      const vScale = this.videoAspect / this.displayAspect;
      tex.repeat.set(1, vScale);
      tex.offset.set(0, (1 - vScale) * 0.5);
    } else {
      const uScale = this.displayAspect / this.videoAspect;
      tex.repeat.set(uScale, 1);
      tex.offset.set((1 - uScale) * 0.5, 0);
    }
    tex.needsUpdate = true;
  }

  load() {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.src = this.videoSrc;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.preload = 'auto';
      video.crossOrigin = 'anonymous';
      this.video = video;

      const tex = new THREE.VideoTexture(video);
      this._configureTexture(tex);
      // Skip redundant 1080x2400 GPU texture uploads when video is paused
      tex.update = () => {
        if (!video.paused && video.readyState >= 2) {
          tex.needsUpdate = true;
        }
      };
      this.texture = tex;

      // Load poster fallback in parallel
      const texLoader = new THREE.TextureLoader();
      texLoader.load(
        this.posterSrc,
        (posterTex) => {
          this._configureTexture(posterTex);
          this.posterTexture = posterTex;
        },
        undefined,
        () => {}
      );

      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        this.isReady = ok;
        this.hasFailed = !ok;
        resolve(ok);
      };

      const onFrameReady = () => {
        if (video.readyState >= 2) {
          finish(true);
        }
      };

      video.addEventListener('loadeddata', onFrameReady, { once: true });
      video.addEventListener('canplay', onFrameReady, { once: true });
      video.addEventListener('error', () => {
        console.warn('Screen video failed to load; falling back to poster image.');
        this._applyPosterFallback();
        finish(false);
      }, { once: true });

      // Safety timeout so loading never hangs indefinitely on slow connections
      setTimeout(() => {
        if (!settled) {
          if (video.readyState >= 1) {
            finish(true);
          } else {
            this._applyPosterFallback();
            finish(false);
          }
        }
      }, 6000);

      document.addEventListener('visibilitychange', this._onVisibilityChange);
      video.load();
    });
  }

  /**
   * Attaches the VideoTexture exclusively to the existing OLED screen material.
   */
  attachToDisplayMesh(displayMesh) {
    if (!displayMesh || !displayMesh.material) return;
    const mat = displayMesh.material;
    const activeTex = this.hasFailed && this.posterTexture ? this.posterTexture : this.texture;

    mat.map = activeTex;
    mat.emissiveMap = activeTex;
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveIntensity = 0.92;
    mat.color = new THREE.Color(0x0c0c0c);
    mat.roughness = 0.78;
    mat.specularIntensity = 0.05;
    mat.metalness = 0.0;
    mat.needsUpdate = true;

    this.targetMaterial = mat;
  }

  _applyPosterFallback() {
    if (this.targetMaterial && this.posterTexture) {
      this.targetMaterial.map = this.posterTexture;
      this.targetMaterial.emissiveMap = this.posterTexture;
      this.targetMaterial.needsUpdate = true;
    }
  }

  async play() {
    this.wantsPlay = true;
    if (!this.video || this.hasFailed) return;
    try {
      if (this.pausedTimestamp > 0 && Math.abs(this.video.currentTime - this.pausedTimestamp) > 0.05) {
        this.video.currentTime = this.pausedTimestamp;
      }
      await this.video.play();
      this.isPlaying = true;
      if (this.onPlaybackResumed) this.onPlaybackResumed();
    } catch (err) {
      this.isPlaying = false;
      if (this.onAutoplayBlocked) this.onAutoplayBlocked();
      window.addEventListener('pointerdown', this._onUserUnlock, { once: true });
      window.addEventListener('keydown', this._onUserUnlock, { once: true });
    }
  }

  pause() {
    this.wantsPlay = false;
    if (!this.video || this.video.paused) return;
    this.pausedTimestamp = this.video.currentTime;
    this.video.pause();
    this.isPlaying = false;
  }

  resume() {
    if (!this.video || this.hasFailed) return;
    if (!this.video.paused) return;
    this.play();
  }

  _handleUserUnlock() {
    if (this.wantsPlay) {
      this.play();
    }
  }

  _handleVisibilityChange() {
    if (!this.video) return;
    if (document.hidden) {
      if (!this.video.paused) {
        this.pausedTimestamp = this.video.currentTime;
        this.video.pause();
        this.isPlaying = false;
      }
    } else if (this.wantsPlay) {
      this.play();
    }
  }

  dispose() {
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    window.removeEventListener('pointerdown', this._onUserUnlock);
    window.removeEventListener('keydown', this._onUserUnlock);
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
    }
    if (this.texture) this.texture.dispose();
    if (this.posterTexture) this.posterTexture.dispose();
  }
}
