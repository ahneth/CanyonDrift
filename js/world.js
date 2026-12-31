/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/world.js | Author: Elena Park (16), Aria Vance-Sato (14) & Kai Lindqvist (17) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-01, CD-001-03) — Dusk Desert Canyon Switchback World, Player Interceptor Rig, AI Raider Escorts, Armored Convoy Truck, Destructible Barricades & Glowing Fuel/Relic Beacons */
(function (global) {
  'use strict';

  const SECTOR_NAMES = Object.freeze([
    'Sector 1: Rustwind Switchback',
    'Sector 2: Ochre Mud Flats',
    'Sector 3: Mirror Creek Gorge',
    'Sector 4: Relic Ridge Run'
  ]);

  function buildTrackCurve(THREE) {
    // Winding dusk desert canyon switchback closed loop (~940m)
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(24, 0, 58),
      new THREE.Vector3(78, 0, 102),
      new THREE.Vector3(132, 0, 74),
      new THREE.Vector3(168, 0, 18),
      new THREE.Vector3(196, 0, -48),
      new THREE.Vector3(154, 0, -118),
      new THREE.Vector3(86, 0, -152),
      new THREE.Vector3(12, 0, -134),
      new THREE.Vector3(-48, 0, -168),
      new THREE.Vector3(-124, 0, -142),
      new THREE.Vector3(-156, 0, -76),
      new THREE.Vector3(-112, 0, -18),
      new THREE.Vector3(-56, 0, -28)
    ];
    function catmull(p0, p1, p2, p3, u) {
      const u2 = u * u;
      const u3 = u2 * u;
      return 0.5 * (
        (2 * p1) +
        (-p0 + p2) * u +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * u3
      );
    }
    const n = pts.length;
    function getPointAt(t) {
      const wrapped = ((t % 1) + 1) % 1;
      const scaled = wrapped * n;
      const i1 = Math.floor(scaled) % n;
      const u = scaled - Math.floor(scaled);
      const p0 = pts[(i1 - 1 + n) % n];
      const p1 = pts[i1];
      const p2 = pts[(i1 + 1) % n];
      const p3 = pts[(i1 + 2) % n];
      return new THREE.Vector3(
        catmull(p0.x, p1.x, p2.x, p3.x, u),
        catmull(p0.y, p1.y, p2.y, p3.y, u),
        catmull(p0.z, p1.z, p2.z, p3.z, u)
      );
    }
    function getTangentAt(t) {
      const eps = 0.0005;
      const a = getPointAt(t - eps);
      const b = getPointAt(t + eps);
      return b.sub(a).normalize();
    }
    return { getPointAt: getPointAt, getTangentAt: getTangentAt };
  }

  function createCanyonWorld(THREE, scene, realism, profile) {
    const curve = buildTrackCurve(THREE);
    const roadHalfWidth = 9.5;
    const samples = 240;
    const samplePoints = [];
    const sampleTangents = [];
    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      samplePoints.push(curve.getPointAt(t));
      sampleTangents.push(curve.getTangentAt(t).normalize());
    }

    // Procedural PBR Material Sets
    const gravelSet = realism.createTrackMaterialSet(THREE, profile.texSize, 'gravel');
    const mudSet = realism.createTrackMaterialSet(THREE, profile.texSize, 'mud');
    const rockSet = realism.createRedRockMaterialSet(THREE, profile.texSize);

    // Desert canyon floor base
    const desertMat = new THREE.MeshStandardMaterial({
      color: 0x8f4d32,
      roughness: 0.94,
      metalness: 0.02
    });
    const desertFloor = new THREE.Mesh(new THREE.PlaneGeometry(980, 980), desertMat);
    desertFloor.rotation.x = -Math.PI / 2;
    desertFloor.position.y = -0.18;
    desertFloor.receiveShadow = true;
    scene.add(desertFloor);

    // Extrude canyon switchback road ribbon
    const roadPos = [];
    const roadNorm = [];
    const roadUv = [];
    const roadIdx = [];
    for (let i = 0; i <= samples; i++) {
      const idx = i % samples;
      const p = samplePoints[idx];
      const tan = sampleTangents[idx];
      const sideX = -tan.z;
      const sideZ = tan.x;
      const lx = p.x - sideX * roadHalfWidth;
      const lz = p.z - sideZ * roadHalfWidth;
      const rx = p.x + sideX * roadHalfWidth;
      const rz = p.z + sideZ * roadHalfWidth;
      roadPos.push(lx, 0.02, lz, rx, 0.02, rz);
      roadNorm.push(0, 1, 0, 0, 1, 0);
      const vCoord = i / samples;
      roadUv.push(0, vCoord, 1, vCoord);
      if (i < samples) {
        const b = i * 2;
        roadIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(roadPos), 3));
    roadGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(roadNorm), 3));
    roadGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(roadUv), 2));
    roadGeo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(roadUv), 2));
    roadGeo.setIndex(roadIdx);

    const roadMat = new THREE.MeshStandardMaterial({
      map: gravelSet.map,
      normalMap: gravelSet.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: gravelSet.roughnessMap,
      aoMap: gravelSet.aoMap,
      aoMapIntensity: 0.72,
      roughness: 1.0,
      metalness: 0.04
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Surface zones along spline t in [0..1): Mud in Sector 2 (0.26..0.44), Shallow Creek in Sector 3 (0.54..0.67)
    const mudMat = new THREE.MeshStandardMaterial({
      map: mudSet.map,
      normalMap: mudSet.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: mudSet.roughnessMap,
      aoMap: mudSet.aoMap,
      roughness: 0.9,
      metalness: 0.08
    });

    function addTrackOverlay(tStart, tEnd, yOff, mat, widthScale) {
      const iStart = Math.floor(tStart * samples);
      const iEnd = Math.floor(tEnd * samples);
      const pos = [];
      const norm = [];
      const uv = [];
      const idxs = [];
      let seg = 0;
      for (let i = iStart; i <= iEnd; i++) {
        const idx = i % samples;
        const p = samplePoints[idx];
        const tan = sampleTangents[idx];
        const sx = -tan.z * (roadHalfWidth * widthScale);
        const sz = tan.x * (roadHalfWidth * widthScale);
        pos.push(p.x - sx, yOff, p.z - sz, p.x + sx, yOff, p.z + sz);
        norm.push(0, 1, 0, 0, 1, 0);
        const vv = (i - iStart) / Math.max(1, iEnd - iStart);
        uv.push(0, vv, 1, vv);
        if (i < iEnd) {
          const b = seg * 2;
          idxs.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
        seg++;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(norm), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      g.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uv), 2));
      g.setIndex(idxs);
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    }

    addTrackOverlay(0.26, 0.44, 0.055, mudMat, 0.92);

    // Shallow reflective creek crossing & puddles (planar reflection)
    const creekReflection = realism.createPlanarCreekReflection(THREE, profile);
    const waterMeshes = [];
    const creekMesh = addTrackOverlay(0.54, 0.67, 0.075, creekReflection.waterMat, 1.08);
    waterMeshes.push(creekMesh);

    // Towering Matte Red-Rock Canyon Cliffs & Weathered Steel Guardrails
    const cliffMat = new THREE.MeshStandardMaterial({
      map: rockSet.map,
      normalMap: rockSet.normalMap,
      roughnessMap: rockSet.roughnessMap,
      roughness: 1.0,
      metalness: 0.02
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x6f594c,
      roughness: 0.62,
      metalness: 0.72
    });
    const cliffGeo = new THREE.BoxGeometry(1, 1, 1);
    const railGeo = new THREE.BoxGeometry(0.25, 0.65, 3.6);

    for (let i = 0; i < samples; i += 3) {
      const p = samplePoints[i];
      const tan = sampleTangents[i];
      const sideX = -tan.z;
      const sideZ = tan.x;
      const yaw = Math.atan2(tan.x, tan.z);

      // Left & Right Canyon Buttes/Cliffs
      for (let side = -1; side <= 1; side += 2) {
        const seed = (i * 17 + (side > 0 ? 53 : 11)) % 97;
        const dist = roadHalfWidth + 13 + (seed % 14);
        const h = 18 + (seed % 26);
        const w = 12 + (seed % 12);
        const d = 14 + ((seed * 3) % 14);
        const cliff = new THREE.Mesh(cliffGeo, cliffMat);
        cliff.scale.set(w, h, d);
        cliff.position.set(p.x + sideX * dist * side, h * 0.45 - 0.5, p.z + sideZ * dist * side);
        cliff.rotation.y = yaw + (seed % 7) * 0.12;
        cliff.castShadow = i % 9 === 0;
        cliff.receiveShadow = true;
        scene.add(cliff);
      }

      // Weathered Steel Guardrails on alternating bends
      if (i % 6 === 0) {
        const side = (i % 12 === 0) ? 1 : -1;
        const rail = new THREE.Mesh(railGeo, steelMat);
        rail.position.set(p.x + sideX * (roadHalfWidth + 0.65) * side, 0.52, p.z + sideZ * (roadHalfWidth + 0.65) * side);
        rail.rotation.y = yaw;
        rail.castShadow = true;
        scene.add(rail);
      }
    }

    // Destructible Wooden Barricades
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.88, metalness: 0.05 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.1 });
    const barricades = [];
    const barricadeTs = [0.09, 0.19, 0.33, 0.47, 0.61, 0.74, 0.86, 0.94];
    barricadeTs.forEach(function (tVal, bIdx) {
      const p = curve.getPointAt(tVal);
      const tan = curve.getTangentAt(tVal).normalize();
      const sideX = -tan.z;
      const sideZ = tan.x;
      const offset = (bIdx % 2 === 0 ? -1 : 1) * 2.4;
      const grp = new THREE.Group();
      const plank1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 0.35), woodMat);
      plank1.position.y = 1.05;
      const plank2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 0.36), stripeMat);
      plank2.position.y = 0.58;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 0.28), woodMat);
      postL.position.set(-1.85, 0.72, 0);
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 0.28), woodMat);
      postR.position.set(1.85, 0.72, 0);
      grp.add(plank1, plank2, postL, postR);
      grp.position.set(p.x + sideX * offset, 0.02, p.z + sideZ * offset);
      grp.rotation.y = Math.atan2(tan.x, tan.z);
      scene.add(grp);
      barricades.push({
        id: 'bar_' + bIdx,
        mesh: grp,
        x: grp.position.x,
        z: grp.position.z,
        intact: true,
        respawnTimer: 0
      });
    });

    // Collectible Glowing Fuel Cells & Relic Loot Crates with tall cyan-gold sky beacons
    const pickups = [];
    const pickupGeo = new THREE.BoxGeometry(1.15, 0.95, 1.15);
    const beaconGeo = new THREE.CylinderGeometry(0.14, 0.42, 16, 8, 1, true);

    function spawnPickup(x, z, type, extra) {
      const isRelic = type === 'relic';
      const colorHex = isRelic ? 0x38bdf8 : (type === 'scrap' ? 0xf97316 : 0xf59e0b);
      const grp = new THREE.Group();
      const box = new THREE.Mesh(pickupGeo, new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: isRelic ? 0.85 : 0.55,
        roughness: 0.3,
        metalness: 0.45
      }));
      box.position.y = 0.72;
      const beacon = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({
        color: isRelic ? 0x38bdf8 : 0xfbbf24,
        transparent: true,
        opacity: isRelic ? 0.34 : 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      }));
      beacon.position.y = 8.4;
      grp.add(box, beacon);
      grp.position.set(x, 0.02, z);
      scene.add(grp);

      const entry = {
        id: 'pk_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 9999),
        type: type,
        x: x,
        z: z,
        mesh: grp,
        box: box,
        active: true,
        respawnable: Boolean(extra && extra.respawnable),
        respawnTimer: 0,
        minRarityIndex: (extra && extra.minRarityIndex) || 0
      };
      pickups.push(entry);
      return entry;
    }

    // Seed glowing canyon Fuel Cells & Relic Crates around the track
    const fuelTs = [0.06, 0.16, 0.28, 0.40, 0.52, 0.65, 0.77, 0.89];
    fuelTs.forEach(function (tVal, idx) {
      const p = curve.getPointAt(tVal);
      const tan = curve.getTangentAt(tVal).normalize();
      const offset = (idx % 2 === 0 ? 1 : -1) * 3.1;
      spawnPickup(p.x - tan.z * offset, p.z + tan.x * offset, 'fuel', { respawnable: true });
    });
    const relicTs = [0.22, 0.49, 0.72, 0.93];
    relicTs.forEach(function (tVal, idx) {
      const p = curve.getPointAt(tVal);
      const tan = curve.getTangentAt(tVal).normalize();
      const offset = (idx % 2 === 0 ? -1 : 1) * 3.6;
      spawnPickup(p.x - tan.z * offset, p.z + tan.x * offset, 'relic', { respawnable: true, minRarityIndex: idx >= 2 ? 1 : 0 });
    });

    // Articulated 3D Player Interceptor Rig
    function buildPlayerRig() {
      const root = new THREE.Group();
      const chassisGroup = new THREE.Group();
      root.add(chassisGroup);

      // Contact AO Shadow Disc
      const shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 5.2),
        new THREE.MeshBasicMaterial({ color: 0x090605, transparent: true, opacity: 0.48, depthWrite: false })
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.05;
      root.add(shadowDisc);

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.38, metalness: 0.76 });
      const accentMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.5 });
      const cageMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.8 });
      const cannonMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.38, roughness: 0.3, metalness: 0.75 });

      // Lower armored hull
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.25), bodyMat);
      hull.position.set(0, 0.78, 0);
      hull.castShadow = true;
      chassisGroup.add(hull);

      // Sloped hood + armored ramming plow
      const plow = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.48, 0.65), cageMat);
      plow.position.set(0, 0.62, 2.24);
      plow.rotation.x = 0.25;
      plow.castShadow = true;
      chassisGroup.add(plow);

      // Cabin & Roll Cage
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.62, 1.85), bodyMat);
      cabin.position.set(0, 1.38, -0.35);
      cabin.castShadow = true;
      chassisGroup.add(cabin);

      // Glowing Turbo Core strip & dual exhausts
      const turboCore = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.85), accentMat);
      turboCore.position.set(0, 1.18, -1.65);
      chassisGroup.add(turboCore);

      // Roof-mounted Pulse Cannon Turret
      const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.28, 10), cageMat);
      turretBase.position.set(0, 1.78, -0.25);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.65, 8), cannonMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 1.88, 0.55);
      chassisGroup.add(turretBase, barrel);

      // Tail Brake Lights
      const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 });
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.12), tailMat);
      tailL.position.set(-0.68, 0.92, -2.14);
      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.12), tailMat);
      tailR.position.set(0.68, 0.92, -2.14);
      chassisGroup.add(tailL, tailR);

      // Volumetric Headlights
      const headlights = realism.createVolumetricHeadlights(THREE);
      chassisGroup.add(headlights.group);

      // 4 Independent Spring-Damper Wheels (FL, FR, RL, RR)
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.08 });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.78 });
      const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.44, 14);
      wheelGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.46, 10);
      rimGeo.rotateZ(Math.PI / 2);

      const wheelCoords = [
        [-1.18, 0.52, 1.38],  // FL
        [1.18, 0.52, 1.38],   // FR
        [-1.18, 0.52, -1.38], // RL
        [1.18, 0.52, -1.38]   // RR
      ];
      const wheels = wheelCoords.map(function (c) {
        const pivot = new THREE.Group();
        pivot.position.set(c[0], c[1], c[2]);
        const spinMesh = new THREE.Group();
        const tire = new THREE.Mesh(wheelGeo, tireMat);
        tire.castShadow = true;
        const rim = new THREE.Mesh(rimGeo, rimMat);
        spinMesh.add(tire, rim);
        pivot.add(spinMesh);
        root.add(pivot);
        return { pivot: pivot, spinMesh: spinMesh, baseY: c[1] };
      });

      scene.add(root);
      return {
        root: root,
        chassisGroup: chassisGroup,
        wheels: wheels,
        headlights: headlights,
        accentMat: accentMat,
        cannonMat: cannonMat,
        rimMat: rimMat
      };
    }

    const playerRig = buildPlayerRig();

    // AI Raider Escort Rigs (4) + Heavy Armored Convoy Truck (1)
    const enemies = [];
    const raiderMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.52, metalness: 0.65 });
    const convoyMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.48, metalness: 0.78 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.55 });

    function createEnemy(id, kind, startT) {
      const isConvoy = kind === 'convoy';
      const grp = new THREE.Group();
      const bodyW = isConvoy ? 3.2 : 2.0;
      const bodyH = isConvoy ? 2.4 : 0.92;
      const bodyL = isConvoy ? 8.2 : 4.0;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW, bodyH, bodyL),
        isConvoy ? convoyMat : raiderMat
      );
      mesh.position.y = bodyH * 0.5 + 0.42;
      mesh.castShadow = true;
      grp.add(mesh);

      const beacon = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.65, 0.28, 0.45), hazardMat);
      beacon.position.set(0, bodyH + 0.56, 0);
      grp.add(beacon);

      const p = curve.getPointAt(startT);
      const tan = curve.getTangentAt(startT).normalize();
      grp.position.set(p.x, 0.02, p.z);
      grp.rotation.y = Math.atan2(tan.x, tan.z);
      scene.add(grp);

      return {
        id: id,
        kind: kind,
        name: isConvoy ? 'Armored Convoy Truck' : 'Raider Escort Rig',
        mesh: grp,
        t: startT,
        x: p.x,
        z: p.z,
        vx: 0,
        vz: 0,
        yaw: Math.atan2(tan.x, tan.z),
        laneOffset: isConvoy ? 0 : ((enemies.length % 2 === 0 ? -1 : 1) * 3.2),
        cruiseSpeed: isConvoy ? 11.5 : 15.5,
        radius: isConvoy ? 3.8 : 2.35,
        mass: isConvoy ? 2.8 : 1.15,
        hp: isConvoy ? 160 : 65,
        maxHp: isConvoy ? 160 : 65,
        alive: true,
        respawnTimer: 0
      };
    }

    enemies.push(createEnemy('raider_1', 'raider', 0.14));
    enemies.push(createEnemy('raider_2', 'raider', 0.36));
    enemies.push(createEnemy('raider_3', 'raider', 0.60));
    enemies.push(createEnemy('raider_4', 'raider', 0.82));
    enemies.push(createEnemy('convoy_boss', 'convoy', 0.48));

    function getNearestTrackInfo(x, z) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < samples; i++) {
        const p = samplePoints[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
      const t = bestIdx / samples;
      const p = samplePoints[bestIdx];
      const tan = sampleTangents[bestIdx];
      const dist = Math.sqrt(bestDistSq);
      let surface = 'gravel';
      if (t >= 0.26 && t <= 0.44) surface = 'mud';
      else if (t >= 0.54 && t <= 0.67) surface = 'creek';
      const sectorIndex = Math.min(3, Math.floor(t * 4));
      return {
        t: t,
        point: p,
        tangent: tan,
        distFromCenter: dist,
        surface: surface,
        sectorIndex: sectorIndex,
        sectorName: SECTOR_NAMES[sectorIndex]
      };
    }

    return {
      curve: curve,
      roadHalfWidth: roadHalfWidth,
      playerRig: playerRig,
      enemies: enemies,
      barricades: barricades,
      pickups: pickups,
      waterMeshes: waterMeshes,
      creekReflection: creekReflection,
      spawnPickup: spawnPickup,
      getNearestTrackInfo: getNearestTrackInfo,
      SECTOR_NAMES: SECTOR_NAMES
    };
  }

  global.CanyonWorld = {
    SECTOR_NAMES: SECTOR_NAMES,
    createCanyonWorld: createCanyonWorld
  };
})(window);
