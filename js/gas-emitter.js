import * as THREE from 'three';

/* Amount-driven reaction gas, adapted from Tepkimenin Üç Yüzü's
 * reaction-gas-effects.js. Coordinates are the receiving beaker's local frame
 * (height 1.1, inner radius ≈ 0.41, so 1 mm ≈ 0.0164 units).
 * The emission rate comes from MebiStoichiometry's vent rate (mmol/s), so
 * bubbles start where the gas forms, fade as the limiting reactant runs out
 * and stop when no gas is left. Gas in liquid is a transparent interface:
 * rim-lit spheres, surface caps and ripples; no foam (no detergent). */
const BUBBLES_PER_MMOL = 110;
const SIZE = {                       // radius range per birth source (local units)
  'mixing-zone': [.0055, .016], 'solid-surface': [.005, .017], volume: [.004, .011], wall: [.007, .018]
};

function bubbleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 local = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          local = instanceMatrix * local; n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * local;
        vN = normalize(normalMatrix * n); vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        float rim = pow(1.0 - abs(dot(n, v)), 1.7);
        float glint = pow(max(0.0, dot(reflect(-normalize(vec3(-.45, .8, .65)), n), v)), 52.0);
        float upper = smoothstep(-.05, .5, n.y + n.x * .25);
        vec3 tint = mix(vec3(.035, .095, .105), vec3(.88, .99, .97), upper);
        gl_FragColor = vec4(mix(tint, vec3(.98, 1.0, .98), glint), .02 + rim * .8 + glint * .38);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function createGasEmitter(parent, options = {}) {
  const cap = options.mobile ? 75 : 150;
  const material = bubbleMaterial();
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), material, cap);
  bubbles.name = 'reaction-gas-bubbles'; bubbles.frustumCulled = false; bubbles.renderOrder = 4; bubbles.count = 0;
  const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), material, 24);
  caps.name = 'reaction-gas-caps'; caps.frustumCulled = false; caps.renderOrder = 4; caps.count = 0;
  parent.add(bubbles, caps);
  const ripples = Array.from({ length: 20 }, () => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .03, 4, 28),
      new THREE.MeshBasicMaterial({ color: '#e4f4ed', transparent: true, opacity: 0, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 4; ring.visible = false; parent.add(ring);
    ring.userData = { active: false, age: 0, life: 1, r0: 0, r1: 0 };
    return ring;
  });
  const list = [], capList = [], dummy = new THREE.Object3D();
  let random = seeded(7), accumulator = 0, mergeClock = 0, gasTime = 0, env = null;
  const stats = { spawned: 0, bursts: 0, merges: 0 };

  function birth(radius) {
    const R = env.innerRadius - radius * 1.6, bottom = env.floorY + radius, top = env.surfaceY - radius;
    if (top <= bottom) return null;
    let source = env.gas.source, x, y, z, wall = false;
    // The mixing zone spreads into the whole volume as stirring proceeds.
    if (source === 'mixing-zone' && random() < Math.min(.85, gasTime / 6)) source = 'volume';
    if (source === 'solid-surface') {
      const p = env.solidPoint && env.solidPoint(random);
      if (!p) source = env.impact ? 'mixing-zone' : 'volume';
      else { x = p.x; y = Math.max(bottom, p.y + radius); z = p.z; }
    }
    if (source === 'mixing-zone') {
      const depth = random() * .8, ix = env.impact ? env.impact.x : env.innerRadius * .3, iz = env.impact ? env.impact.z : 0;
      y = top - depth * (top - bottom);
      x = ix + (random() - .5) * R * (.15 + depth * .7); z = iz + (random() - .5) * R * (.15 + depth * .7);
    } else if (source === 'volume') {
      const a = random() * 6.283, r = Math.sqrt(random()) * R * .9;
      x = Math.cos(a) * r; z = Math.sin(a) * r; y = bottom + random() * (top - bottom);
    } else if (source === 'wall') {
      // Heterogeneous nucleation on the glass: wall or floor, grows before detaching.
      const a = random() * 6.283;
      if (random() < .65) { x = Math.cos(a) * R; z = Math.sin(a) * R; y = bottom + random() * (top - bottom) * .9; }
      else { const r = Math.sqrt(random()) * R; x = Math.cos(a) * r; z = Math.sin(a) * r; y = bottom; }
      wall = true;
    }
    const r = Math.hypot(x, z); if (r > R) { x *= R / r; z *= R / r; }
    return { x, y: THREE.MathUtils.clamp(y, bottom, top), z, source, wall };
  }

  function emit() {
    if (list.length >= cap) return;
    const range = SIZE[env.gas.source] || SIZE.volume;
    const radius = range[0] + Math.pow(random(), 1.45) * (range[1] - range[0]);
    const b = birth(radius); if (!b) return;
    list.push({ x: b.x, y: b.y, z: b.z, ax: b.x, az: b.z, by: b.y, radius, r0: radius, age: 0, v: .01,
      target: .42 + random() * .55, phase: random() * 6.283, hold: b.wall ? .8 + random() * 2.2 : 0 });
    stats.spawned++;
  }

  function burst(b) {
    if (capList.length < 24) capList.push({ x: b.x, z: b.z, radius: b.radius, age: 0, life: .09 + b.radius * 4 });
    const space = env.innerRadius - Math.hypot(b.x, b.z) - .002;
    const ring = ripples.find(r => !r.userData.active);
    if (ring && space > b.radius * 1.2) {
      Object.assign(ring.userData, { active: true, age: 0, life: .45 + b.radius * 25, r0: b.radius, r1: Math.min(b.radius * 5, space) });
      ring.position.set(b.x, env.surfaceY + .002, b.z); ring.visible = true;
    }
    stats.bursts++;
  }

  function step(dt) {
    gasTime += dt;
    const top = env.surfaceY;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]; b.age += dt;
      if (b.hold > 0) {                                  // still attached to the glass, growing
        b.hold -= dt; b.radius = b.r0 * (.35 + .65 * Math.min(1, b.age / (b.age + b.hold)));
        if (b.y + b.radius > top) { burst(b); list.splice(i, 1); }
        continue;
      }
      const rise = Math.min(1, Math.max(0, (b.y - b.by) / Math.max(.001, top - b.by)));
      b.radius = b.r0 * (1 + .13 * rise);                 // lower hydrostatic pressure near the top
      b.v += (b.target - b.v) * (1 - Math.exp(-dt * 3.2)); b.y += b.v * dt;
      const amp = (.001 + b.radius * .4) * Math.min(1, b.age * 2);
      b.x = b.ax + Math.sin(b.age * 4.2 + b.phase) * amp; b.z = b.az + Math.cos(b.age * 3.3 + b.phase) * amp;
      const maxR = env.innerRadius - b.radius * 1.5, r = Math.hypot(b.x, b.z);
      if (r > maxR) { b.x *= maxR / r; b.z *= maxR / r; }
      if (b.y >= top - b.radius * .1) { burst(b); list.splice(i, 1); }
    }
    mergeClock += dt;
    if (mergeClock >= .08) {
      mergeClock = 0;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], c = list[j];
        if (a.hold > 0 || c.hold > 0 || a.age < .2 || c.age < .2 || a.radius > .02 || c.radius > .02) continue;
        const d2 = (a.x - c.x) ** 2 + (a.y - c.y) ** 2 + (a.z - c.z) ** 2;
        if (d2 < ((a.radius + c.radius) * .68) ** 2) {
          const va = a.radius ** 3, vc = c.radius ** 3, w = vc / (va + vc);
          a.x += (c.x - a.x) * w; a.y += (c.y - a.y) * w; a.z += (c.z - a.z) * w; a.ax = a.x; a.az = a.z;
          a.r0 = Math.cbrt(va + vc) / (1 + .13 * Math.min(1, Math.max(0, (a.y - a.by) / Math.max(.001, top - a.by))));
          list.splice(j--, 1); stats.merges++;
        }
      }
    }
    for (let i = capList.length - 1; i >= 0; i--) { capList[i].age += dt; if (capList[i].age >= capList[i].life) capList.splice(i, 1); }
    for (const ring of ripples) {
      const d = ring.userData; if (!d.active) continue;
      d.age += dt; const q = Math.min(1, d.age / d.life);
      ring.position.y = top + .002; ring.scale.setScalar(THREE.MathUtils.lerp(d.r0, d.r1, q));
      ring.material.opacity = Math.pow(1 - q, 2) * .25;
      if (q >= 1) { d.active = false; ring.visible = false; }
    }
  }

  function render() {
    bubbles.count = list.length;
    list.forEach((b, i) => {
      const grow = Math.min(1, b.age / .14), oval = b.radius > .01 && b.hold <= 0 ? .93 + .07 * Math.sin(b.age * 7 + b.phase) : 1;
      dummy.position.set(b.x, b.y, b.z); dummy.quaternion.identity();
      dummy.scale.set(b.radius * grow / Math.sqrt(oval), b.radius * grow * oval, b.radius * grow / Math.sqrt(oval));
      dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
    });
    bubbles.instanceMatrix.needsUpdate = true;
    caps.count = capList.length;
    capList.forEach((c, i) => {
      dummy.position.set(c.x, env.surfaceY, c.z); dummy.quaternion.identity(); dummy.scale.set(c.radius, c.radius * .7, c.radius);
      dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix);
    });
    caps.instanceMatrix.needsUpdate = true;
  }

  /* opts: { dt, gas (stoichiometry snapshot.gas or null), surfaceY, floorY, innerRadius,
   *   impact ({x,z} local or null), solidPoint(random) → {x,y,z} local | null, liquid, reduced } */
  function update(opts) {
    env = opts;
    const dt = Math.min(.1, Math.max(0, opts.dt || 0));
    const gas = opts.gas;
    if (!gas || !opts.liquid) { if (list.length || capList.length) { list.length = 0; capList.length = 0; render(); } return summary(); }
    if (opts.reduced) {
      // Reduced motion: a still picture of wall bubbles while gas is still forming.
      list.length = 0; capList.length = 0;
      if (gas.active) { random = seeded(11); for (let i = 0; i < 18; i++) { emit(); const b = list[list.length - 1]; if (b) { b.age = 1; b.hold = 1; b.radius = b.r0; } } }
      render(); return summary();
    }
    let rate = gas.rate * BUBBLES_PER_MMOL * (opts.mobile ? .5 : 1);
    // Card says gas, but the amount is tiny or slow: keep it observable but sparse.
    if (gas.active) rate = Math.max(rate, gas.slow ? 1.4 : 3);
    rate = Math.min(rate, 140);
    const steps = Math.max(1, Math.ceil(dt * 90)), h = dt / steps;
    for (let k = 0; k < steps; k++) {
      accumulator += h * rate;
      while (accumulator >= 1) { emit(); accumulator--; }
      step(h);
    }
    render();
    return summary();
  }

  function reset(seed = 7) {
    list.length = 0; capList.length = 0; accumulator = 0; gasTime = 0; random = seeded(seed);
    stats.spawned = stats.bursts = stats.merges = 0;
    ripples.forEach(r => { r.userData.active = false; r.visible = false; });
    bubbles.count = 0; caps.count = 0;
  }
  function summary() { return { bubbles: list.length, caps: capList.length, ...stats }; }
  return { update, reset, summary, mesh: bubbles };
}
