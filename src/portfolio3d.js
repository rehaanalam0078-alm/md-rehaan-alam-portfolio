/**
 * High-performance, unclipped 3D Smartphone Stage for Editorial Developer Portfolio.
 * - Full-hero transparent WebGL canvas (no rectangular clipping boundary)
 * - Camera view-offset places the phone cleanly in the right 48% on desktop, centered on mobile
 * - Capped DPR (1.5 desktop / 1.25 mobile), lazy material cloning, demand-driven rendering,
 *   and throttled raycasting for smooth 60 FPS performance.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ScreenVideoController } from './videoController.js';
import { ScrollAnimationController } from './scrollController.js';

export function mountPortfolioPhone({
  viewportEl,
  sequenceEl,
  heroIntroEl,
  detailSlotEl,
  infoPanelEl,
  compCategoryEl,
  compNameEl,
  compDescEl,
  compSpecsEl,
  compCloseBtnEl,
  teardownStatusEl,
  teardownStageEl,
  teardownPctEl,
  reassembleBtnEl,
}) {
  if (!viewportEl) return null;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobileViewport = () => window.innerWidth < 1024;
  const getTargetDPR = () => Math.min(window.devicePixelRatio || 1, isMobileViewport() ? 1.25 : 1.5);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    viewportEl.innerHTML = `
      <div class="w-full h-full flex items-center justify-center p-8 text-center">
        <img src="/videos/phone-screen-poster.jpg" alt="Smartphone Display Preview" class="w-40 rounded-md shadow-md" />
      </div>
    `;
    return null;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.background = 'transparent';
  renderer.domElement.style.touchAction = 'pan-y';
  viewportEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const width = Math.max(300, viewportEl.clientWidth);
  const height = Math.max(420, viewportEl.clientHeight);
  const camera = new THREE.PerspectiveCamera(34, width / height, 0.005, 5.0);

  const DEFAULT_CAM_POS = new THREE.Vector3(0.0, 0.0, 0.339);
  const DEFAULT_CAM_TARGET = new THREE.Vector3(0.0, 0.0, 0.0);
  camera.position.copy(DEFAULT_CAM_POS);

  function applyCameraFraming(w, h) {
    const aspect = w / h;
    camera.aspect = aspect;
    // Preserve horizontal framing when side inspector narrows the viewport
    if (aspect < 0.92) {
      const targetTan = Math.tan(THREE.MathUtils.degToRad(34 * 0.5)) * 0.92;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(targetTan / Math.max(0.48, aspect)));
    } else {
      camera.fov = 34;
    }
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  renderer.setPixelRatio(getTargetDPR());
  renderer.setSize(width, height, false);
  applyCameraFraming(width, height);

  // LIGHT 07 — PMREM Studio Environment Lighting (IBL for metallic burgundy & internal parts)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.65;
  pmremGenerator.dispose();

  // Balanced 6-Directional Studio Rig (Lights 01–06)
  scene.add(new THREE.AmbientLight(0xf6f3eb, 0.35));

  const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.45); // Light 01: Primary Key (front-above)
  keyLight.position.set(0.35, 0.45, 0.40);
  scene.add(keyLight);

  const leftFill = new THREE.DirectionalLight(0xebeef5, 0.85); // Light 02: Left Fill
  leftFill.position.set(-0.45, 0.12, 0.25);
  scene.add(leftFill);

  const rightFill = new THREE.DirectionalLight(0xf5efe8, 0.95); // Light 03: Right Fill (MLB & right frame)
  rightFill.position.set(0.45, 0.12, 0.25);
  scene.add(rightFill);

  const rearRim = new THREE.DirectionalLight(0xffffff, 1.35); // Light 04: Rear Rim (burgundy back & plateau)
  rearRim.position.set(0.0, 0.25, -0.52);
  scene.add(rearRim);

  const topLight = new THREE.DirectionalLight(0xffffff, 0.85); // Light 05: Overhead Top
  topLight.position.set(0.0, 0.55, 0.05);
  scene.add(topLight);

  const lowerBounce = new THREE.DirectionalLight(0xf4efe6, 0.50); // Light 06: Lower Bounce
  lowerBounce.position.set(0.0, -0.45, 0.18);
  scene.add(lowerBounce);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !prefersReducedMotion;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minDistance = 0.08;
  controls.maxDistance = 0.65;
  controls.target.copy(DEFAULT_CAM_TARGET);

  let userHasOrbited = false;
  let needsRender = true;
  controls.addEventListener('start', () => {
    userHasOrbited = true;
    needsRender = true;
  });
  controls.addEventListener('change', () => {
    needsRender = true;
  });

  renderer.domElement.addEventListener(
    'wheel',
    (e) => {
      if (e.shiftKey || e.ctrlKey || e.altKey) {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.08 : 0.92;
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
        const len = THREE.MathUtils.clamp(offset.length(), controls.minDistance, controls.maxDistance);
        offset.setLength(len);
        camera.position.copy(controls.target).add(offset);
        needsRender = true;
      }
    },
    { passive: false }
  );

  const videoCtrl = new ScreenVideoController({
    videoSrc: '/videos/phone-screen-demo.mp4',
    posterSrc: '/videos/phone-screen-poster.jpg',
    displayAspect: 0.0671 / 0.1448,
    videoAspect: 1080 / 2400,
  });

  let phoneRoot = null;
  let masterNode = null;
  let displayMesh = null;
  let scrollCtrl = null;
  const manifestMap = new Map();
  let selectedMesh = null;
  let hoveredMesh = null;
  const clonedMaterials = new WeakMap();
  const originalEmissives = new WeakMap();
  let rafId = null;

  // Central Interaction State Machine: 'INITIAL' | 'COMPONENT_SELECTED' | 'SCROLLING' | 'RESETTING'
  let interactionState = 'INITIAL';
  let selectionScrollY = 0;
  let camTween = null;
  let hidePanelTimer = null;

  // FPS measurement
  let frameCount = 0;
  let fpsWindowStart = performance.now();
  let currentFps = 60;

  const STAGE_LABELS = [
    { at: 0.00, label: '00 // STANDBY · LIVE DISPLAY' },
    { at: 0.03, label: '01 // 30° PROFILE ROTATION' },
    { at: 0.18, label: '02 // CERAMIC REAR GLASS' },
    { at: 0.28, label: '03 // TRIPLE 48MP CAMERAS' },
    { at: 0.38, label: '04 // WIRELESS COIL & MAGNETS' },
    { at: 0.48, label: '05 // MULTILAYER OLED DISPLAY' },
    { at: 0.58, label: '06 // BATTERY & STEEL PLATE' },
    { at: 0.68, label: '07 // MAIN LOGIC BOARD' },
    { at: 0.78, label: '08 // A20 PRO PROCESSOR' },
    { at: 0.88, label: '09 // THERMAL, AUDIO & HAPTICS' },
    { at: 0.96, label: '10 // FULL EXPLODED ASSEMBLY' },
  ];

  function getStageLabel(p) {
    let out = STAGE_LABELS[0].label;
    for (const s of STAGE_LABELS) {
      if (p >= s.at) out = s.label;
    }
    return out;
  }

  function loadGLB(url) {
    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(url, resolve, undefined, reject);
    });
  }

  async function init() {
    try {
      const [manifestRes, gltf] = await Promise.all([
        fetch('/data/component_manifest.json'),
        loadGLB('/models/phone_exploded_web.glb'),
        videoCtrl.load(),
      ]);

      const manifestJson = await manifestRes.json();
      manifestJson.components.forEach((item) => {
        manifestMap.set(item.objectName, item);
      });

      phoneRoot = gltf.scene;
      scene.add(phoneRoot);

      masterNode = phoneRoot.getObjectByName('PHONE_ROOT_MASTER') || phoneRoot;
      displayMesh = phoneRoot.getObjectByName('Display_OLED_Panel');

      // Only tune protective front glass & display OLED; avoid cloning all 132 materials upfront
      const frontGlass = phoneRoot.getObjectByName('Display_Protective_Glass');
      if (frontGlass && frontGlass.material) {
        frontGlass.material = frontGlass.material.clone();
        frontGlass.material.transparent = true;
        frontGlass.material.opacity = 0.03;
        frontGlass.material.roughness = 0.015;
        frontGlass.material.specularIntensity = 0.12;
        frontGlass.material.depthWrite = false;
      }

      if (displayMesh && displayMesh.material) {
        displayMesh.material = displayMesh.material.clone();
        videoCtrl.attachToDisplayMesh(displayMesh);
      }

      const clip = THREE.AnimationClip.findByName(gltf.animations, 'ExplodedView') || gltf.animations[0];
      let mixer = null;
      let explodedAction = null;
      let clipDuration = 12.0;

      if (clip) {
        clipDuration = clip.duration;
        mixer = new THREE.AnimationMixer(phoneRoot);
        explodedAction = mixer.clipAction(clip);
        explodedAction.play();
        explodedAction.paused = true;
        explodedAction.time = 0;
        mixer.update(0);
      }

      scrollCtrl = new ScrollAnimationController({
        mixer,
        explodedAction,
        clipDuration,
        masterNode,
        videoController: videoCtrl,
        reducedMotion: prefersReducedMotion,
        onStateChange: ({ progress }) => {
          if (teardownPctEl) teardownPctEl.textContent = `${Math.round(progress * 100)}%`;
          if (teardownStageEl) teardownStageEl.textContent = getStageLabel(progress);
          if (teardownStatusEl) {
            teardownStatusEl.classList.toggle('opacity-100', progress > 0.02);
            teardownStatusEl.classList.toggle('opacity-70', progress <= 0.02);
          }
          // Camera position, target, FOV, and model scale remain 100% constant during scroll!
        },
      });

      // Guarantee initial frame is exact standby (progress = 0)
      scrollCtrl.setTargetProgress(0);
      scrollCtrl.smoothedProgress = 0;
      scrollCtrl.update();
      computeScrollProgress();

      if (scrollCtrl.targetProgress <= scrollCtrl.IDLE_THRESHOLD) {
        await videoCtrl.play();
      }
      needsRender = true;
    } catch (err) {
      console.error('3D Portfolio Init Error:', err);
    }
  }

  function computeScrollProgress() {
    if (!scrollCtrl) return;
    // Genuine user scroll while component details are open -> dismiss & restore hero intro
    if (interactionState === 'COMPONENT_SELECTED' && Math.abs(window.scrollY - selectionScrollY) > 6) {
      dismissToScroll();
    }
    if (!sequenceEl) {
      scrollCtrl.setTargetProgress(0);
      return;
    }
    const rect = sequenceEl.getBoundingClientRect();
    const stickyTop = isMobileViewport() ? 0 : 64;
    const scrollable = Math.max(1, sequenceEl.offsetHeight - (window.innerHeight - stickyTop));
    const scrolled = THREE.MathUtils.clamp(stickyTop - rect.top, 0, scrollable);
    const progress = THREE.MathUtils.clamp(scrolled / scrollable, 0, 1);
    scrollCtrl.setTargetProgress(progress);
    needsRender = true;
  }

  window.addEventListener('scroll', computeScrollProgress, { passive: true });

  // Raycasting (lazy material cloning + throttled pointermove)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };
  let lastMoveTime = 0;

  function ensureClonedMat(mesh) {
    if (!mesh || !mesh.material) return null;
    if (!clonedMaterials.has(mesh)) {
      const cloned = mesh.material.clone();
      if (cloned.emissive) {
        originalEmissives.set(mesh, {
          color: cloned.emissive.clone(),
          intensity: cloned.emissiveIntensity ?? 1.0,
        });
      }
      mesh.material = cloned;
      clonedMaterials.set(mesh, cloned);
    }
    return mesh.material;
  }

  function setMeshHighlight(mesh, hexColor, intensity) {
    if (!mesh || mesh === displayMesh) return;
    const mat = ensureClonedMat(mesh);
    if (!mat || !mat.emissive) return;
    mat.emissive.setHex(hexColor);
    mat.emissiveIntensity = intensity;
    needsRender = true;
  }

  function restoreMeshHighlight(mesh) {
    if (!mesh || mesh === displayMesh || !mesh.material || !mesh.material.emissive) return;
    const orig = originalEmissives.get(mesh);
    if (orig) {
      mesh.material.emissive.copy(orig.color);
      mesh.material.emissiveIntensity = orig.intensity;
      needsRender = true;
    }
  }

  function getPointerNDC(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  function resolveSelectableMesh(hitObj) {
    let cur = hitObj;
    while (cur && cur !== phoneRoot) {
      if (manifestMap.has(cur.name)) return cur;
      cur = cur.parent;
    }
    return hitObj;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!phoneRoot || e.pointerType === 'touch') return;
    const now = performance.now();
    if (now - lastMoveTime < 45) return;
    lastMoveTime = now;

    getPointerNDC(e.clientX, e.clientY);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(phoneRoot.children, true).filter((h) => h.object.visible);
    const hitMesh = hits.length > 0 ? hits[0].object : null;

    if (hoveredMesh && hoveredMesh !== selectedMesh && hoveredMesh !== hitMesh) {
      restoreMeshHighlight(hoveredMesh);
    }
    hoveredMesh = hitMesh;
    if (hoveredMesh && hoveredMesh !== selectedMesh) {
      setMeshHighlight(hoveredMesh, 0x777d60, 0.45);
    }
    renderer.domElement.style.cursor = hitMesh ? 'pointer' : 'grab';
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist > 8 || !phoneRoot) return;
    getPointerNDC(e.clientX, e.clientY);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(phoneRoot.children, true).filter((h) => h.object.visible);
    if (hits.length > 0) {
      selectMesh(hits[0].object);
    }
  });

  function startCameraTween(endPos, endTgt) {
    if (prefersReducedMotion) {
      camera.position.copy(endPos);
      controls.target.copy(endTgt);
      needsRender = true;
      return;
    }
    camTween = {
      startPos: camera.position.clone(),
      endPos: endPos.clone(),
      startTgt: controls.target.clone(),
      endTgt: endTgt.clone(),
      t: 0,
    };
    needsRender = true;
  }

  function focusOnComponent(targetObj) {
    if (!targetObj) return;
    const box = new THREE.Box3().setFromObject(targetObj);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.025);
    const dist = THREE.MathUtils.clamp(maxDim * 2.35, 0.115, 0.30);
    // Keep camera in front-3/4 hemisphere so it never passes through the phone geometry
    const dir = new THREE.Vector3(0.18, 0.08, 1.0).normalize();
    const endPos = center.clone().add(dir.multiplyScalar(dist));
    startCameraTween(endPos, center);
  }

  function showHeroIntro() {
    if (heroIntroEl) {
      heroIntroEl.classList.remove('hidden', 'opacity-0', 'scale-[0.96]', 'pointer-events-none');
      heroIntroEl.classList.add('opacity-100', 'scale-100');
    }
  }

  function hideHeroIntro() {
    if (heroIntroEl) {
      heroIntroEl.classList.add('hidden', 'opacity-0', 'scale-[0.96]', 'pointer-events-none');
      heroIntroEl.classList.remove('opacity-100', 'scale-100');
    }
  }

  function openDetailPanel() {
    if (hidePanelTimer) {
      clearTimeout(hidePanelTimer);
      hidePanelTimer = null;
    }
    if (detailSlotEl) detailSlotEl.classList.remove('pointer-events-none');
    if (infoPanelEl) {
      infoPanelEl.classList.remove('hidden');
      requestAnimationFrame(() => {
        infoPanelEl.classList.remove('opacity-0', 'scale-[0.94]', 'translate-y-3');
        infoPanelEl.classList.add('opacity-100', 'scale-100', 'translate-y-0');
      });
    }
  }

  function hideDetailPanel(immediate = false) {
    if (detailSlotEl) detailSlotEl.classList.add('pointer-events-none');
    if (!infoPanelEl) return;
    infoPanelEl.classList.remove('opacity-100', 'scale-100', 'translate-y-0');
    infoPanelEl.classList.add('opacity-0', 'scale-[0.94]', 'translate-y-3');
    if (immediate) {
      infoPanelEl.classList.add('hidden');
    } else {
      hidePanelTimer = setTimeout(() => {
        infoPanelEl.classList.add('hidden');
        hidePanelTimer = null;
      }, 240);
    }
  }

  function selectMesh(mesh) {
    if (selectedMesh) restoreMeshHighlight(selectedMesh);
    selectedMesh = mesh;
    setMeshHighlight(selectedMesh, 0x777d60, 0.72);

    const resolved = resolveSelectableMesh(mesh);
    const info = manifestMap.get(resolved.name) || manifestMap.get(mesh.name);

    interactionState = 'COMPONENT_SELECTED';
    selectionScrollY = window.scrollY;
    hideHeroIntro();
    openDetailPanel();

    if (info) {
      if (compCategoryEl) compCategoryEl.textContent = info.category;
      if (compNameEl) compNameEl.textContent = info.displayName;
      if (compDescEl) compDescEl.textContent = info.description;
      if (compSpecsEl) {
        compSpecsEl.textContent = `OBJECT: ${info.objectName} · ASSEMBLY: ${info.parentAssembly} · STAGE ${String(info.animationStage).padStart(2, '0')}`;
      }
    } else {
      if (compCategoryEl) compCategoryEl.textContent = 'INTERNAL COMPONENT';
      if (compNameEl) compNameEl.textContent = mesh.name.replace(/_/g, ' ');
      if (compDescEl) {
        compDescEl.textContent =
          'Illustrative internal sub-component of the conceptual smartphone teardown assembly.';
      }
      if (compSpecsEl) compSpecsEl.textContent = `OBJECT: ${mesh.name}`;
    }

    focusOnComponent(resolved || mesh);
  }

  function closeInfoPanel(immediate = false) {
    if (selectedMesh) {
      restoreMeshHighlight(selectedMesh);
      selectedMesh = null;
    }
    hideDetailPanel(immediate);
    showHeroIntro();
    interactionState = 'INITIAL';
    userHasOrbited = false;
    startCameraTween(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
  }

  function dismissToScroll() {
    if (selectedMesh) {
      restoreMeshHighlight(selectedMesh);
      selectedMesh = null;
    }
    hideDetailPanel(true);
    showHeroIntro();
    interactionState = 'SCROLLING';
    userHasOrbited = false;
    startCameraTween(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
  }

  if (compCloseBtnEl && infoPanelEl) {
    compCloseBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      closeInfoPanel(false);
    });
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && interactionState === 'COMPONENT_SELECTED') {
      closeInfoPanel(false);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  if (reassembleBtnEl) {
    reassembleBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      interactionState = 'RESETTING';
      if (selectedMesh) {
        restoreMeshHighlight(selectedMesh);
        selectedMesh = null;
      }
      hideDetailPanel(true);
      showHeroIntro();
      userHasOrbited = false;
      startCameraTween(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      interactionState = 'INITIAL';
    });
  }

  const ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const w = Math.max(300, Math.round(entry.contentRect.width));
      const h = Math.max(420, Math.round(entry.contentRect.height));
      renderer.setPixelRatio(getTargetDPR());
      renderer.setSize(w, h, false);
      applyCameraFraming(w, h);
      needsRender = true;
    }
  });
  ro.observe(viewportEl);

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (document.hidden) return;

    frameCount++;
    if (now - fpsWindowStart >= 1000) {
      currentFps = Math.round((frameCount * 1000) / (now - fpsWindowStart));
      frameCount = 0;
      fpsWindowStart = now;
    }

    let isAnimating = false;
    if (scrollCtrl) {
      const prev = scrollCtrl.smoothedProgress;
      scrollCtrl.update();
      if (Math.abs(scrollCtrl.smoothedProgress - prev) > 0.0001) {
        isAnimating = true;
      }
    }

    let isTweening = false;
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + 0.08);
      const ease = 1 - Math.pow(1 - camTween.t, 3);
      camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
      controls.target.lerpVectors(camTween.startTgt, camTween.endTgt, ease);
      isTweening = true;
      if (camTween.t >= 1) camTween = null;
    }

    const videoPlaying = Boolean(videoCtrl.video && !videoCtrl.video.paused && videoCtrl.video.readyState >= 2);
    const controlsMoved = controls.update();

    if (needsRender || isAnimating || isTweening || videoPlaying || controlsMoved) {
      renderer.render(scene, camera);
      needsRender = false;
    }

    window.__DEBUG_PHONE__ = {
      loaded: Boolean(phoneRoot),
      interactionState,
      progress: scrollCtrl ? scrollCtrl.smoothedProgress : 0,
      state: scrollCtrl ? scrollCtrl.state : 'LOADING',
      rotationYDeg: masterNode ? Number(THREE.MathUtils.radToDeg(masterNode.rotation.y).toFixed(2)) : 0,
      videoPaused: videoCtrl.video ? videoCtrl.video.paused : true,
      videoTime: videoCtrl.video ? Number(videoCtrl.video.currentTime.toFixed(3)) : 0,
      displayMeshName: displayMesh ? displayMesh.name : null,
      selectedComponent: selectedMesh ? selectedMesh.name : null,
      fps: currentFps,
      dpr: renderer.getPixelRatio(),
      camZ: Number(camera.position.z.toFixed(4)),
    };
  }

  init();
  rafId = requestAnimationFrame(animate);

  return {
    selectByName(name) {
      const obj = phoneRoot?.getObjectByName(name);
      if (obj) selectMesh(obj);
    },
    dismiss() {
      closeInfoPanel(true);
    },
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('scroll', computeScrollProgress);
      window.removeEventListener('keydown', onKeyDown);
      videoCtrl.dispose();
      envTex.dispose();
      renderer.dispose();
    },
  };
}
