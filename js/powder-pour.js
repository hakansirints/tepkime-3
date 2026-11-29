import * as THREE from 'three';

/* Solid pour visuals. Grains leave the lip one by one (or in small avalanches
 * when the tilt pushes the bed past its angle of repose), fly ballistically,
 * then either settle on a dry bed without bouncing or enter the liquid, slow
 * down and sink at a size-dependent Stokes-like speed. Soluble solids shrink as
 * they sink and finish dissolving on the floor; an insoluble solid (CaCO₃)
 * keeps its size and rests on the floor, where the bed mesh takes over.
 * World scale matches pour-stream.js: 1 unit ≈ 0.16 m, g ≈ 61 units/s². */
const G = 61;
const POOL = 480;
const GRAIN = 0.0034;               // nominal grain radius in world units

export function createPowderPour(scene) {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, metalness: 0 });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), material, POOL);
  mesh.name = 'powder-pour-grains'; mesh.frustumCulled = false; mesh.count = 0; mesh.castShadow = false;
  scene.add(mesh);

  const grains = [];
  const dummy = new THREE.Object3D(), dir = new THREE.Vector3(), side = new THREE.Vector3();
  let emitAccumulator = 0, env = null, activeLast = false;

  function random(a, b) { return a + Math.random() * (b - a); }

  function emit(count, dt) {
    for (let k = 0; k < count && grains.length < POOL; k++) {
      // Grains leave across the lip width with a small outward speed and spread.
      const lateral = random(-1, 1) * .006, size = GRAIN * random(.55, 1.35);
      const out = random(.12, .34), spread = random(-.07, .07);
      grains.push({
        x: env.spout.x + side.x * lateral, y: env.spout.y - random(0, .003), z: env.spout.z + side.z * lateral,
        vx: dir.x * out + side.x * spread, vy: -random(.05, .3), vz: dir.z * out + side.z * spread,
        size, scale: 1, state: 'fly', age: 0, rest: 0,
        spin: random(-14, 14), rx: random(0, 6.28), ry: random(0, 6.28),
        // Stokes: terminal velocity grows with the square of the grain size.
        sink: .07 * Math.pow(size / GRAIN, 2) + random(0, .015),
        dissolve: random(.45, .8)
      });
      // Spread births over the frame so a batch does not leave as one clump.
      const g = grains[grains.length - 1], lag = Math.random() * dt;
      g.vy -= G * lag; g.x += g.vx * lag; g.y += g.vy * lag; g.z += g.vz * lag;
    }
  }

  function wallClamp(g) {
    const dx = g.x - env.center.x, dz = g.z - env.center.z, d = Math.hypot(dx, dz);
    const limit = env.innerRadius - g.size * 1.2;
    if (g.y < env.rimY && d > limit) {
      g.x = env.center.x + dx / d * limit; g.z = env.center.z + dz / d * limit;
      g.vx *= -.15; g.vz *= -.15;
    }
  }

  function step(dt) {
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grains[i];
      g.age += dt;
      if (g.state === 'fly') {
        g.vy -= G * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
        g.rx += g.spin * dt; g.ry += g.spin * .7 * dt;
        wallClamp(g);
        if (g.y - g.size <= env.surfaceY && g.vy < 0) {
          if (env.liquid) {
            // Entry: momentum is lost within a few millimetres, with a small scatter.
            g.state = 'sink'; g.y = env.surfaceY - g.size;
            g.vx = g.vx * .2 + random(-.04, .04); g.vz = g.vz * .2 + random(-.04, .04);
            g.vy = Math.max(g.vy * .12, -.6);
          } else {
            // Dry bed: no bounce, a short roll down the heap, then the bed mesh takes over.
            g.state = 'rest'; g.y = env.surfaceY + g.size * .4;
            const dx = g.x - env.center.x, dz = g.z - env.center.z, d = Math.hypot(dx, dz) || 1;
            g.vx = dx / d * random(.02, .07); g.vz = dz / d * random(.02, .07); g.vy = 0;
          }
        }
      } else if (g.state === 'sink') {
        const damp = Math.exp(-dt * 9);
        g.vx *= damp; g.vz *= damp;
        g.vy = -g.sink + (g.vy + g.sink) * damp;
        g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
        g.rx += g.spin * .08 * dt;
        if (env.soluble) g.scale -= g.dissolve * dt;
        wallClamp(g);
        if (g.y - g.size * g.scale <= env.floorY) { g.y = env.floorY + g.size * g.scale; g.state = 'rest'; g.vx = g.vz = 0; }
      } else {
        g.rest += dt;
        g.x += g.vx * dt; g.z += g.vz * dt; g.vx *= Math.exp(-dt * 12); g.vz *= Math.exp(-dt * 12);
        if (env.liquid) {
          if (env.soluble) g.scale -= g.dissolve * 1.4 * dt;
          else if (g.rest > 1.6) g.scale -= dt * 1.2;   // hand over to the sediment bed
        } else if (g.rest > .15) g.scale -= dt * 3.5;   // merge into the growing heap
      }
      if (g.scale <= .08) grains.splice(i, 1);
    }
  }

  function render() {
    mesh.count = grains.length;
    grains.forEach((g, i) => {
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(g.rx, g.ry, g.rx * .5);
      dummy.scale.setScalar(g.size * Math.max(0, g.scale));
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /* options: { dt, time, active, spout(Vector3), surfaceY, floorY, rimY, center(Vector3),
   *   innerRadius, liquid, soluble, flow(0..1), color } */
  function update(options) {
    if (!env && !options.spout) return;
    env = Object.assign(env || {}, options);
    if (env.spout && options.spout) {
      dir.set(env.center.x - env.spout.x, 0, env.center.z - env.spout.z);
      if (dir.lengthSq() < 1e-8) dir.set(-1, 0, 0); else dir.normalize();
      side.set(-dir.z, 0, dir.x);
    }
    if (options.color) material.color.set(options.color);
    const flowing = !!env.active && env.flow > .001;
    if (flowing) {
      // Discrete avalanches: the bed releases grains in irregular pulses.
      const t = env.time;
      const pulse = .45 + .55 * Math.max(0, Math.sin(t * 7.3) * .6 + Math.sin(t * 12.9 + 1.7) * .4 + .35);
      emitAccumulator += env.dt * (30 + 520 * env.flow) * pulse;
      const n = Math.floor(emitAccumulator); emitAccumulator -= n;
      emit(n, env.dt);
    }
    activeLast = flowing;
    step(env.dt);
    render();
  }

  // A random grain that is in the liquid (sinking or resting), for gas birth on solids.
  const sampled = new THREE.Vector3();
  function sample(random) {
    let n = 0;
    for (const g of grains) if (g.state !== 'fly' && env && env.liquid) n++;
    if (!n) return null;
    let k = Math.floor((random ? random() : Math.random()) * n);
    for (const g of grains) if (g.state !== 'fly' && k-- === 0) return sampled.set(g.x, g.y + g.size * g.scale, g.z);
    return null;
  }

  function clear() { grains.length = 0; emitAccumulator = 0; mesh.count = 0; activeLast = false; }
  function summary() {
    return { flowing: activeLast, grains: grains.length,
      flying: grains.filter(g => g.state === 'fly').length, sinking: grains.filter(g => g.state === 'sink').length };
  }
  return { update, clear, summary, sample, mesh };
}
