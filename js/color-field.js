import * as THREE from 'three';

/* Local colour plumes in the receiving beaker (local frame). A colour change
 * starts where the solutions meet and spreads: soft, slowly sinking blobs of
 * the local colour grow and fade while the bulk liquid colour (lagged by the
 * caller) catches up. Used for coloured solutions being poured in (Cu²⁺ blue)
 * and for coloured products forming at the mixing zone (I₂, [Cu(NH₃)₄]²⁺,
 * [CuCl₄]²⁻). Colour and turbidity stay separate parameters. */
function plumeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexColors: false,
    uniforms: { uOpacity: { value: .5 } },
    vertexShader: `attribute float aAlpha; varying float vA; varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 local = instanceMatrix * vec4(position, 1.0);
        vec4 mv = modelViewMatrix * local;
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz;
        vA = aAlpha;
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #else
          vC = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uOpacity; varying float vA; varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main() {
        float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);   // soft edge: thick in the middle
        gl_FragColor = vec4(vC, core * vA * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

export function createColorField(parent, options = {}) {
  const cap = options.mobile ? 16 : 32;
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  geometry.setAttribute('aAlpha', alpha);
  const mesh = new THREE.InstancedMesh(geometry, plumeMaterial(), cap);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  mesh.name = 'color-plume'; mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.count = 0;
  parent.add(mesh);
  const list = [], dummy = new THREE.Object3D(), color = new THREE.Color();
  let acc = 0, seed = 5;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  /* env: { dt, sources: [{color, strength 0..1}], impact {x,z}, surfaceY, floorY, innerRadius, liquid, reduced } */
  function update(env) {
    const dt = Math.min(.1, Math.max(0, env.dt || 0));
    if (env.liquid && !env.reduced) for (const s of env.sources || []) {
      if (!(s.strength > .01)) continue;
      acc += dt * 9 * s.strength;
      while (acc >= 1 && list.length < cap) {
        acc--;
        const ix = env.impact ? env.impact.x : 0, iz = env.impact ? env.impact.z : 0;
        list.push({ x: ix + (random() - .5) * .04, y: env.surfaceY - .02 - random() * .05, z: iz + (random() - .5) * .04,
          vx: (random() - .5) * .05, vz: (random() - .5) * .05, vy: -.05 - random() * .06,
          size: .025 + random() * .02, age: 0, life: 2.2 + random() * 1.8, color: s.color, a: .35 + .45 * Math.min(1, s.strength) });
      }
    }
    if (list.length >= cap) acc = 0;
    const R = env.innerRadius;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]; p.age += dt;
      // Denser incoming solution sinks, then spreads sideways near the bottom.
      p.vy *= Math.exp(-dt * .9); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size += dt * .07;
      const lim = R - p.size * .6, r = Math.hypot(p.x, p.z); if (r > lim) { p.x *= lim / r; p.z *= lim / r; }
      p.y = Math.max(env.floorY + p.size * .5, Math.min(env.surfaceY - p.size * .4, p.y));
      if (p.age >= p.life || !env.liquid) list.splice(i, 1);
    }
    mesh.count = list.length;
    list.forEach((p, i) => {
      const q = p.age / p.life;
      dummy.position.set(p.x, p.y, p.z); dummy.scale.set(p.size, p.size * .8, p.size); dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color.set(p.color));
      alpha.setX(i, p.a * Math.sin(Math.min(1, q * 4) * Math.PI / 2) * Math.pow(1 - q, 1.3));
    });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; alpha.needsUpdate = true;
    return { plumes: list.length };
  }
  function reset() { list.length = 0; acc = 0; seed = 5; mesh.count = 0; }
  return { update, reset };
}
