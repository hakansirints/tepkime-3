import * as THREE from 'three';

/* Precipitate visuals in the receiving beaker's local frame, driven by
 * MebiStoichiometry snapshots (formed / suspended / settled mmol):
 *  - nucleation particles born at the mixing zone as the solid forms, with a
 *    morphology per type (curdy clumps, glittering plates, needles, translucent
 *    gel, fine powder, dark fines, redox sludge);
 *  - a turbidity volume whose density follows the suspended amount and which
 *    clears from the top as the solid settles (supernatant);
 *  - a sediment bed whose height is proportional to the settled amount and to
 *    the type's bed volume (gels are loose and tall, AgCl curds dense). */
const BED_UNITS_PER_MMOL = .0075;          // local height per mmol × bed-volume factor
const TYPES = {
  curdy:   { geo: 'clump',  size: [.010, .022], opacity: 1,   rough: .9,  metal: 0,   sink: .12, turb: 1.1 },
  flake:   { geo: 'plate',  size: [.008, .016], opacity: 1,   rough: .25, metal: .35, sink: .07, turb: .8 },
  needle:  { geo: 'needle', size: [.006, .013], opacity: 1,   rough: .5,  metal: .05, sink: .09, turb: .45 },
  gel:     { geo: 'blob',   size: [.010, .022], opacity: .5,  rough: .7,  metal: 0,   sink: .035, turb: .9 },
  milky:   { geo: 'grain',  size: [.004, .008], opacity: 1,   rough: .95, metal: 0,   sink: .03, turb: 1.4 },
  dark:    { geo: 'grain',  size: [.005, .010], opacity: 1,   rough: .8,  metal: .1,  sink: .08, turb: 1.6 },
  redox:   { geo: 'clump',  size: [.007, .015], opacity: 1,   rough: .9,  metal: 0,   sink: .07, turb: 1.3 },
  coating: { geo: 'grain',  size: [.003, .006], opacity: 1,   rough: .9,  metal: 0,   sink: .05, turb: .15 }
};

export function geometryFor(kind) {
  if (kind === 'plate') return new THREE.CylinderGeometry(1, 1, .16, 6);
  if (kind === 'needle') return new THREE.BoxGeometry(.22, 1.8, .22);
  if (kind === 'blob') {             // irregular, lumpy gel flocs rather than smooth balls
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + .22 * Math.sin(p.getX(i) * 5.1) * Math.cos(p.getY(i) * 4.3 + p.getZ(i) * 3.7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .8, p.getZ(i) * k); }
    g.computeVertexNormals(); return g;
  }
  if (kind === 'clump') {            // angular, uneven lumps: a smooth white ball would read as a gas bubble
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .3 * Math.sin(x * 9.1 + 1) * Math.cos(y * 7.7) + .2 * Math.sin(z * 11 + x * 3); p.setXYZ(i, x * k, y * k * .72, z * k); }
    g.computeVertexNormals(); return g;
  }
  return new THREE.IcosahedronGeometry(1, 0);
}

function turbidityMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uDensity: { value: 0 }, uClear: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { vH = position.y + .5; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uDensity; uniform float uClear; uniform float uTime;
      varying float vH; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        // Settling clears the liquid from the top: the front moves down with uClear.
        float front = 1.0 - uClear;
        float body = smoothstep(front + .06, front - .04, vH);
        float lower = mix(1.0, 1.35, 1.0 - vH);                       // denser toward the bed
        float swirl = .85 + .15 * sin(vP.x * 40.0 + uTime * .7) * sin(vP.z * 37.0 - uTime * .5);
        float facing = .55 + .45 * abs(dot(normalize(vN), normalize(vV)));  // longer path through the centre
        float a = clamp(uDensity * body * lower * swirl * facing, 0.0, .92);
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function createPrecipitate(parent, vessel, options = {}) {
  const cap = options.mobile ? 60 : 120;
  const meshes = {}, materials = {};
  for (const kind of ['plate', 'needle', 'blob', 'clump', 'grain']) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .9, metalness: 0, transparent: true, opacity: 1 });
    const mesh = new THREE.InstancedMesh(geometryFor(kind), m, cap);
    mesh.name = 'precipitate-' + kind; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 3;
    parent.add(mesh); meshes[kind] = mesh; materials[kind] = m;
  }
  const turbidity = new THREE.Mesh(new THREE.CylinderGeometry(vessel.innerRadius - .006, vessel.innerRadius - .006, 1, 48, 1, true), turbidityMaterial());
  turbidity.name = 'precipitate-turbidity'; turbidity.renderOrder = 3; turbidity.visible = false;
  parent.add(turbidity);
  const bed = vessel.sediment;
  const list = [], dummy = new THREE.Object3D();
  let random = seeded(23), lastVisible = 0, type = null, emitAcc = 0;

  function emit(env, n) {
    const t = TYPES[type];
    for (let k = 0; k < n && list.length < cap; k++) {
      // Born where the solutions meet, spreading outward with the mixing flow.
      const a = random() * 6.283, r = random() * env.innerRadius * .25;
      const ix = env.impact ? env.impact.x : 0, iz = env.impact ? env.impact.z : 0;
      const y = env.surfaceY - .01 - random() * (env.surfaceY - env.floorY) * .45;
      list.push({ x: ix + Math.cos(a) * r, y, z: iz + Math.sin(a) * r,
        vx: Math.cos(a) * (.04 + random() * .08), vz: Math.sin(a) * (.04 + random() * .08), vy: -.02,
        size: t.size[0] + random() * (t.size[1] - t.size[0]), rx: random() * 6.28, ry: random() * 6.28, spin: (random() - .5) * 2,
        age: 0, grow: 0, sink: t.sink * (.7 + random() * .6) });
    }
  }

  /* env: { dt, time, ppt (snapshot.ppt or null), surfaceY, floorY, bedBase, innerRadius, impact, liquid,
   *   haze (0..1 extra white turbidity from insoluble grains), reduced } → { bedTop } */
  function update(env) {
    const dt = Math.min(.1, Math.max(0, env.dt || 0)), ppt = env.ppt;
    const liquidHeight = Math.max(0, env.surfaceY - env.floorY);
    if (ppt && ppt.type !== type) { type = ppt.type; list.length = 0; }
    const t = ppt ? TYPES[ppt.type] : null;
    // Sediment bed: proportional to the settled amount.
    let bedTop = env.bedBase;
    if (ppt && ppt.settled > 1e-4 && t && ppt.type !== 'coating') {
      const h = Math.min(liquidHeight * .5, ppt.settled * ppt.bedVolume * BED_UNITS_PER_MMOL);
      bed.visible = true; bed.scale.y = Math.max(.002, h); bed.position.y = env.bedBase + h / 2;
      bed.material.color.set(ppt.color); bed.material.transparent = ppt.type === 'gel'; bed.material.opacity = ppt.type === 'gel' ? .82 : 1;
      bedTop = env.bedBase + h;
    } else bed.visible = false;
    // Turbidity: suspended concentration → optical density; clears from the top while settling.
    const susp = ppt ? ppt.concentration * 1000 : 0;                 // mmol/L suspended
    const density = (t ? (1 - Math.exp(-susp * .06)) * t.turb : 0) + (env.haze || 0) * .35;
    turbidity.visible = env.liquid && density > .004 && liquidHeight > .01;
    if (turbidity.visible) {
      const top = env.surfaceY - .003, bottom = bedTop + .001;
      turbidity.scale.y = Math.max(.001, top - bottom); turbidity.position.y = (top + bottom) / 2;
      const u = turbidity.material.uniforms;
      u.uColor.value.set(ppt ? ppt.color : '#ffffff'); u.uDensity.value = Math.min(.9, density);
      u.uClear.value = ppt && ppt.visible > 0 ? Math.min(.85, ppt.settled / ppt.visible) * .9 : 0; u.uTime.value = env.time || 0;
    }
    // Nucleation particles follow the formation rate.
    if (ppt && t && env.liquid && !env.reduced && ppt.type !== 'coating') {
      const formed = Math.max(0, ppt.visible - lastVisible);
      emitAcc += formed * 26 * (options.mobile ? .5 : 1) + dt * Math.min(6, ppt.suspended * 4);
      const n = Math.floor(emitAcc); emitAcc -= n; emit(env, n);
    }
    // A precipitate that dissolves again (e.g. Cu(OH)₂ in excess NH₃) loses the same share of its grains.
    if (ppt && lastVisible > 1e-6 && ppt.visible < lastVisible) {
      const share = ppt.visible <= 1e-4 ? 1 : (lastVisible - ppt.visible) / lastVisible;
      let drop = share >= 1 ? list.length : Math.round(list.length * share + random() - .5);
      while (drop-- > 0 && list.length) list.splice(Math.floor(random() * list.length), 1);
    }
    lastVisible = ppt ? ppt.visible : 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]; p.age += dt; p.grow = Math.min(1, p.age / .5);
      const drag = Math.exp(-dt * 2.2); p.vx *= drag; p.vz *= drag;
      p.vy += (-p.sink - p.vy) * (1 - Math.exp(-dt * 1.5));
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.spin * dt;
      const R = env.innerRadius - p.size * 1.5, r = Math.hypot(p.x, p.z);
      if (r > R) { p.x *= R / r; p.z *= R / r; p.vx *= -.3; p.vz *= -.3; }
      if (p.y - p.size <= bedTop || p.age > 14 || !ppt) list.splice(i, 1);
    }
    const kind = t ? t.geo : 'grain';
    for (const k of Object.keys(meshes)) meshes[k].count = 0;
    if (t) {
      const mesh = meshes[kind], m = materials[kind];
      m.color.set(ppt.color); if (kind === 'clump') m.color.multiplyScalar(.7);   // matte solid, a shade below the white haze
      m.roughness = t.rough; m.metalness = t.metal; m.opacity = t.opacity; m.depthWrite = t.opacity >= 1;
      mesh.count = list.length;
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx, p.ry, p.rx * .3);
        dummy.scale.setScalar(p.size * p.grow);
        if (kind === 'clump') { const f = p.sink * 9973 % 1; dummy.scale.x *= .7 + f * .7; dummy.scale.z *= 1.3 - f * .6; }
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    return { bedTop, particles: list.length, turbidity: turbidity.visible ? turbidity.material.uniforms.uDensity.value : 0 };
  }
  function reset(seed = 23) {
    list.length = 0; lastVisible = 0; emitAcc = 0; random = seeded(seed); type = null;
    bed.visible = false; turbidity.visible = false; for (const k of Object.keys(meshes)) meshes[k].count = 0;
  }
  return { update, reset };
}
