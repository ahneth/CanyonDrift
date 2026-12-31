/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/realism.js | Author: Kai Lindqvist (17), Elena Park (16) & Ronan Sterling-Kwan (15) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-04) — Ultra-Realistic Procedural WebGL2 PBR Pipeline + Adaptive Software-Renderer Scaling ($0.000000 COGS, Zero External CDN) */
(function (global) {
  'use strict';

  const FEATURE_LIST = Object.freeze([
    'procedural_fbm_noise',
    'chevron_tire_track_normal_maps',
    'water_vs_rock_roughness_maps',
    'ambient_occlusion_contact_shade',
    'dynamic_sunset_hdri_pmrem',
    'pcf_soft_shadows',
    'planar_creek_reflections',
    'dust_spark_debris_particles',
    'volumetric_headlight_beams',
    'velocity_radial_motion_blur'
  ]);

  function hash2(ix, iy, seed) {
    let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }

  function valueNoise(x, y, period, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period;
    const y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = hash2(x0, y0, seed);
    const b = hash2(x1, y0, seed);
    const c = hash2(x0, y1, seed);
    const d = hash2(x1, y1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function fbm2D(u, v, baseFreq, octaves, seed) {
    let val = 0;
    let amp = 0.5;
    let freq = baseFreq;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      val += amp * valueNoise(u * freq, v * freq, Math.max(2, Math.round(freq)), seed + o * 31);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return val / (norm || 1);
  }

  function clamp255(v) {
    const r = Math.round(v);
    return r < 0 ? 0 : r > 255 ? 255 : r;
  }

  function detectRendererProfile(renderer) {
    let rendererStr = '';
    let vendorStr = '';
    try {
      const gl = renderer && typeof renderer.getContext === 'function' ? renderer.getContext() : null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          vendorStr = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '');
        }
        if (!rendererStr) rendererStr = String(gl.getParameter(gl.RENDERER) || '');
        if (!vendorStr) vendorStr = String(gl.getParameter(gl.VENDOR) || '');
      }
    } catch (_err) {
      // Fallback safely
    }
    const combined = (rendererStr + ' ' + vendorStr).toLowerCase();
    const isSoftware = /swiftshader|llvmpipe|softpipe|mesa offscreen|microsoft basic render/.test(combined);
    return {
      renderer: rendererStr || 'WebGL2',
      vendor: vendorStr || 'Unknown',
      isSoftware: isSoftware,
      texSize: isSoftware ? 128 : 256,
      reflSize: isSoftware ? 192 : 512,
      reflInterval: isSoftware ? 6 : 2,
      hdriWidth: isSoftware ? 64 : 128,
      hdriHeight: isSoftware ? 32 : 64,
      shadowMapSize: isSoftware ? 1024 : 2048,
      particleCap: isSoftware ? 96 : 220
    };
  }

  function makeDataTexture(THREE, data, width, height, repeatX, repeatY, isColor) {
    const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    if (isColor && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function buildNormalFromHeight(heightField, size, strength) {
    const out = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
        const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
        let nx = -dx;
        let ny = -dy;
        let nz = 1.0;
        const inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const idx = (y * size + x) * 4;
        out[idx] = clamp255((nx * 0.5 + 0.5) * 255);
        out[idx + 1] = clamp255((ny * 0.5 + 0.5) * 255);
        out[idx + 2] = clamp255((nz * 0.5 + 0.5) * 255);
        out[idx + 3] = 255;
      }
    }
    return out;
  }

  function createTrackMaterialSet(THREE, size, mode) {
    const albedo = new Uint8Array(size * size * 4);
    const rough = new Uint8Array(size * size * 4);
    const ao = new Uint8Array(size * size * 4);
    const hField = new Float32Array(size * size);
    const isMud = mode === 'mud';

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n1 = fbm2D(u, v, 8, 4, isMud ? 901 : 107);
        const grit = hash2(x, y, isMud ? 44 : 19);

        // Two pressed-in tire track bands with chevron tread imprint
        const dL = Math.abs(u - 0.31);
        const dR = Math.abs(u - 0.69);
        const trackBand = Math.max(
          Math.max(0, 1 - dL / 0.11),
          Math.max(0, 1 - dR / 0.11)
        );
        const sideSign = u < 0.5 ? (u - 0.31) : (u - 0.69);
        const chevron = Math.sin((v * 26 + Math.abs(sideSign) * 18) * Math.PI * 2);
        const rutDepth = trackBand * (0.28 + 0.14 * chevron) * (isMud ? 1.45 : 1.0);

        const h = n1 * 0.62 + grit * 0.14 - rutDepth;
        hField[y * size + x] = h;

        const idx = (y * size + x) * 4;
        if (isMud) {
          const damp = 0.55 + 0.45 * n1 - rutDepth * 0.35;
          albedo[idx] = clamp255(78 * damp + grit * 14);
          albedo[idx + 1] = clamp255(52 * damp + grit * 10);
          albedo[idx + 2] = clamp255(38 * damp + grit * 8);
          albedo[idx + 3] = 255;

          // Glossy wet mud ruts vs damp mud ridges
          const rVal = Math.max(0.16, Math.min(0.62, 0.46 - trackBand * 0.24 + n1 * 0.14));
          const rb = clamp255(rVal * 255);
          rough[idx] = rb; rough[idx + 1] = rb; rough[idx + 2] = rb; rough[idx + 3] = 255;
        } else {
          // Sun-baked ochre/terracotta desert gravel with darker tire ruts
          const shoulder = Math.min(1, Math.abs(u - 0.5) * 2.1);
          const shade = 0.72 + 0.34 * n1 - rutDepth * 0.32;
          albedo[idx] = clamp255((168 + shoulder * 22) * shade + grit * 18);
          albedo[idx + 1] = clamp255((106 + shoulder * 10) * shade + grit * 12);
          albedo[idx + 2] = clamp255((68 + shoulder * 4) * shade + grit * 8);
          albedo[idx + 3] = 255;

          const rVal = Math.max(0.64, Math.min(0.95, 0.84 - trackBand * 0.12 + grit * 0.08));
          const rb = clamp255(rVal * 255);
          rough[idx] = rb; rough[idx + 1] = rb; rough[idx + 2] = rb; rough[idx + 3] = 255;
        }

        const aoVal = clamp255((1.0 - rutDepth * 0.65 - (1 - n1) * 0.12) * 255);
        ao[idx] = aoVal; ao[idx + 1] = aoVal; ao[idx + 2] = aoVal; ao[idx + 3] = 255;
      }
    }

    const normalData = buildNormalFromHeight(hField, size, isMud ? 4.4 : 3.2);
    const repY = isMud ? 6 : 42;
    return {
      map: makeDataTexture(THREE, albedo, size, size, 1, repY, true),
      normalMap: makeDataTexture(THREE, normalData, size, size, 1, repY, false),
      roughnessMap: makeDataTexture(THREE, rough, size, size, 1, repY, false),
      aoMap: makeDataTexture(THREE, ao, size, size, 1, repY, false)
    };
  }

  function createRedRockMaterialSet(THREE, size) {
    const albedo = new Uint8Array(size * size * 4);
    const rough = new Uint8Array(size * size * 4);
    const hField = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = fbm2D(u, v, 6, 4, 419);
        const strata = Math.sin((v * 14 + n * 1.8) * Math.PI * 2) * 0.5 + 0.5;
        const fracture = fbm2D(u, v, 16, 2, 773);
        hField[y * size + x] = strata * 0.55 + fracture * 0.45;

        const idx = (y * size + x) * 4;
        const warm = 0.68 + 0.32 * strata;
        albedo[idx] = clamp255(156 * warm + fracture * 26);
        albedo[idx + 1] = clamp255(74 * warm + fracture * 14);
        albedo[idx + 2] = clamp255(46 * warm + fracture * 10);
        albedo[idx + 3] = 255;

        // Towering matte red-rock cliffs (high roughness 0.84 - 0.97)
        const rb = clamp255((0.84 + 0.13 * fracture) * 255);
        rough[idx] = rb; rough[idx + 1] = rb; rough[idx + 2] = rb; rough[idx + 3] = 255;
      }
    }

    const normalData = buildNormalFromHeight(hField, size, 4.0);
    return {
      map: makeDataTexture(THREE, albedo, size, size, 2, 2, true),
      normalMap: makeDataTexture(THREE, normalData, size, size, 2, 2, false),
      roughnessMap: makeDataTexture(THREE, rough, size, size, 2, 2, false)
    };
  }

  function createSunsetSkyAndPMREM(THREE, renderer, scene, profile) {
    const w = profile.hdriWidth;
    const h = profile.hdriHeight;
    const data = new Uint8Array(w * h * 4);
    const sunDir = new THREE.Vector3(-0.62, 0.24, -0.75).normalize();

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const theta = v * Math.PI;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const phi = u * Math.PI * 2;
        const dx = sinT * Math.cos(phi);
        const dy = cosT;
        const dz = sinT * Math.sin(phi);

        let r, g, b;
        if (dy >= 0) {
          const elev = Math.pow(dy, 0.52);
          // Dusk gradient: burnt copper horizon -> violet-indigo zenith
          r = 238 * (1 - elev) + 26 * elev;
          g = 112 * (1 - elev) + 34 * elev;
          b = 62 * (1 - elev) + 74 * elev;
          const sunDot = Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z);
          const halo = Math.pow(sunDot, 12) * 145 + Math.pow(sunDot, 96) * 210;
          r += halo * 1.05;
          g += halo * 0.72;
          b += halo * 0.36;
        } else {
          // Warm bounced canyon ground radiance
          const gFade = Math.min(1, -dy * 2.4);
          r = 128 * (1 - gFade) + 52 * gFade;
          g = 68 * (1 - gFade) + 28 * gFade;
          b = 42 * (1 - gFade) + 22 * gFade;
        }

        const idx = (y * w + x) * 4;
        data[idx] = clamp255(r);
        data[idx + 1] = clamp255(g);
        data[idx + 2] = clamp255(b);
        data[idx + 3] = 255;
      }
    }

    const eqTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.SRGBColorSpace) eqTex.colorSpace = THREE.SRGBColorSpace;
    eqTex.needsUpdate = true;

    let envRT = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      envRT = pmrem.fromEquirectangular(eqTex);
      scene.environment = envRT.texture;
      pmrem.dispose();
    } catch (_err) {
      scene.environment = eqTex;
    }

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: sunDir.clone() }
      },
      vertexShader: [
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldDir = normalize(position);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uSunDir;',
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vec3 d = normalize(vWorldDir);',
        '  float h = clamp(d.y, 0.0, 1.0);',
        '  vec3 horizon = vec3(0.93, 0.43, 0.22);',
        '  vec3 mid = vec3(0.45, 0.20, 0.28);',
        '  vec3 zenith = vec3(0.08, 0.11, 0.22);',
        '  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, h));',
        '  col = mix(col, zenith, smoothstep(0.24, 0.82, h));',
        '  float sunAmt = max(dot(d, uSunDir), 0.0);',
        '  col += vec3(1.0, 0.68, 0.32) * pow(sunAmt, 14.0) * 0.65;',
        '  col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 180.0) * 1.4;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), skyMat);
    scene.add(skyDome);
    scene.fog = new THREE.FogExp2(0x3a201b, 0.0046);

    return { skyDome: skyDome, envRT: envRT, sunDir: sunDir };
  }

  function createPlanarCreekReflection(THREE, profile) {
    const rt = new THREE.WebGLRenderTarget(profile.reflSize, profile.reflSize, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat
    });
    const reflCam = new THREE.PerspectiveCamera(60, 1, 0.5, 420);
    let frameCounter = 0;

    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uReflTex: { value: rt.texture },
        uDeepColor: { value: new THREE.Color(0x19343b) },
        uShallowColor: { value: new THREE.Color(0x4c6b66) },
        uSkyTint: { value: new THREE.Color(0xf59e6b) }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec4 vClipPos;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  vClipPos = projectionMatrix * viewMatrix * wp;',
        '  gl_Position = vClipPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform sampler2D uReflTex;',
        'uniform vec3 uDeepColor;',
        'uniform vec3 uShallowColor;',
        'uniform vec3 uSkyTint;',
        'varying vec2 vUv;',
        'varying vec4 vClipPos;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vec2 ndc = (vClipPos.xy / max(0.0001, vClipPos.w)) * 0.5 + 0.5;',
        '  float rip = sin(vWorldPos.x * 1.9 + uTime * 3.1) * 0.008 + cos(vWorldPos.z * 2.3 - uTime * 2.6) * 0.008;',
        '  vec2 rUv = clamp(vec2(ndc.x + rip, 1.0 - ndc.y + rip), 0.01, 0.99);',
        '  vec3 refl = texture2D(uReflTex, rUv).rgb;',
        '  float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);',
        '  vec3 base = mix(uShallowColor, uDeepColor, edge);',
        '  vec3 col = mix(base, refl * 0.88 + uSkyTint * 0.22, 0.68);',
        '  float spec = pow(max(0.0, sin(vWorldPos.x * 0.7 + vWorldPos.z * 0.5 + uTime * 2.0)), 8.0) * 0.22;',
        '  gl_FragColor = vec4(col + vec3(spec * 1.1, spec * 0.85, spec * 0.55), 0.86);',
        '}'
      ].join('\n')
    });

    function update(renderer, scene, mainCam, waterY, waterMeshes, enabled, timeSec) {
      waterMat.uniforms.uTime.value = timeSec;
      if (!enabled || !waterMeshes.length) return;
      frameCounter++;
      if (frameCounter % profile.reflInterval !== 0) return;

      reflCam.fov = mainCam.fov;
      reflCam.aspect = mainCam.aspect;
      reflCam.position.set(mainCam.position.x, 2 * waterY - mainCam.position.y, mainCam.position.z);
      const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(mainCam.quaternion);
      lookDir.y = -lookDir.y;
      reflCam.lookAt(
        reflCam.position.x + lookDir.x * 25,
        reflCam.position.y + lookDir.y * 25,
        reflCam.position.z + lookDir.z * 25
      );
      reflCam.updateProjectionMatrix();

      for (let i = 0; i < waterMeshes.length; i++) waterMeshes[i].visible = false;
      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.render(scene, reflCam);
      renderer.setRenderTarget(prevTarget);
      for (let i = 0; i < waterMeshes.length; i++) waterMeshes[i].visible = true;
    }

    return { waterMat: waterMat, renderTarget: rt, update: update };
  }

  function createVolumetricHeadlights(THREE) {
    const group = new THREE.Group();
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1cc) },
        uIntensity: { value: 0.42 }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uIntensity;',
        'varying vec2 vUv;',
        'void main() {',
        '  float fade = pow(1.0 - vUv.y, 1.85);',
        '  float soft = sin(vUv.x * 3.14159);',
        '  gl_FragColor = vec4(uColor, fade * soft * uIntensity);',
        '}'
      ].join('\n')
    });

    const coneGeo = new THREE.ConeGeometry(2.15, 16.5, 14, 1, true);
    coneGeo.translate(0, -8.25, 0);
    coneGeo.rotateX(-Math.PI / 2);

    const leftBeam = new THREE.Mesh(coneGeo, beamMat);
    leftBeam.position.set(-0.72, 0.72, 2.15);
    const rightBeam = new THREE.Mesh(coneGeo, beamMat);
    rightBeam.position.set(0.72, 0.72, 2.15);
    group.add(leftBeam, rightBeam);
    return { group: group, material: beamMat };
  }

  function createParticleSystem(THREE, scene, maxCount) {
    const positions = new Float32Array(maxCount * 3);
    const colors = new Float32Array(maxCount * 3);
    const particles = [];
    for (let i = 0; i < maxCount; i++) {
      particles.push({
        active: false, life: 0, maxLife: 1,
        x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
        r: 0.8, g: 0.55, b: 0.35, gravity: 4.5
      });
      positions[i * 3 + 1] = -999;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.85,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    let cursor = 0;

    function spawn(x, y, z, vx, vy, vz, r, g, b, maxLife, gravity) {
      const p = particles[cursor];
      cursor = (cursor + 1) % maxCount;
      p.active = true;
      p.life = 0;
      p.maxLife = maxLife || 0.7;
      p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.r = r; p.g = g; p.b = b;
      p.gravity = typeof gravity === 'number' ? gravity : 4.0;
    }

    function burst(x, y, z, kind, count) {
      const n = Math.min(count || 12, 24);
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (kind === 'spark' ? 9 : 5) * (0.4 + Math.random() * 0.8);
        const vy = (kind === 'spark' ? 6.5 : 4.2) * (0.4 + Math.random() * 0.8);
        if (kind === 'spark') {
          spawn(x, y, z, Math.cos(ang) * spd, vy, Math.sin(ang) * spd, 1.0, 0.72, 0.2, 0.42 + Math.random() * 0.25, 14.0);
        } else if (kind === 'debris') {
          spawn(x, y, z, Math.cos(ang) * spd, vy + 1.5, Math.sin(ang) * spd, 0.62, 0.38, 0.22, 0.75 + Math.random() * 0.35, 16.0);
        } else if (kind === 'water') {
          spawn(x, y, z, Math.cos(ang) * spd * 0.7, vy * 0.8, Math.sin(ang) * spd * 0.7, 0.65, 0.88, 0.96, 0.48, 11.0);
        } else if (kind === 'mud') {
          spawn(x, y, z, Math.cos(ang) * spd * 0.6, vy * 0.6, Math.sin(ang) * spd * 0.6, 0.34, 0.22, 0.14, 0.55, 12.0);
        } else {
          // Desert gravel dust plume
          spawn(x, y, z, Math.cos(ang) * spd * 0.45, 1.2 + Math.random() * 1.4, Math.sin(ang) * spd * 0.45, 0.76, 0.52, 0.36, 0.65, -0.5);
        }
      }
    }

    function update(dt) {
      const posAttr = geo.attributes.position;
      const colAttr = geo.attributes.color;
      for (let i = 0; i < maxCount; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          posAttr.array[i * 3 + 1] = -999;
          continue;
        }
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.1) { p.y = 0.1; p.vy *= -0.35; }
        const fade = 1 - p.life / p.maxLife;
        posAttr.array[i * 3] = p.x;
        posAttr.array[i * 3 + 1] = p.y;
        posAttr.array[i * 3 + 2] = p.z;
        colAttr.array[i * 3] = p.r * fade;
        colAttr.array[i * 3 + 1] = p.g * fade;
        colAttr.array[i * 3 + 2] = p.b * fade;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    return { spawn: spawn, burst: burst, update: update, points: points };
  }

  global.CanyonRealism = {
    FEATURE_LIST: FEATURE_LIST,
    detectRendererProfile: detectRendererProfile,
    createTrackMaterialSet: createTrackMaterialSet,
    createRedRockMaterialSet: createRedRockMaterialSet,
    createSunsetSkyAndPMREM: createSunsetSkyAndPMREM,
    createPlanarCreekReflection: createPlanarCreekReflection,
    createVolumetricHeadlights: createVolumetricHeadlights,
    createParticleSystem: createParticleSystem
  };
})(window);
