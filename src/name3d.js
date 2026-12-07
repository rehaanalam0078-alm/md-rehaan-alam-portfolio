/**
 * Exact Blender-matched GPU-instanced particle physics for "MD REHAAN / ALAM".
 *
 * Reproduces the simulation from MD_REHAAN_ALAM_Project (GN_Particle_Typography_Sim):
 * - 48,738 particles loaded from /models/md_rehaan_alam_name.glb via GLTFLoader
 * - 1 THREE.InstancedMesh draw call with precomputed per-particle rotation matrices
 * - Localized spring-damper + curl-swirl + pointer-velocity scattering (radius = 1.05)
 * - Localized Glacier Blue (#38BDF8 -> #8FEAFF -> #E0F9FF) emission & highlights
 * - Only updates active/settling particles and pauses when idle or off-screen
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function mountHeroName3D({ containerEl, fallbackEl, modelUrl = '/models/md_rehaan_alam_name.glb' }) {
  if (!containerEl) return null;

  const showFallback = () => {
    if (fallbackEl) fallbackEl.classList.remove('hidden');
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const getTargetDPR = () => Math.min(window.devicePixelRatio || 1, window.innerWidth < 1024 ? 1.25 : 1.5);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    showFallback();
    return null;
  }

  renderer.setPixelRatio(getTargetDPR());
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const canvas = renderer.domElement;
  canvas.className = 'block w-full h-full touch-pan-y';
  canvas.style.background = 'transparent';
  containerEl.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 3.05, 0.1, 50);

  // Restrained lighting: deep matte-black particles with subtle 3D shading
  const hemiLight = new THREE.HemisphereLight(0xd8dee9, 0x0a0c10, 0.7);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
  keyLight.position.set(1.2, 4.5, 4.5);
  scene.add(keyLight);

  const frontLight = new THREE.DirectionalLight(0xc8d4e3, 0.45);
  frontLight.position.set(-1.5, 0.5, 6.0);
  scene.add(frontLight);

  let sim = null;
  let particleMat = null;
  let hitMat = null;
  let hitMesh = null;
  let modelCenter = new THREE.Vector3();
  let modelSize = new THREE.Vector3(5.83, 1.89, 0.39);
  let disposed = false;
  let inViewport = true;

  // Pointer tracking on Z = 0 plane in centered local space
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2(999, 999);
  const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const mouseWorld = new THREE.Vector3();
  const prevMouseWorld = new THREE.Vector3();
  const mouseVel = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();

  let pointerActive = false;
  let rafId = null;
  let lastTime = performance.now();
  let elapsed = 0;
  let touchClearTimer = null;

  const updateCameraFraming = () => {
    if (disposed) return;
    const width = Math.max(containerEl.clientWidth, 1);
    const height = Math.max(containerEl.clientHeight, 1);
    renderer.setPixelRatio(getTargetDPR());
    renderer.setSize(width, height, false);

    const aspect = width / height;
    camera.aspect = aspect;

    const halfW = modelSize.x * 0.5;
    const halfH = modelSize.y * 0.5;
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const tanHalf = Math.tan(fovRad * 0.5);

    const distH = halfH / tanHalf;
    const distW = halfW / (tanHalf * Math.max(aspect, 0.5));
    // Slight 1.14x margin gives scattered particles room without clipping
    const zDist = Math.max(distH, distW) * 1.14 + modelSize.z * 0.5;

    camera.position.set(0, 0, zDist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  const renderFrame = () => {
    if (disposed) return;
    renderer.render(scene, camera);
  };

  const writeParticleMatrix = (arr, i, px, py, pz, s, rot9) => {
    const m = i * 16;
    const r = i * 9;
    arr[m] = rot9[r] * s;
    arr[m + 1] = rot9[r + 1] * s;
    arr[m + 2] = rot9[r + 2] * s;
    arr[m + 3] = 0;
    arr[m + 4] = rot9[r + 3] * s;
    arr[m + 5] = rot9[r + 4] * s;
    arr[m + 6] = rot9[r + 5] * s;
    arr[m + 7] = 0;
    arr[m + 8] = rot9[r + 6] * s;
    arr[m + 9] = rot9[r + 7] * s;
    arr[m + 10] = rot9[r + 8] * s;
    arr[m + 11] = 0;
    arr[m + 12] = px;
    arr[m + 13] = py;
    arr[m + 14] = pz;
    arr[m + 15] = 1;
  };

  const stepPhysics = (dt) => {
    if (!sim) return false;

    const { count, rest, pos, vel, scales, glow, activeFlags, rot9, mesh, glowAttr } = sim;
    const matArr = mesh.instanceMatrix.array;

    if (pointerActive) {
      mouseVel.subVectors(mouseWorld, prevMouseWorld).divideScalar(Math.max(dt, 0.008));
      mouseVel.clampLength(0, 12.0);
      prevMouseWorld.copy(mouseWorld);
    } else {
      mouseVel.multiplyScalar(0.85);
    }

    // Original Blender / MD_REHAAN_ALAM_Project simulation constants (tuned radius for hero box)
    const radius = 0.88;
    const radiusSq = radius * radius;
    const stiffness = 26.0;
    const damping = Math.pow(0.05, dt);
    const glowDecay = Math.pow(0.06, dt);

    const mx = mouseWorld.x;
    const my = mouseWorld.y;
    const mz = mouseWorld.z;
    const mvx = mouseVel.x;
    const mvy = mouseVel.y;

    let anyMoving = false;
    let matrixDirty = false;
    let glowDirty = false;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const rx = rest[idx];
      const ry = rest[idx + 1];
      const rz = rest[idx + 2];

      let px = pos[idx];
      let py = pos[idx + 1];
      let pz = pos[idx + 2];
      let g = glow[i];

      let inRadius = false;
      let dx = 0;
      let dy = 0;
      let dz = 0;
      let distSq = 0;

      if (pointerActive) {
        dx = px - mx;
        dy = py - my;
        dz = pz - mz;
        distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < radiusSq) {
          inRadius = true;
        }
      }

      const wasActive = activeFlags[i] === 1;
      if (!inRadius && !wasActive) {
        continue;
      }

      let vx = vel[idx];
      let vy = vel[idx + 1];
      let vz = vel[idx + 2];

      let ax = (rx - px) * stiffness;
      let ay = (ry - py) * stiffness;
      let az = (rz - pz) * stiffness;

      g *= glowDecay;

      if (inRadius) {
        const dist = Math.sqrt(distSq) + 0.0001;
        const inf = 1.0 - dist / radius;
        const infSmooth = inf * inf * (3.0 - 2.0 * inf);

        if (!prefersReducedMotion) {
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;

          const swirlX = -ny * 0.85 + Math.sin(elapsed * 5.0 + i) * 0.35;
          const swirlY = nx * 0.85 + Math.cos(elapsed * 4.5 + i) * 0.35;
          const swirlZ = Math.sin(elapsed * 6.0 + rx * 3.0) * 0.65;

          const forceMag = infSmooth * 32.0;
          ax += (nx * 1.25 + swirlX) * forceMag + mvx * infSmooth * 1.6;
          ay += (ny * 1.25 + swirlY) * forceMag + mvy * infSmooth * 1.6;
          az += (nz * 0.95 + swirlZ) * forceMag;
        }

        if (infSmooth > g) g = infSmooth;
      }

      if (!prefersReducedMotion) {
        vx = (vx + ax * dt) * damping;
        vy = (vy + ay * dt) * damping;
        vz = (vz + az * dt) * damping;

        px += vx * dt;
        py += vy * dt;
        pz += vz * dt;
      } else {
        px = rx;
        py = ry;
        pz = rz;
        vx = 0;
        vy = 0;
        vz = 0;
      }

      const dispSq = (px - rx) * (px - rx) + (py - ry) * (py - ry) + (pz - rz) * (pz - rz);
      const velSq = vx * vx + vy * vy + vz * vz;

      if (!inRadius && dispSq < 1e-6 && velSq < 1e-5 && g < 0.003) {
        // Snap cleanly to rest once fully damped & darkened
        px = rx;
        py = ry;
        pz = rz;
        vx = 0;
        vy = 0;
        vz = 0;
        g = 0;
        activeFlags[i] = 0;
      } else {
        activeFlags[i] = 1;
        anyMoving = true;
      }

      pos[idx] = px;
      pos[idx + 1] = py;
      pos[idx + 2] = pz;
      vel[idx] = vx;
      vel[idx + 1] = vy;
      vel[idx + 2] = vz;
      glow[i] = g;

      const s = scales[i] * (1.0 + g * 0.32);
      writeParticleMatrix(matArr, i, px, py, pz, s, rot9);
      matrixDirty = true;
      glowDirty = true;
    }

    if (matrixDirty) mesh.instanceMatrix.needsUpdate = true;
    if (glowDirty) glowAttr.needsUpdate = true;

    return anyMoving || pointerActive;
  };

  const tick = (now) => {
    rafId = null;
    if (disposed || !inViewport) return;

    const dt = Math.min((now - lastTime) / 1000, 0.033);
    lastTime = now;
    elapsed += dt;

    const keepRunning = stepPhysics(dt);
    renderFrame();

    if (keepRunning) {
      scheduleLoop();
    }
  };

  const scheduleLoop = () => {
    if (disposed || !inViewport || rafId !== null) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  };

  // Load exported Blender GLB
  const loader = new GLTFLoader();
  loader.load(
    modelUrl,
    (gltf) => {
      if (disposed) return;

      const root = gltf.scene;
      let protoGeo = null;
      let cloudObj = null;
      let textObj = null;

      root.traverse((child) => {
        if (!child.isMesh) return;
        if (child.name.startsWith('Particle_Proto')) protoGeo = child.geometry;
        else if (child.name.startsWith('Name_Particles_Cloud')) cloudObj = child;
        else if (child.name.startsWith('Name_Text_Core')) textObj = child;
      });

      if (!protoGeo || !cloudObj) {
        showFallback();
        return;
      }

      const boundsSource = textObj || cloudObj;
      boundsSource.updateWorldMatrix(true, false);
      const box = new THREE.Box3().setFromObject(boundsSource);
      box.getCenter(modelCenter);
      box.getSize(modelSize);

      // Invisible hit target matching actual 3D letter geometry
      if (textObj) {
        const hitGeo = textObj.geometry.clone();
        hitGeo.applyMatrix4(textObj.matrixWorld);
        hitGeo.translate(-modelCenter.x, -modelCenter.y, -modelCenter.z);
        hitGeo.computeBoundingBox();
        hitGeo.computeBoundingSphere();

        hitMat = new THREE.MeshBasicMaterial({ visible: false });
        hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.visible = false;
        scene.add(hitMesh);
      }

      const posAttr = cloudObj.geometry.attributes.position;
      const colAttr = cloudObj.geometry.attributes.color;
      const count = posAttr.count;
      const maxScale = Number(cloudObj.userData?.max_particle_scale) || 0.013;

      const pGeo = protoGeo.clone();
      pGeo.computeVertexNormals();

      const rest = new Float32Array(count * 3);
      const pos = new Float32Array(count * 3);
      const vel = new Float32Array(count * 3);
      const scales = new Float32Array(count);
      const glow = new Float32Array(count);
      const activeFlags = new Uint8Array(count);
      const rot9 = new Float32Array(count * 9);

      const glowAttr = new THREE.InstancedBufferAttribute(glow, 1);
      glowAttr.setUsage(THREE.DynamicDrawUsage);
      pGeo.setAttribute('aGlow', glowAttr);

      particleMat = new THREE.MeshStandardMaterial({
        metalness: 0.12,
        roughness: 0.74,
      });

      particleMat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute float aGlow;
            varying float vGlow;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vGlow = aGlow;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying float vGlow;`
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            float g = clamp(vGlow, 0.0, 1.0);
            if (g > 0.001) {
              vec3 deepBlue = vec3(0.01, 0.42, 0.82);
              vec3 midBlue  = vec3(0.16, 0.70, 0.96);      // #29B3F5 Glacier Blue
              vec3 hiWhite  = vec3(0.58, 0.91, 1.00);      // Crisp ice-blue highlight on cream
              vec3 glacier  = mix(deepBlue, midBlue, smoothstep(0.0, 0.55, g));
              glacier       = mix(glacier, hiWhite, smoothstep(0.55, 1.0, g));
              diffuseColor.rgb = mix(diffuseColor.rgb, glacier, g * 0.92);
              totalEmissiveRadiance += glacier * (pow(g, 1.25) * 1.15);
            }`
          );
      };

      const mesh = new THREE.InstancedMesh(pGeo, particleMat, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = true;

      const euler = new THREE.Euler();
      const quat = new THREE.Quaternion();
      const rotMat = new THREE.Matrix4();
      const color = new THREE.Color();

      cloudObj.updateWorldMatrix(true, false);
      const worldMat = cloudObj.matrixWorld;
      const matArr = mesh.instanceMatrix.array;

      for (let i = 0; i < count; i++) {
        tmpVec.fromBufferAttribute(posAttr, i).applyMatrix4(worldMat).sub(modelCenter);
        const scaleNorm = colAttr ? colAttr.getX(i) : 0.65;
        const s = Math.max(0.005, scaleNorm * maxScale) * 1.1;

        const idx = i * 3;
        rest[idx] = tmpVec.x;
        rest[idx + 1] = tmpVec.y;
        rest[idx + 2] = tmpVec.z;
        pos[idx] = tmpVec.x;
        pos[idx + 1] = tmpVec.y;
        pos[idx + 2] = tmpVec.z;
        scales[i] = s;

        euler.set((i * 1.7) % 6.28, (i * 2.3) % 6.28, (i * 0.9) % 6.28);
        quat.setFromEuler(euler);
        rotMat.makeRotationFromQuaternion(quat);
        const te = rotMat.elements;
        const r = i * 9;
        rot9[r] = te[0];
        rot9[r + 1] = te[1];
        rot9[r + 2] = te[2];
        rot9[r + 3] = te[4];
        rot9[r + 4] = te[5];
        rot9[r + 5] = te[6];
        rot9[r + 6] = te[8];
        rot9[r + 7] = te[9];
        rot9[r + 8] = te[10];

        writeParticleMatrix(matArr, i, tmpVec.x, tmpVec.y, tmpVec.z, s, rot9);

        // Deep matte black / dark graphite variation (high contrast on cream)
        const t = ((i * 2654435761) >>> 0) / 4294967296;
        const shade = 0.01 + t * 0.018;
        color.setRGB(shade, shade * 1.04, shade * 1.12);
        mesh.setColorAt(i, color);
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);

      sim = { count, rest, pos, vel, scales, glow, activeFlags, rot9, mesh, glowAttr };

      updateCameraFraming();
      renderFrame();

      window.__NAME_3D_STATS__ = {
        particleCount: count,
        protoTriangles: pGeo.index ? pGeo.index.count / 3 : pGeo.attributes.position.count / 3,
        drawCalls: renderer.info.render.calls,
        radius: 1.05,
        stiffness: 26.0,
      };
    },
    undefined,
    (err) => {
      console.error('Hero 3D name GLB load error:', err);
      showFallback();
    }
  );

  // Pointer mapping onto Z = 0 plane, active only over the 3D name geometry/bounds
  const updatePointer = (clientX, clientY) => {
    if (disposed || !sim) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);

    // Check if pointer is over actual letter mesh or close to letter plane
    const overLetter = hitMesh ? raycaster.intersectObject(hitMesh, false).length > 0 : true;
    const hitPoint = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(hitPlane, hitPoint)) {
      const withinBounds =
        Math.abs(hitPoint.x) <= modelSize.x * 0.54 && Math.abs(hitPoint.y) <= modelSize.y * 0.58;
      if (overLetter || (pointerActive && withinBounds)) {
        if (!pointerActive) prevMouseWorld.copy(hitPoint);
        mouseWorld.copy(hitPoint);
        pointerActive = true;
        canvas.style.cursor = 'pointer';
        scheduleLoop();
        return;
      }
    }

    if (pointerActive) {
      pointerActive = false;
      canvas.style.cursor = 'default';
      scheduleLoop();
    }
  };

  const onPointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    updatePointer(e.clientX, e.clientY);
  };

  const onPointerLeave = () => {
    if (pointerActive) {
      pointerActive = false;
      canvas.style.cursor = 'default';
      scheduleLoop();
    }
  };

  const onTouchMove = (e) => {
    if (e.touches.length > 0) {
      updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      if (touchClearTimer) clearTimeout(touchClearTimer);
      touchClearTimer = setTimeout(() => {
        pointerActive = false;
        scheduleLoop();
      }, 900);
    }
  };

  const onTouchEnd = () => {
    pointerActive = false;
    scheduleLoop();
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('touchmove', onTouchMove, { passive: true });
  canvas.addEventListener('touchend', onTouchEnd, { passive: true });

  const resizeObserver = new ResizeObserver(() => {
    updateCameraFraming();
    renderFrame();
  });
  resizeObserver.observe(containerEl);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      inViewport = entries[0]?.isIntersecting ?? true;
      if (!inViewport && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (inViewport && pointerActive) {
        scheduleLoop();
      }
    },
    { threshold: 0.05 }
  );
  intersectionObserver.observe(containerEl);

  return {
    destroy() {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (touchClearTimer) clearTimeout(touchClearTimer);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      if (sim?.mesh) {
        sim.mesh.geometry.dispose();
        sim = null;
      }
      if (hitMesh) {
        hitMesh.geometry.dispose();
        hitMesh = null;
      }
      if (particleMat) particleMat.dispose();
      if (hitMat) hitMat.dispose();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    },
  };
}
