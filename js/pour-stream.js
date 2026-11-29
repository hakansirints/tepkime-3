import * as THREE from 'three';

/* Liquid pour visuals: a gravity-curved stream whose cross-section follows
 * continuity (Q = A·v, so it narrows as it falls), Plateau–Rayleigh breakup into
 * drops when the flow weakens, and an impact zone with splash droplets,
 * entrained air bubbles and expanding ripples. Qualitative, not a CFD solver.
 * World scale: the 100 mL beaker is 0.42 units tall (real ≈ 67 mm),
 * so 1 unit ≈ 0.16 m and g ≈ 61 units/s². */
const G = 61;
const RINGS = 28, SIDES = 10;
const MAX_STREAM_RADIUS = 0.015;    // ≈ 2.4 mm at full flow, at the spout (read at desk distance)
const EXIT_DOWN_SPEED = 0.55;       // liquid leaves the lip already moving down
const MAX_THROW = 1.0;              // horizontal exit speed at full flow
const DROP_POOL = 48, BUBBLE_POOL = 64, RIPPLE_POOL = 12;

function fresnelMaterial(body, rim) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color('#dff1f5') }, uBody: { value: body }, uRim: { value: rim } },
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
    fragmentShader: `uniform vec3 uColor; uniform float uBody; uniform float uRim;
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV);
        float rim = pow(1.0 - abs(dot(n, v)), 1.6);
        float glint = pow(max(0.0, dot(reflect(-normalize(vec3(-.45, .8, .65)), n), v)), 40.0);
        vec3 color = mix(mix(uColor, vec3(1.0), rim * .35), vec3(1.0), glint);
        gl_FragColor = vec4(color, clamp(uBody + rim * uRim + glint * .4, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

export function createPourStream(scene) {
  const streamMaterial = fresnelMaterial(.2, .78);
  const dropMaterial = fresnelMaterial(.12, .72);
  dropMaterial.uniforms.uColor = streamMaterial.uniforms.uColor;
  const bubbleMaterial = fresnelMaterial(.0, .62);

  // Stream tube, rewritten in place every frame (no per-frame allocation).
  const vertexCount = (RINGS + 1) * (SIDES + 1);
  const positions = new Float32Array(vertexCount * 3), normals = new Float32Array(vertexCount * 3), indices = [];
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
    const a = i * (SIDES + 1) + j, b = a + 1, c = a + SIDES + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  const stream = new THREE.Mesh(geometry, streamMaterial);
  stream.name = 'pour-stream'; stream.frustumCulled = false; stream.renderOrder = 3; stream.visible = false;
  scene.add(stream);

  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), dropMaterial, DROP_POOL);
  drops.name = 'pour-drops'; drops.frustumCulled = false; drops.renderOrder = 3; drops.count = 0;
  scene.add(drops);
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), bubbleMaterial, BUBBLE_POOL);
  bubbles.name = 'pour-air-bubbles'; bubbles.frustumCulled = false; bubbles.renderOrder = 3; bubbles.count = 0;
  scene.add(bubbles);
  const ripples = Array.from({ length: RIPPLE_POOL }, () => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .045, 5, 40),
      new THREE.MeshBasicMaterial({ color: '#eef8f6', transparent: true, opacity: 0, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3; ring.visible = false; scene.add(ring);
    ring.userData = { age: 0, life: 0, max: 0, active: false };
    return ring;
  });

  const dropList = [], bubbleList = [];
  const dummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), normalB = new THREE.Vector3();
  const tangent = new THREE.Vector3(), center = new THREE.Vector3(), lastSpout = new THREE.Vector3();
  const impact = new THREE.Vector3();
  let wasActive = false, finale = [], dropAccumulator = 0, splashAccumulator = 0, bubbleAccumulator = 0, rippleClock = 0;
  let env = null;

  function spawnRipple(x, z, size, room) {
    const ring = ripples.find(r => !r.userData.active) || ripples.reduce((a, b) => a.userData.age / a.userData.life > b.userData.age / b.userData.life ? a : b);
    const d = ring.userData;
    d.active = true; d.age = 0; d.life = .45 + size * 40; d.start = size; d.max = Math.max(size * 1.5, Math.min(size * 6, room));
    ring.position.set(x, env.surfaceY + .0008, z); ring.visible = true;
  }
  function wallRoom(x, z) {
    return Math.max(0, env.innerRadius - Math.hypot(x - env.center.x, z - env.center.z) - .003);
  }
  function addDrop(x, y, z, vx, vy, vz, radius, kind) {
    if (dropList.length >= DROP_POOL) return;
    dropList.push({ x, y, z, vx, vy, vz, radius, kind });
  }
  function addBubble(x, z, radius) {
    if (bubbleList.length >= BUBBLE_POOL || !env.liquid) return;
    const depth = Math.min(env.surfaceY - env.floorY - radius * 2, (.012 + Math.random() * .045) * (.45 + env.flow));
    if (depth <= radius) return;
    bubbleList.push({ x, z, y: env.surfaceY - depth, radius, speed: .14 + Math.random() * .16, phase: Math.random() * 6.28, age: 0 });
  }

  // Horizontal direction toward the receiving beaker and the trajectory that
  // keeps the impact inside its walls.
  function trajectory(spout) {
    dir.set(env.center.x - spout.x, 0, env.center.z - spout.z);
    if (dir.lengthSq() < 1e-8) dir.set(-1, 0, 0); else dir.normalize();
    const drop = Math.max(.01, spout.y - env.surfaceY);
    const T = (-EXIT_DOWN_SPEED + Math.sqrt(EXIT_DOWN_SPEED * EXIT_DOWN_SPEED + 2 * G * drop)) / G;
    let vh = MAX_THROW * Math.sqrt(env.flow);
    // Clamp the throw so the stream lands within 55 % of the inner radius.
    const limit = env.innerRadius * .55;
    for (let k = 0; k < 6; k++) {
      const lx = spout.x + dir.x * vh * T - env.center.x, lz = spout.z + dir.z * vh * T - env.center.z;
      if (Math.hypot(lx, lz) <= limit) break;
      vh *= .7;
    }
    return { T, vh };
  }
  function point(spout, vh, t, out) {
    return out.set(spout.x + dir.x * vh * t, spout.y - EXIT_DOWN_SPEED * t - .5 * G * t * t, spout.z + dir.z * vh * t);
  }

  function writeStream(spout, vh, T, visibleFraction, time) {
    side.set(-dir.z, 0, dir.x);
    const r0 = MAX_STREAM_RADIUS * Math.pow(env.flow, .4), v0 = Math.hypot(vh, EXIT_DOWN_SPEED);
    // Capillary waves grow toward the breakup point when the flow is weak.
    const waviness = .05 + .22 * (1 - Math.min(1, env.flow / .45));
    for (let i = 0; i <= RINGS; i++) {
      const s = i / RINGS, t = T * visibleFraction * s;
      point(spout, vh, t, center);
      const vy = -EXIT_DOWN_SPEED - G * t;
      tangent.set(dir.x * vh, vy, dir.z * vh).normalize();
      normalB.crossVectors(tangent, side).normalize();
      const speed = Math.hypot(vh, vy);
      const wave = 1 + waviness * s * Math.sin(i * 1.9 - time * 38);
      const radius = Math.max(.0006, r0 * Math.max(.5, Math.sqrt(v0 / Math.max(v0, speed))) * wave);
      for (let j = 0; j <= SIDES; j++) {
        const a = j / SIDES * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const nx = side.x * c + normalB.x * sn, ny = side.y * c + normalB.y * sn, nz = side.z * c + normalB.z * sn;
        const k = (i * (SIDES + 1) + j) * 3;
        positions[k] = center.x + nx * radius; positions[k + 1] = center.y + ny * radius; positions[k + 2] = center.z + nz * radius;
        normals[k] = nx; normals[k + 1] = ny; normals[k + 2] = nz;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
  }

  function stepParticles(dt, reduced) {
    // Drops: ballistic flight, then a ripple (and a tiny crown) on the surface.
    for (let i = dropList.length - 1; i >= 0; i--) {
      const d = dropList[i];
      d.vy -= G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y - d.radius <= env.surfaceY && d.vy < 0) {
        if (env.liquid && d.kind === 'drop') {
          spawnRipple(d.x, d.z, d.radius * 1.4, wallRoom(d.x, d.z));
          if (!reduced && d.radius > .0025) for (let k = 0; k < 2; k++) {
            const a = Math.random() * 6.28;
            addDrop(d.x, env.surfaceY + .002, d.z, Math.cos(a) * .25, .45 + Math.random() * .3, Math.sin(a) * .25, d.radius * .35, 'splash');
          }
          addBubble(d.x, d.z, d.radius * .5);
        }
        dropList.splice(i, 1);
      }
    }
    // Entrained air: buoyant rise with a slight wobble, a small ring on release.
    for (let i = bubbleList.length - 1; i >= 0; i--) {
      const b = bubbleList[i];
      b.age += dt; b.y += b.speed * Math.min(1, b.age * 6) * dt;
      if (b.y + b.radius >= env.surfaceY) { spawnRipple(b.x, b.z, b.radius * 1.2, wallRoom(b.x, b.z)); bubbleList.splice(i, 1); }
    }
    for (const ring of ripples) {
      const d = ring.userData;
      if (!d.active) continue;
      d.age += dt;
      const q = Math.min(1, d.age / d.life);
      ring.scale.setScalar(THREE.MathUtils.lerp(d.start, d.max, 1 - Math.pow(1 - q, 2)));
      ring.material.opacity = Math.pow(1 - q, 2) * .34;
      ring.position.y = env.surfaceY + .0008;
      if (q >= 1) { d.active = false; ring.visible = false; }
    }
  }

  function render(time) {
    drops.count = dropList.length;
    dropList.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      // Falling drops stretch slightly along their velocity.
      const v = Math.hypot(d.vx, d.vy, d.vz), stretch = 1 + Math.min(.6, v * .06);
      tangent.set(d.vx, d.vy, d.vz);
      if (v > 1e-4) dummy.quaternion.setFromUnitVectors(up, tangent.normalize()); else dummy.quaternion.identity();
      dummy.scale.set(d.radius / Math.sqrt(stretch), d.radius * stretch, d.radius / Math.sqrt(stretch));
      dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
    bubbles.count = bubbleList.length;
    bubbleList.forEach((b, i) => {
      dummy.position.set(b.x + Math.sin(b.age * 18 + b.phase) * b.radius * .6, b.y, b.z + Math.cos(b.age * 14 + b.phase) * b.radius * .6);
      dummy.quaternion.identity(); dummy.scale.setScalar(b.radius);
      dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
    });
    bubbles.instanceMatrix.needsUpdate = true;
  }

  /* options: { dt, time, active, spout(Vector3), surfaceY, floorY, center(Vector3),
   *   innerRadius, liquid(bool: receiving beaker already holds liquid), flow(0..1),
   *   color, opacity, reduced }
   * Returns the impact point while the stream reaches the surface, else null. */
  function update(options) {
    // Partial calls (active:false, no geometry) let in-flight drops and rings finish.
    if (!env && !options.spout) return null;
    env = Object.assign(env || {}, options);
    const { dt, time, active, spout, reduced } = env;
    options = env;
    streamMaterial.uniforms.uColor.value.set(options.color);
    streamMaterial.uniforms.uBody.value = dropMaterial.uniforms.uBody.value = Math.min(.5, .2 + options.opacity * .45);
    let reached = null;
    if (active && options.flow > .001) {
      lastSpout.copy(spout);
      const { T, vh } = trajectory(spout);
      // A weak flow breaks into drops before it reaches the surface.
      const visible = options.flow >= .3 ? 1 : THREE.MathUtils.lerp(.35, 1, options.flow / .3);
      writeStream(spout, vh, T, visible, time);
      stream.visible = true;
      if (visible < 1) {
        const tb = T * visible, rb = MAX_STREAM_RADIUS * Math.sqrt(options.flow) * .6;
        const vy = -EXIT_DOWN_SPEED - G * tb, speed = Math.hypot(vh, vy);
        dropAccumulator += dt * Math.min(45, speed / (9 * rb));
        while (dropAccumulator >= 1) {
          point(spout, vh, tb, center);
          addDrop(center.x, center.y, center.z, dir.x * vh, vy, dir.z * vh, rb * 1.6, 'drop');
          dropAccumulator--;
        }
      } else {
        point(spout, vh, T, impact);
        reached = impact;
        if (options.liquid) {
          const v = Math.hypot(vh, EXIT_DOWN_SPEED + G * T);
          rippleClock += dt;
          if (rippleClock > .075) { rippleClock = 0; spawnRipple(impact.x, impact.z, .006 + .006 * options.flow, wallRoom(impact.x, impact.z)); }
          if (!reduced) {
            splashAccumulator += dt * 22 * options.flow * Math.min(1, v / 6);
            while (splashAccumulator >= 1) {
              const a = Math.random() * 6.28, out = .18 + Math.random() * .4;
              addDrop(impact.x, options.surfaceY + .003, impact.z, Math.cos(a) * out, .45 + Math.random() * .65, Math.sin(a) * out, .0011 + Math.random() * .0016, 'splash');
              splashAccumulator--;
            }
            bubbleAccumulator += dt * 34 * options.flow;
            while (bubbleAccumulator >= 1) {
              addBubble(impact.x + (Math.random() - .5) * .022, impact.z + (Math.random() - .5) * .022, .0012 + Math.random() * .0024);
              bubbleAccumulator--;
            }
          }
        }
      }
    } else {
      stream.visible = false;
      // The lip sheds its last few drops when the pour stops.
      if (wasActive) finale = [.06, .22, .48].map(t => ({ t, radius: .0042 - t * .003 }));
    }
    wasActive = active && options.flow > .001;
    for (let i = finale.length - 1; i >= 0; i--) {
      finale[i].t -= dt;
      if (finale[i].t <= 0) {
        addDrop(lastSpout.x, lastSpout.y - .004, lastSpout.z, dir.x * .08, -.25, dir.z * .08, finale[i].radius, 'drop');
        finale.splice(i, 1);
      }
    }
    stepParticles(dt, reduced);
    render(time);
    return reached;
  }

  function clear() {
    dropList.length = 0; bubbleList.length = 0; finale = []; wasActive = false;
    stream.visible = false; drops.count = 0; bubbles.count = 0;
    ripples.forEach(r => { r.userData.active = false; r.visible = false; });
  }

  function summary() {
    const u = streamMaterial.uniforms;
    return { visible: stream.visible, opacity: Math.min(1, u.uBody.value + u.uRim.value),
      drops: dropList.length, bubbles: bubbleList.length, ripples: ripples.filter(r => r.visible).length };
  }

  return { update, clear, stream, summary };
}
