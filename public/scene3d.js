/**
 * Lazy-loaded 3D storybook diorama background exposed as window.SketchScene3D.
 * Renders generated backdrop art on a gently curved full-bleed cyclorama with
 * layered paper-doodle cutouts, soft drifting particles, and pointer/tilt parallax.
 * Adapts to light pastel vs. dark nocturnal themes, handles viewport rotation,
 * guards against WebGL context loss, and fails soft to a flat image/gradient.
 */
(function (global) {
  const VENDOR_THREE_URL = "/vendor/three.module.min.js";

  let threePromise = null;
  let active = null;
  let pendingMount = null;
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

  function parseHexRgb(hex) {
    if (typeof hex !== "string") return null;
    const s = hex.trim().replace(/^#/, "");
    if (s.length === 3 && /^[0-9a-fA-F]{3}$/.test(s)) {
      return [
        parseInt(s[0] + s[0], 16),
        parseInt(s[1] + s[1], 16),
        parseInt(s[2] + s[2], 16)
      ];
    }
    if (s.length >= 6 && /^[0-9a-fA-F]{6}/.test(s)) {
      return [
        parseInt(s.slice(0, 2), 16),
        parseInt(s.slice(2, 4), 16),
        parseInt(s.slice(4, 6), 16)
      ];
    }
    return null;
  }

  function getLuminance(hex) {
    const rgb = parseHexRgb(hex);
    if (!rgb) return 0.85;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  function isDarkPalette(palette) {
    return getLuminance(palette?.bg) < 0.36;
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
    const dark = isDarkPalette(palette);
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 288;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, palette.bg);
    grad.addColorStop(0.58, palette.surface);
    grad.addColorStop(1, palette.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    const glow = ctx.createRadialGradient(
      c.width * 0.5,
      c.height * 0.45,
      18,
      c.width * 0.5,
      c.height * 0.45,
      c.width * 0.56
    );
    glow.addColorStop(0, dark ? "rgba(255, 244, 214, 0.14)" : "rgba(255, 255, 255, 0.36)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle soft perimeter vignette for diorama depth
    const vig = ctx.createRadialGradient(
      c.width * 0.5,
      c.height * 0.5,
      c.width * 0.3,
      c.width * 0.5,
      c.height * 0.5,
      c.width * 0.72
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, dark ? "rgba(8, 10, 20, 0.32)" : "rgba(44, 34, 68, 0.09)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, c.width, c.height);

    return c;
  }

  function makeParticleSpriteCanvas() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    g.addColorStop(0.45, "rgba(255, 255, 255, 0.46)");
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
    } else if (kind === "crescent") {
      shape.absarc(0, 0, 0.42, Math.PI * 0.28, Math.PI * 1.72, false);
      shape.quadraticCurveTo(-0.08, -0.22, -0.08, 0);
      shape.quadraticCurveTo(-0.08, 0.22, Math.cos(Math.PI * 0.28) * 0.42, Math.sin(Math.PI * 0.28) * 0.42);
      shape.closePath();
    } else if (kind === "diamond") {
      shape.moveTo(0, 0.42);
      shape.lineTo(0.28, 0);
      shape.lineTo(0, -0.42);
      shape.lineTo(-0.28, 0);
      shape.closePath();
    } else if (kind === "hill") {
      shape.moveTo(-1.45, -1.25);
      shape.lineTo(-1.45, -0.35);
      shape.quadraticCurveTo(-0.92, 0.42, -0.18, 0.48);
      shape.quadraticCurveTo(0.48, 0.52, 0.96, 0.08);
      shape.quadraticCurveTo(1.28, -0.22, 1.45, -0.38);
      shape.lineTo(1.45, -1.25);
      shape.closePath();
    } else {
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
    // 16:9 base geometry scaled dynamically in updateSize() for full-bleed cover across all aspects
    const geom = new THREE.PlaneGeometry(16, 9, 28, 14);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / 8;
      const ny = y / 4.5;
      // Gentle concave storybook cyclorama curve
      const zCurve = nx * nx * 1.15 + ny * ny * 0.22;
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

  function computePaletteColors(THREE, palette) {
    const dark = isDarkPalette(palette);
    const baseAccent = new THREE.Color(palette.accent);
    const baseSurface = new THREE.Color(palette.surface);
    if (dark) {
      return {
        dark: true,
        primary: new THREE.Color("#f6e7c1").lerp(baseAccent, 0.35),
        secondary: baseSurface.clone().lerp(new THREE.Color("#ffffff"), 0.18),
        accent: baseAccent.clone().lerp(new THREE.Color("#fff5d6"), 0.25),
        particle: new THREE.Color("#fff6d6").lerp(baseAccent, 0.3),
        ambientIntensity: 0.95,
        hemiIntensity: 0.65,
        dirIntensity: 0.65,
        emissiveIntensity: 0.36,
        opacityScale: 0.72
      };
    }
    return {
      dark: false,
      primary: new THREE.Color("#fffcf6"),
      secondary: baseSurface.clone().lerp(new THREE.Color("#ffffff"), 0.45),
      accent: baseAccent.clone().lerp(new THREE.Color("#ffffff"), 0.28),
      particle: new THREE.Color("#fffcf6").lerp(baseAccent, 0.35),
      ambientIntensity: 1.55,
      hemiIntensity: 0.95,
      dirIntensity: 0.85,
      emissiveIntensity: 0.28,
      opacityScale: 1.0
    };
  }

  function getCutoutLayout(portrait, dark) {
    const topRightKind = dark ? "crescent" : "cloud";
    if (portrait) {
      return [
        { kind: "hill", x: -1.42, y: -3.55, z: -3.65, s: 1.15, role: "secondary", op: 0.32, grounded: true },
        { kind: "hill", x: 1.48, y: -3.62, z: -3.5, s: 1.1, role: "accent", op: 0.26, grounded: true },
        { kind: "cloud", x: -1.42, y: 2.65, z: -2.6, s: 0.7, role: "secondary", op: 0.5 },
        { kind: topRightKind, x: 1.45, y: 2.52, z: -2.9, s: dark ? 0.72 : 0.76, role: "primary", op: dark ? 0.78 : 0.52 },
        { kind: "cloud", x: -1.48, y: -2.42, z: -2.6, s: 0.64, role: "secondary", op: 0.42 },
        { kind: "cloud", x: 1.44, y: -2.32, z: -2.9, s: 0.68, role: "secondary", op: 0.44 },
        { kind: "star", x: -1.18, y: 1.82, z: -1.8, s: 0.34, role: "primary", op: 0.7 },
        { kind: "star", x: 1.22, y: -1.75, z: -1.8, s: 0.32, role: "accent", op: 0.62 },
        { kind: "diamond", x: 1.35, y: 1.56, z: -2.1, s: 0.28, role: "accent", op: 0.52 },
        { kind: "diamond", x: -1.24, y: -1.88, z: -2.1, s: 0.28, role: "primary", op: 0.55 }
      ];
    }
    return [
      { kind: "hill", x: -5.1, y: -3.28, z: -3.7, s: 1.62, role: "secondary", op: 0.32, grounded: true },
      { kind: "hill", x: 5.15, y: -3.36, z: -3.55, s: 1.54, role: "accent", op: 0.26, grounded: true },
      { kind: "cloud", x: -5.1, y: 2.35, z: -3.2, s: 0.95, role: "secondary", op: 0.54 },
      { kind: topRightKind, x: 5.15, y: 2.28, z: -3.3, s: dark ? 0.9 : 1.02, role: "primary", op: dark ? 0.8 : 0.56 },
      { kind: "cloud", x: -5.6, y: -1.8, z: -2.6, s: 0.82, role: "secondary", op: 0.44 },
      { kind: "cloud", x: 5.4, y: -1.9, z: -2.8, s: 0.86, role: "secondary", op: 0.44 },
      { kind: "star", x: -4.3, y: 1.35, z: -1.9, s: 0.44, role: "primary", op: 0.68 },
      { kind: "star", x: 4.4, y: 1.5, z: -2.1, s: 0.42, role: "accent", op: 0.62 },
      { kind: "star", x: -4.7, y: -0.65, z: -1.6, s: 0.36, role: "accent", op: 0.56 },
      { kind: "star", x: 4.7, y: -0.55, z: -1.7, s: 0.38, role: "primary", op: 0.64 },
      { kind: "diamond", x: -3.9, y: -2.15, z: -2.2, s: 0.4, role: "accent", op: 0.48 },
      { kind: "diamond", x: 4.0, y: 2.5, z: -2.4, s: 0.4, role: "primary", op: 0.52 }
    ];
  }

  function mountWebGLDiorama(THREE, el, { image, palette }, onContextLost) {
    const layer = ensureLayerContainer(el, palette);
    const mobile = isMobileViewport();
    const reduced = prefersReducedMotion();
    let currentPalette = palette;
    let currentImage = image;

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
    let palCols = computePaletteColors(THREE, palette);

    const ambient = new THREE.AmbientLight(0xffffff, palCols.ambientIntensity);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(
      0xfffdf8,
      new THREE.Color(palette.surface),
      palCols.hemiIntensity
    );
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfffaf0, palCols.dirIntensity);
    dir.position.set(-3, 5, 10);
    scene.add(dir);

    // 1. Gently curved painted backdrop cyclorama (full-bleed cover scaled in updateSize)
    const backdropGeo = createCurvedBackdropGeometry(THREE);
    let gradTex = new THREE.CanvasTexture(makeGradientCanvas(palette));
    gradTex.colorSpace = THREE.SRGBColorSpace;
    const backdropMat = new THREE.MeshBasicMaterial({
      map: gradTex,
      transparent: true,
      opacity: 0.96
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, -5.2);
    scene.add(backdropMesh);
    disposables.push(backdropGeo, backdropMat);

    // Overlay art mesh so generated art fades smoothly over the gradient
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
      currentImage = nextImage;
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
        if (destroyed || !imgObj) return;
        const tex = new THREE.Texture(imgObj);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        if (activeArtTex) activeArtTex.dispose();
        activeArtTex = tex;
        artMat.map = tex;
        artMat.needsUpdate = true;
        artTargetOpacity = 0.92;
        if (reduced) {
          artMat.opacity = artTargetOpacity;
          renderOnce();
        } else {
          artMat.opacity = 0;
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

    // 2. Layered paper-doodle cutouts around the perimeter wings
    const geoCache = {
      cloud: createPaperShape(THREE, "cloud"),
      star: createPaperShape(THREE, "star"),
      diamond: createPaperShape(THREE, "diamond"),
      crescent: createPaperShape(THREE, "crescent"),
      hill: createPaperShape(THREE, "hill")
    };
    Object.values(geoCache).forEach(g => disposables.push(g));

    const cutoutGroup = new THREE.Group();
    scene.add(cutoutGroup);
    let cutouts = [];
    let currentLayoutPortrait = null;
    let currentLayoutDark = null;

    function clearCutouts() {
      for (const c of cutouts) {
        cutoutGroup.remove(c.mesh);
        c.mesh.material.dispose();
      }
      cutouts = [];
    }

    function applyWingSpread(aspect, portrait) {
      const wingSpreadX = portrait ? 1 : Math.max(0.84, Math.min(1.5, aspect / 1.6));
      for (let i = 0; i < cutouts.length; i++) {
        cutouts[i].mesh.position.x = cutouts[i].baseX * wingSpreadX;
      }
    }

    function buildCutouts(portrait, colors) {
      clearCutouts();
      currentLayoutPortrait = portrait;
      currentLayoutDark = colors.dark;
      const configs = getCutoutLayout(portrait, colors.dark);
      configs.forEach((cfg, idx) => {
        const col = colors[cfg.role] || colors.primary;
        const mat = new THREE.MeshStandardMaterial({
          color: col.clone(),
          emissive: col.clone(),
          emissiveIntensity: cfg.grounded ? colors.emissiveIntensity * 0.7 : colors.emissiveIntensity,
          roughness: 0.88,
          metalness: 0.0,
          transparent: true,
          opacity: Math.min(0.85, cfg.op * colors.opacityScale)
        });
        const mesh = new THREE.Mesh(geoCache[cfg.kind] || geoCache.cloud, mat);
        mesh.position.set(cfg.x, cfg.y, cfg.z);
        mesh.scale.setScalar(cfg.s);
        mesh.rotation.z = cfg.grounded ? 0 : (idx % 2 === 0 ? 1 : -1) * 0.14;
        cutoutGroup.add(mesh);
        cutouts.push({
          mesh,
          role: cfg.role,
          grounded: Boolean(cfg.grounded),
          baseOp: cfg.op,
          baseX: cfg.x,
          baseY: cfg.y,
          baseRot: mesh.rotation.z,
          speed: cfg.grounded ? 0.28 + (idx % 2) * 0.08 : 0.45 + (idx % 4) * 0.16,
          phase: idx * 1.17,
          amp: cfg.grounded ? 0.05 : 0.14 + (idx % 3) * 0.05
        });
      });
    }

    function recolorScene(nextPalette) {
      currentPalette = nextPalette;
      palCols = computePaletteColors(THREE, nextPalette);
      ambient.intensity = palCols.ambientIntensity;
      hemi.intensity = palCols.hemiIntensity;
      hemi.groundColor.set(nextPalette.surface);
      dir.intensity = palCols.dirIntensity;

      const aspect = width > 0 && height > 0 ? width / height : 16 / 9;
      const portrait = currentLayoutPortrait ?? height > width * 1.05;

      if (currentLayoutDark !== palCols.dark) {
        buildCutouts(portrait, palCols);
        applyWingSpread(aspect, portrait);
      } else {
        for (const c of cutouts) {
          const col = palCols[c.role] || palCols.primary;
          c.mesh.material.color.copy(col);
          c.mesh.material.emissive.copy(col);
          c.mesh.material.emissiveIntensity = c.grounded
            ? palCols.emissiveIntensity * 0.7
            : palCols.emissiveIntensity;
          c.mesh.material.opacity = Math.min(0.85, c.baseOp * palCols.opacityScale);
        }
      }
      baseParticleOpacity = palCols.dark ? 0.74 : 0.6;
      pMat.color.copy(palCols.particle);
      pMat.opacity = baseParticleOpacity;
    }

    // 3. Soft drifting particles across depth layers
    const particleCount = mobile ? 28 : 54;
    const pPositions = new Float32Array(particleCount * 3);
    const pSeeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 13.5;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 7.2;
      pPositions[i * 3 + 2] = -0.8 - Math.random() * 3.8;
      pSeeds[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pTex = new THREE.CanvasTexture(makeParticleSpriteCanvas());
    let baseParticleOpacity = palCols.dark ? 0.74 : 0.6;
    const pMat = new THREE.PointsMaterial({
      size: mobile ? 0.24 : 0.28,
      map: pTex,
      color: palCols.particle.clone(),
      transparent: true,
      opacity: baseParticleOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);
    disposables.push(pGeo, pTex, pMat);

    // Sizing with full-bleed cover scaling & automatic portrait/landscape cutout adaptation
    let width = 0;
    let height = 0;
    function updateSize() {
      if (destroyed) return;
      const rect = layer.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || el.clientWidth || global.innerWidth || 640));
      const h = Math.max(1, Math.round(rect.height || el.clientHeight || global.innerHeight || 360));
      const aspect = w / h;
      const portrait = h > w * 1.05;

      if (portrait !== currentLayoutPortrait) {
        buildCutouts(portrait, palCols);
        applyWingSpread(aspect, portrait);
      }

      if (w === width && h === height) {
        if (!reduced && !paused && !rafId && el.isConnected && layer.offsetWidth > 0) {
          lastFrameMs = performance.now();
          rafId = global.requestAnimationFrame(step);
        }
        return;
      }
      width = w;
      height = h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);

      // Compute exact full-bleed cover scale for the 16x9 curved backdrop at z = -5.2 (+ sway margin)
      const vFovRad = (camera.fov * Math.PI) / 180;
      const dist = camera.position.z - backdropMesh.position.z;
      const visH = 2 * dist * Math.tan(vFovRad / 2);
      const visW = visH * aspect;
      const coverScale = Math.max((visH * 1.24) / 9, (visW * 1.24) / 16);
      backdropMesh.scale.set(coverScale, coverScale, 1);
      artMesh.scale.set(coverScale, coverScale, 1);

      // Keep landscape perimeter cutouts hugging the outer wings from 4:3 tablets to 21:9 ultrawides
      applyWingSpread(aspect, portrait);

      if (reduced) {
        renderOnce();
      } else if (!paused && !rafId && el.isConnected) {
        lastFrameMs = performance.now();
        rafId = global.requestAnimationFrame(step);
      }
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

    function handleContextLost(e) {
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      if (destroyed) return;
      if (typeof onContextLost === "function") {
        onContextLost({ el, image: currentImage, palette: currentPalette });
      }
    }

    renderer.domElement.addEventListener("webglcontextlost", handleContextLost, false);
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
      if (destroyed || paused || reduced || !el.isConnected) {
        rafId = 0;
        return;
      }
      if (layer.offsetWidth === 0 && layer.offsetHeight === 0) {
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
      camera.position.x = Math.sin(t * 0.28) * 0.26 + curX * 0.44;
      camera.position.y = Math.cos(t * 0.22) * 0.15 + curY * 0.28;
      camera.lookAt(0, 0, -2.5);

      // Paper-doodle gentle bobbing & subtle 3D bevel flutter
      for (let i = 0; i < cutouts.length; i++) {
        const c = cutouts[i];
        c.mesh.position.y = c.baseY + Math.sin(t * c.speed + c.phase) * c.amp;
        if (!c.grounded) {
          c.mesh.rotation.z = c.baseRot + Math.sin(t * c.speed * 0.7 + c.phase) * 0.08;
          c.mesh.rotation.y = Math.sin(t * c.speed * 0.52 + c.phase) * 0.18;
        }
      }

      // Soft particle drift & gentle starlight/mote shimmer
      const arr = pGeo.attributes.position.array;
      for (let i = 0; i < particleCount; i++) {
        arr[i * 3 + 1] += dt * 0.14;
        arr[i * 3] += Math.sin(t * 0.5 + pSeeds[i]) * dt * 0.04;
        if (arr[i * 3 + 1] > 3.8) arr[i * 3 + 1] = -3.8;
      }
      pGeo.attributes.position.needsUpdate = true;
      pMat.opacity = baseParticleOpacity * (0.86 + 0.14 * Math.sin(t * 1.35));

      renderer.render(scene, camera);
    }

    function onVisibilityChange() {
      paused = Boolean(document.hidden);
      if (paused && rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused && !reduced && !destroyed && !rafId && el.isConnected) {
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
          backdropMat.map = nextGrad;
          backdropMat.needsUpdate = true;
          if (gradTex) gradTex.dispose();
          gradTex = nextGrad;
          recolorScene(p);
        }
        if (nextImage !== undefined) {
          applyArtTexture(nextImage);
        }
        if (reduced) renderOnce();
      },
      destroy() {
        destroyed = true;
        if (rafId) global.cancelAnimationFrame(rafId);
        renderer.domElement.removeEventListener("webglcontextlost", handleContextLost, false);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        global.removeEventListener("pointermove", onPointerMove);
        global.removeEventListener("deviceorientation", onDeviceOrientation);
        global.removeEventListener("resize", updateSize);
        if (resizeObserver) resizeObserver.disconnect();
        clearCutouts();
        if (gradTex) {
          gradTex.dispose();
          gradTex = null;
        }
        if (activeArtTex) {
          activeArtTex.dispose();
          activeArtTex = null;
        }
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

  function clearPending() {
    if (pendingMount) {
      try {
        pendingMount.placeholder?.destroy();
      } catch {
        // Fail soft
      }
      pendingMount = null;
    }
  }

  function unmount() {
    mountSeq += 1;
    clearPending();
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
      const hasPaletteOpt = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "palette"));
      const hasImageOpt = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "image"));
      const palette = normalizePalette(opts?.palette);
      const image = hasImageOpt ? opts.image : null;

      // Update in place if already mounted on the same container
      if (active && active.el === el) {
        active.update({
          image: hasImageOpt ? opts.image : undefined,
          palette: hasPaletteOpt ? palette : undefined
        });
        return { mode: active.mode };
      }

      // If Three.js is currently lazy-loading for this same container, update pending state in place
      if (pendingMount && pendingMount.el === el) {
        if (hasPaletteOpt) pendingMount.palette = palette;
        if (hasImageOpt) pendingMount.image = opts.image;
        pendingMount.placeholder?.update({
          image: hasImageOpt ? pendingMount.image : undefined,
          palette: hasPaletteOpt ? pendingMount.palette : undefined
        });
        return await pendingMount.promise;
      }

      unmount();
      const token = ++mountSeq;

      if (!hasWebGL()) {
        active = mountFlatFallback(el, { image, palette });
        return { mode: "flat" };
      }

      // Mount an instant CSS/image placeholder immediately so there is zero flash while three.js loads
      const placeholder = mountFlatFallback(el, { image, palette });
      const state = { el, image, palette, placeholder, promise: null };

      state.promise = (async () => {
        const THREE = await loadThree();
        if (token !== mountSeq) {
          placeholder.destroy();
          return null;
        }

        const finalImage = state.image;
        const finalPalette = state.palette;

        if (!THREE) {
          pendingMount = null;
          active = placeholder;
          return { mode: "flat" };
        }

        try {
          const diorama = mountWebGLDiorama(
            THREE,
            el,
            { image: finalImage, palette: finalPalette },
            lostState => {
              if (active === diorama) {
                diorama.destroy();
                active = mountFlatFallback(lostState.el, {
                  image: lostState.image,
                  palette: lostState.palette
                });
              }
            }
          );
          placeholder.destroy();
          pendingMount = null;
          active = diorama;
          return { mode: "webgl" };
        } catch {
          pendingMount = null;
          active = placeholder;
          return { mode: "flat" };
        }
      })();

      pendingMount = state;
      return await state.promise;
    } catch {
      return null;
    }
  }

  function setImage(image, palette) {
    try {
      const hasPalette = Boolean(palette && typeof palette === "object");
      const nextPalette = hasPalette ? normalizePalette(palette) : undefined;
      if (active) {
        active.update({
          image: image ?? null,
          palette: nextPalette
        });
        return true;
      }
      if (pendingMount) {
        pendingMount.image = image ?? null;
        if (hasPalette) pendingMount.palette = nextPalette;
        pendingMount.placeholder?.update({
          image: pendingMount.image,
          palette: nextPalette
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function setPalette(palette) {
    try {
      if (!palette || typeof palette !== "object") return false;
      const nextPalette = normalizePalette(palette);
      if (active) {
        active.update({ palette: nextPalette });
        return true;
      }
      if (pendingMount) {
        pendingMount.palette = nextPalette;
        pendingMount.placeholder?.update({ palette: nextPalette });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  global.SketchScene3D = {
    mount,
    unmount,
    setImage,
    setPalette
  };
})(window);
