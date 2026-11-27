/**
 * Lazy-loaded 3D storybook diorama background exposed as window.SketchScene3D.
 * Renders generated backdrop art on a gently curved cyclorama with layered
 * paper-doodle cutouts, soft drifting particles, and pointer/tilt parallax.
 * Fails soft to a flat image/gradient when WebGL is unavailable.
 */
(function (global) {
  const VENDOR_THREE_URL = "/vendor/three.module.min.js";

  let threePromise = null;
  let active = null;
  let mountSeq = 0;

  function loadThree() {
    if (!threePromise) {
      threePromise = import(VENDOR_THREE_URL).catch(() => {
        threePromise = null;
        return null;
      });
    }
    return threePromise;
  }

  function normalizePalette(raw) {
    const p = raw && typeof raw === "object" ? raw : {};
    return {
      bg: typeof p.bg === "string" && p.bg ? p.bg : "#ece6f7",
      surface: typeof p.surface === "string" && p.surface ? p.surface : "#dfd6f0",
      accent: typeof p.accent === "string" && p.accent ? p.accent : "#9a86c8",
      ink: typeof p.ink === "string" && p.ink ? p.ink : "#362757"
    };
  }

  function isMobileViewport() {
    try {
      return (
        global.innerWidth <= 768 ||
        Boolean(global.matchMedia && global.matchMedia("(pointer: coarse)").matches)
      );
    } catch {
      return false;
    }
  }

  function prefersReducedMotion() {
    try {
      return Boolean(
        global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch {
      return false;
    }
  }

  function hasWebGL() {
    try {
      const c = document.createElement("canvas");
      const gl =
        c.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
        c.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
        c.getContext("experimental-webgl");
      if (!gl) return false;
      const ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
      return true;
    } catch {
      return false;
    }
  }

  function resolveImageSource(image) {
    if (!image) return null;
    if (typeof image === "string") return image;
    if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement) {
      return image.currentSrc || image.src || null;
    }
    if (typeof HTMLCanvasElement !== "undefined" && image instanceof HTMLCanvasElement) {
      return image;
    }
    return null;
  }

  function makeGradientCanvas(palette) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 288;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, palette.bg);
    grad.addColorStop(0.62, palette.surface);
    grad.addColorStop(1, palette.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    const glow = ctx.createRadialGradient(
      c.width * 0.5,
      c.height * 0.45,
      20,
      c.width * 0.5,
      c.height * 0.45,
      c.width * 0.56
    );
    glow.addColorStop(0, "rgba(255,255,255,0.34)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function makeParticleSpriteCanvas() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    g.addColorStop(0.45, "rgba(255, 255, 255, 0.45)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return c;
  }

  function createPaperShape(THREE, kind) {
    const shape = new THREE.Shape();
    if (kind === "star") {
      const spikes = 5;
      const outer = 0.42;
      const inner = 0.2;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
    } else if (kind === "cloud") {
      shape.moveTo(-0.55, -0.15);
      shape.quadraticCurveTo(-0.72, -0.12, -0.68, 0.08);
      shape.quadraticCurveTo(-0.62, 0.3, -0.34, 0.26);
      shape.quadraticCurveTo(-0.18, 0.48, 0.1, 0.4);
      shape.quadraticCurveTo(0.36, 0.46, 0.46, 0.22);
      shape.quadraticCurveTo(0.74, 0.2, 0.68, -0.02);
      shape.quadraticCurveTo(0.65, -0.18, 0.46, -0.18);
      shape.lineTo(-0.55, -0.15);
    } else if (kind === "diamond") {
      shape.moveTo(0, 0.42);
      shape.lineTo(0.28, 0);
      shape.lineTo(0, -0.42);
      shape.lineTo(-0.28, 0);
      shape.closePath();
    } else {
      // Soft rounded paper hill / pebble
      shape.absellipse(0, 0, 0.44, 0.28, 0, Math.PI * 2, false, 0);
    }
    const extrudeOpts = {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 10
    };
    return new THREE.ExtrudeGeometry(shape, extrudeOpts);
  }

  function createCurvedBackdropGeometry(THREE) {
    const geom = new THREE.PlaneGeometry(18.5, 10.6, 28, 12);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / 9.25;
      const ny = y / 5.3;
      // Gentle concave storybook cyclorama curve
      const zCurve = (nx * nx * 1.45) + (ny * ny * 0.28);
      pos.setZ(i, zCurve);
    }
    geom.computeVertexNormals();
    return geom;
  }

  function ensureLayerContainer(el, palette) {
    const layer = document.createElement("div");
    layer.className = "sketch-scene3d-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "overflow:hidden",
      "pointer-events:none",
      "z-index:0",
      `background:linear-gradient(180deg, ${palette.bg} 0%, ${palette.surface} 65%, ${palette.bg} 100%)`
    ].join(";");
    el.prepend(layer);
    return layer;
  }

  function mountFlatFallback(el, { image, palette }) {
    const layer = ensureLayerContainer(el, palette);
    const imgEl = document.createElement("img");
    imgEl.alt = "";
    imgEl.decoding = "async";
    imgEl.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "object-fit:cover",
      "opacity:0",
      "transition:opacity 450ms ease",
      "pointer-events:none"
    ].join(";");
    layer.appendChild(imgEl);

    const applyImage = nextImg => {
      const src = resolveImageSource(nextImg);
      if (!src) {
        imgEl.style.opacity = "0";
        return;
      }
      if (typeof src === "string") {
        imgEl.src = src;
        imgEl.style.opacity = "0.92";
      } else if (typeof src.toDataURL === "function") {
        try {
          imgEl.src = src.toDataURL("image/jpeg", 0.85);
          imgEl.style.opacity = "0.92";
        } catch {
          imgEl.style.opacity = "0";
        }
      }
    };

    applyImage(image);

    return {
      el,
      mode: "flat",
      layer,
      update({ image: nextImage, palette: nextPalette }) {
        if (nextPalette) {
          const p = normalizePalette(nextPalette);
          layer.style.background = `linear-gradient(180deg, ${p.bg} 0%, ${p.surface} 65%, ${p.bg} 100%)`;
        }
        if (nextImage !== undefined) {
          applyImage(nextImage);
        }
      },
      destroy() {
        layer.remove();
      }
    };
  }

  function mountWebGLDiorama(THREE, el, { image, palette }) {
    const layer = ensureLayerContainer(el, palette);
    const mobile = isMobileViewport();
    const reduced = prefersReducedMotion();

    const renderer = new THREE.WebGLRenderer({
      antialias: !mobile,
      alpha: true,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.cssText =
      "display:block;width:100%;height:100%;pointer-events:none;";
    layer.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 40);
    camera.position.set(0, 0, 7.6);
    camera.lookAt(0, 0, -2.5);

    const disposables = [];

    // Bright, airy studio lighting so paper cutouts stay luminous and pastel (never muddy grey)
    const ambient = new THREE.AmbientLight(0xffffff, 1.55);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xfffdf8, new THREE.Color(palette.surface), 0.95);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfffaf0, 0.85);
    dir.position.set(-3, 5, 10);
    scene.add(dir);

    // 1. Gently curved painted backdrop cyclorama
    const backdropGeo = createCurvedBackdropGeometry(THREE);
    const gradTex = new THREE.CanvasTexture(makeGradientCanvas(palette));
    gradTex.colorSpace = THREE.SRGBColorSpace;
    const backdropMat = new THREE.MeshBasicMaterial({
      map: gradTex,
      transparent: true,
      opacity: 0.94
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, -5.2);
    scene.add(backdropMesh);
    disposables.push(backdropGeo, backdropMat, gradTex);

    // Optional overlay art mesh so generated art fades smoothly over the gradient
    const artMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const artMesh = new THREE.Mesh(backdropGeo, artMat);
    artMesh.position.set(0, 0, -5.12);
    scene.add(artMesh);
    disposables.push(artMat);

    let activeArtTex = null;
    let artTargetOpacity = 0;

    function applyArtTexture(nextImage) {
      if (activeArtTex) {
        activeArtTex.dispose();
        activeArtTex = null;
      }
      if (!nextImage) {
        artMat.map = null;
        artMat.opacity = 0;
        artTargetOpacity = 0;
        artMat.needsUpdate = true;
        return;
      }

      const bindTexture = imgObj => {
        if (!imgObj) return;
        const tex = new THREE.Texture(imgObj);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        activeArtTex = tex;
        artMat.map = tex;
        artMat.needsUpdate = true;
        artTargetOpacity = 0.92;
        if (reduced) {
          artMat.opacity = artTargetOpacity;
          renderOnce();
        }
      };

      if (typeof nextImage === "string") {
        const loader = new THREE.ImageLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(
          nextImage,
          imgObj => bindTexture(imgObj),
          undefined,
          () => {
            // Fail soft if URL fails to decode
          }
        );
      } else if (
        (typeof HTMLImageElement !== "undefined" && nextImage instanceof HTMLImageElement) ||
        (typeof HTMLCanvasElement !== "undefined" && nextImage instanceof HTMLCanvasElement)
      ) {
        if (nextImage instanceof HTMLImageElement && !nextImage.complete) {
          nextImage.addEventListener("load", () => bindTexture(nextImage), { once: true });
        } else {
          bindTexture(nextImage);
        }
      }
    }

    // 2. Layered paper-doodle cutouts placed ONLY around the perimeter wings
    const accentCol = new THREE.Color(palette.accent).lerp(new THREE.Color("#ffffff"), 0.28);
    const surfaceCol = new THREE.Color(palette.surface).lerp(new THREE.Color("#ffffff"), 0.45);
    const creamCol = new THREE.Color("#fffcf6");

    const cutoutConfigs = mobile
      ? [
          { kind: "cloud", x: -1.45, y: 2.55, z: -2.6, s: 0.72, col: creamCol, op: 0.5 },
          { kind: "cloud", x: 1.5, y: 2.35, z: -3.0, s: 0.78, col: surfaceCol, op: 0.46 },
          { kind: "cloud", x: -1.5, y: -2.55, z: -2.6, s: 0.7, col: surfaceCol, op: 0.46 },
          { kind: "cloud", x: 1.45, y: -2.4, z: -2.9, s: 0.75, col: creamCol, op: 0.48 },
          { kind: "star", x: -1.2, y: 1.75, z: -1.8, s: 0.34, col: creamCol, op: 0.62 },
          { kind: "star", x: 1.25, y: -1.7, z: -1.8, s: 0.32, col: accentCol, op: 0.58 },
          { kind: "diamond", x: 1.3, y: 1.85, z: -2.1, s: 0.32, col: accentCol, op: 0.5 },
          { kind: "diamond", x: -1.25, y: -1.85, z: -2.1, s: 0.3, col: creamCol, op: 0.5 }
        ]
      : [
          { kind: "cloud", x: -5.1, y: 2.35, z: -3.2, s: 0.95, col: creamCol, op: 0.56 },
          { kind: "cloud", x: 5.2, y: 2.25, z: -3.5, s: 1.02, col: surfaceCol, op: 0.52 },
          { kind: "cloud", x: -5.6, y: -1.95, z: -2.6, s: 0.85, col: creamCol, op: 0.48 },
          { kind: "cloud", x: 5.4, y: -2.05, z: -2.8, s: 0.9, col: surfaceCol, op: 0.48 },
          { kind: "star", x: -4.3, y: 1.35, z: -1.9, s: 0.44, col: creamCol, op: 0.62 },
          { kind: "star", x: 4.4, y: 1.5, z: -2.1, s: 0.42, col: accentCol, op: 0.58 },
          { kind: "star", x: -4.7, y: -0.65, z: -1.6, s: 0.36, col: accentCol, op: 0.54 },
          { kind: "star", x: 4.7, y: -0.55, z: -1.7, s: 0.38, col: creamCol, op: 0.58 },
          { kind: "diamond", x: -3.9, y: -2.35, z: -2.2, s: 0.42, col: accentCol, op: 0.46 },
          { kind: "diamond", x: 4.0, y: 2.5, z: -2.4, s: 0.4, col: creamCol, op: 0.48 }
        ];

    const geoCache = {
      cloud: createPaperShape(THREE, "cloud"),
      star: createPaperShape(THREE, "star"),
      diamond: createPaperShape(THREE, "diamond")
    };
    Object.values(geoCache).forEach(g => disposables.push(g));

    const cutouts = [];
    cutoutConfigs.forEach((cfg, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.col.clone(),
        emissive: cfg.col.clone(),
        emissiveIntensity: 0.28,
        roughness: 0.88,
        metalness: 0.0,
        transparent: true,
        opacity: cfg.op
      });
      const mesh = new THREE.Mesh(geoCache[cfg.kind], mat);
      mesh.position.set(cfg.x, cfg.y, cfg.z);
      mesh.scale.setScalar(cfg.s);
      mesh.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.14;
      scene.add(mesh);
      disposables.push(mat);
      cutouts.push({
        mesh,
        baseX: cfg.x,
        baseY: cfg.y,
        baseRot: mesh.rotation.z,
        speed: 0.45 + (idx % 4) * 0.16,
        phase: idx * 1.17,
        amp: 0.14 + (idx % 3) * 0.05
      });
    });

    // 3. Soft drifting particles across depth layers
    const particleCount = mobile ? 28 : 54;
    const pPositions = new Float32Array(particleCount * 3);
    const pSeeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      // Spread softly across wide diorama volume
      pPositions[i * 3] = (Math.random() - 0.5) * 13.5;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 7.2;
      pPositions[i * 3 + 2] = -0.8 - Math.random() * 3.8;
      pSeeds[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pTex = new THREE.CanvasTexture(makeParticleSpriteCanvas());
    const pMat = new THREE.PointsMaterial({
      size: mobile ? 0.24 : 0.28,
      map: pTex,
      color: creamCol.clone().lerp(accentCol, 0.35),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);
    disposables.push(pGeo, pTex, pMat);

    // Sizing
    let width = 1;
    let height = 1;
    function updateSize() {
      const rect = layer.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || el.clientWidth || global.innerWidth || 640));
      const h = Math.max(1, Math.round(rect.height || el.clientHeight || global.innerHeight || 360));
      if (w === width && h === height) return;
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (reduced) renderOnce();
    }

    // Pointer + phone tilt tracking
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    function onPointerMove(e) {
      if (reduced) return;
      const w = global.innerWidth || 1;
      const h = global.innerHeight || 1;
      targetX = Math.max(-1, Math.min(1, (e.clientX / w) * 2 - 1));
      targetY = Math.max(-1, Math.min(1, -((e.clientY / h) * 2 - 1)));
    }

    function onDeviceOrientation(e) {
      if (reduced) return;
      if (typeof e.gamma === "number" && typeof e.beta === "number") {
        targetX = Math.max(-1, Math.min(1, e.gamma / 30));
        targetY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
      }
    }

    global.addEventListener("pointermove", onPointerMove, { passive: true });
    global.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });
    global.addEventListener("resize", updateSize, { passive: true });

    let resizeObserver = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(layer);
    }

    // Render loop with visibility pause & 30 fps mobile cap
    let rafId = 0;
    let destroyed = false;
    let paused = Boolean(document.hidden);
    let lastFrameMs = 0;
    const minFrameGap = mobile ? 1000 / 30 : 0;
    const startMs = performance.now();

    function renderOnce() {
      if (destroyed) return;
      renderer.render(scene, camera);
    }

    function step(now) {
      if (destroyed || paused || reduced) {
        rafId = 0;
        return;
      }
      rafId = global.requestAnimationFrame(step);
      if (minFrameGap && now - lastFrameMs < minFrameGap) return;
      const dt = Math.min(0.08, (now - (lastFrameMs || now)) / 1000);
      lastFrameMs = now;
      const t = (now - startMs) * 0.001;

      // Smooth art fade-in
      if (artMat.opacity < artTargetOpacity) {
        artMat.opacity = Math.min(artTargetOpacity, artMat.opacity + dt * 1.4);
      }

      // Gentle camera sway + pointer/tilt parallax
      curX += (targetX - curX) * Math.min(1, dt * 3.2);
      curY += (targetY - curY) * Math.min(1, dt * 3.2);
      camera.position.x = Math.sin(t * 0.28) * 0.28 + curX * 0.48;
      camera.position.y = Math.cos(t * 0.22) * 0.16 + curY * 0.32;
      camera.lookAt(0, 0, -2.5);

      // Paper-doodle gentle bobbing
      for (let i = 0; i < cutouts.length; i++) {
        const c = cutouts[i];
        c.mesh.position.y = c.baseY + Math.sin(t * c.speed + c.phase) * c.amp;
        c.mesh.rotation.z = c.baseRot + Math.sin(t * c.speed * 0.7 + c.phase) * 0.08;
      }

      // Soft particle drift
      const arr = pGeo.attributes.position.array;
      for (let i = 0; i < particleCount; i++) {
        arr[i * 3 + 1] += dt * 0.14;
        arr[i * 3] += Math.sin(t * 0.5 + pSeeds[i]) * dt * 0.04;
        if (arr[i * 3 + 1] > 3.8) arr[i * 3 + 1] = -3.8;
      }
      pGeo.attributes.position.needsUpdate = true;

      renderer.render(scene, camera);
    }

    function onVisibilityChange() {
      paused = Boolean(document.hidden);
      if (paused && rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused && !reduced && !destroyed && !rafId) {
        lastFrameMs = performance.now();
        rafId = global.requestAnimationFrame(step);
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);

    applyArtTexture(image);
    updateSize();
    renderOnce();
    if (!reduced && !paused) {
      rafId = global.requestAnimationFrame(step);
    }

    return {
      el,
      mode: "webgl",
      layer,
      update({ image: nextImage, palette: nextPalette }) {
        if (nextPalette) {
          const p = normalizePalette(nextPalette);
          layer.style.background = `linear-gradient(180deg, ${p.bg} 0%, ${p.surface} 65%, ${p.bg} 100%)`;
          const nextGrad = new THREE.CanvasTexture(makeGradientCanvas(p));
          nextGrad.colorSpace = THREE.SRGBColorSpace;
          const oldMap = backdropMat.map;
          backdropMat.map = nextGrad;
          backdropMat.needsUpdate = true;
          if (oldMap) oldMap.dispose();
          disposables.push(nextGrad);
        }
        if (nextImage !== undefined) {
          applyArtTexture(nextImage);
        }
        if (reduced) renderOnce();
      },
      destroy() {
        destroyed = true;
        if (rafId) global.cancelAnimationFrame(rafId);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        global.removeEventListener("pointermove", onPointerMove);
        global.removeEventListener("deviceorientation", onDeviceOrientation);
        global.removeEventListener("resize", updateSize);
        if (resizeObserver) resizeObserver.disconnect();
        if (activeArtTex) activeArtTex.dispose();
        for (const d of disposables) {
          try {
            d.dispose();
          } catch {
            // Ignore disposal errors
          }
        }
        try {
          renderer.dispose();
        } catch {
          // Ignore renderer disposal errors
        }
        layer.remove();
      }
    };
  }

  function unmount() {
    mountSeq += 1;
    if (active) {
      try {
        active.destroy();
      } catch {
        // Fail soft
      }
      active = null;
    }
  }

  async function mount(el, opts = {}) {
    try {
      if (!el || typeof el.prepend !== "function") return null;
      const palette = normalizePalette(opts?.palette);
      const image = opts?.image ?? null;

      // Update in place if already mounted on the same container
      if (active && active.el === el) {
        active.update({ image, palette });
        return { mode: active.mode };
      }

      unmount();
      const token = ++mountSeq;

      // Always mount an instant flat backdrop first so there's zero flash while three.js loads lazily
      if (!hasWebGL()) {
        active = mountFlatFallback(el, { image, palette });
        return { mode: "flat" };
      }

      const THREE = await loadThree();
      if (token !== mountSeq) return null;

      if (!THREE) {
        active = mountFlatFallback(el, { image, palette });
        return { mode: "flat" };
      }

      try {
        active = mountWebGLDiorama(THREE, el, { image, palette });
        return { mode: "webgl" };
      } catch {
        active = mountFlatFallback(el, { image, palette });
        return { mode: "flat" };
      }
    } catch {
      return null;
    }
  }

  global.SketchScene3D = {
    mount,
    unmount
  };
})(window);
