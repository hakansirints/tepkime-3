import * as THREE from 'three';

/* The laboratory without WebGL: stands in for THREE.WebGLRenderer in lab-scene.js, so the pour, the
 * measurements, the framing and the replay run the same code as the 3D scene. Pictures of the real scene
 * (scripts/render-flat-lab.cjs) supply the room, the thermometer and the glass; the contents of the beakers
 * are drawn on a 2D canvas from the live scene objects. The camera keeps one position and direction: only
 * its view offset (crop and zoom) changes, so the pictures always fit. */
const BASE = 'assets/images/lab-flat/';
const VERSION = new URL(import.meta.url).search;
// Picture areas in view tangents (x/z, y/z) of the desk camera; keep in step with render-flat-lab.cjs.
const AREAS = {
  genis: { l: -1.05, r: 1.05, b: -.9, t: .9 },
  yakin: { l: -.36, r: .24, b: -.26, t: .12 },
  beher: { l: -.05, r: .13, b: -.23, t: .06 }
};

export function createFlatRenderer() {
  const domElement = document.createElement('canvas');
  const ctx = domElement.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D canvas yok');
  const room = document.createElement('canvas'), roomCtx = room.getContext('2d', { alpha: false });
  let ratio = 1, W = 1, H = 1, roomKey = '', camera = null, view = null, parts = null;
  const info = { render: { frame: 0 } };
  const pictures = {};
  const v = new THREE.Vector3(), scaleV = new THREE.Vector3(), matrix = new THREE.Matrix4(), color = new THREE.Color();

  const theme = () => document.documentElement.getAttribute('data-theme') === 'dark' ? 'koyu' : 'acik';
  function picture(name) {
    if (!pictures[name]) {
      const image = new Image(), entry = pictures[name] = { image, ready: false };
      entry.promise = new Promise(done => {
        image.onload = () => { entry.ready = true; roomKey = ''; if (api.onready) api.onready(); done(); };
        image.onerror = () => done();
      });
      image.src = BASE + name + '.webp' + VERSION;
    }
    return pictures[name];
  }
  const load = () => Promise.all(['genis-' + theme(), 'yakin-' + theme(), 'beher'].map(name => picture(name).promise));

  /* ---- projection ---- */
  // Canvas pixel of a tangent (u, v) of the camera: the projection matrix includes the view offset.
  const tx = u => ((view[0] * u - view[8]) + 1) / 2 * W, ty = t => (1 - (view[5] * t - view[9])) / 2 * H;
  function point(x, y, z, world) {
    v.set(x, y, z); if (world) v.applyMatrix4(world);
    v.applyMatrix4(camera.matrixWorldInverse);
    return [tx(v.x / -v.z), ty(v.y / -v.z), view[0] / -v.z * W / 2];      // x, y, pixels per unit there
  }
  function hull(points) {
    if (points.length < 3) return points;
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = list => { const out = []; for (const p of list) { while (out.length > 1) { const a = out[out.length - 2], b = out[out.length - 1]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } out.pop(); return out; };
    return half(points).concat(half(points.slice().reverse()));
  }
  function outline(mesh, keep) {
    const position = mesh.geometry.attributes.position, range = mesh.geometry.drawRange;
    const end = mesh.geometry.index ? position.count : Math.min(position.count, range.count), points = [];
    for (let i = 0; i < end; i++) { const y = position.getY(i); if (!keep || keep(y)) points.push(point(position.getX(i), y, position.getZ(i), mesh.matrixWorld)); }
    return hull(points);
  }
  function trace(points) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }
  const css = (c, a = 1) => { color.copy(c).getRGB(rgb, THREE.SRGBColorSpace); return 'rgba(' + [rgb.r, rgb.g, rgb.b].map(n => Math.round(n * 255)).join() + ',' + a.toFixed(3) + ')'; };
  const rgb = { r: 0, g: 0, b: 0 };
  function span(points) { let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity; for (const p of points) { l = Math.min(l, p[0]); r = Math.max(r, p[0]); t = Math.min(t, p[1]); b = Math.max(b, p[1]); } return { l, r, t, b }; }

  /* ---- pieces ---- */
  function shadeAcross(box, dark) {
    const g = ctx.createLinearGradient(box.l, 0, box.r, 0);
    g.addColorStop(0, 'rgba(20,34,36,' + dark + ')'); g.addColorStop(.16, 'rgba(20,34,36,0)'); g.addColorStop(.3, 'rgba(255,255,255,' + dark * .7 + ')');
    g.addColorStop(.46, 'rgba(255,255,255,0)'); g.addColorStop(.84, 'rgba(20,34,36,0)'); g.addColorStop(1, 'rgba(20,34,36,' + dark + ')');
    return g;
  }
  function solid(mesh, alpha, dark) {
    const points = outline(mesh); if (points.length < 3) return;
    trace(points); ctx.fillStyle = css(mesh.material.color, alpha); ctx.fill();
    ctx.fillStyle = shadeAcross(span(points), dark); ctx.fill();
  }
  const shown = mesh => mesh && mesh.visible && mesh.parent && mesh.parent.visible;
  function instances(mesh, draw) {
    if (!shown(mesh) || !mesh.count) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix); matrix.premultiply(mesh.matrixWorld);
      scaleV.setFromMatrixScale(matrix); const e = matrix.elements, p = point(e[12], e[13], e[14]);
      draw(p[0], p[1], Math.max(scaleV.x, scaleV.y, scaleV.z) * p[2], i, matrix);
    }
  }
  function dot(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(.4, r), 0, 6.2832); }
  function bubbles(mesh) {
    instances(mesh, (x, y, r) => {
      if (r < .35) return;
      dot(x, y, r); ctx.fillStyle = 'rgba(240,255,252,.16)'; ctx.fill();
      ctx.lineWidth = Math.max(.7, r * .22); ctx.strokeStyle = 'rgba(236,252,249,.78)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r, .5, 2.4); ctx.strokeStyle = 'rgba(28,62,66,.42)'; ctx.stroke();
      if (r > 1.6) { dot(x - r * .35, y - r * .38, r * .2); ctx.fillStyle = '#fff'; ctx.fill(); }
    });
  }
  function rings(list) {
    for (const ring of list) {
      if (!shown(ring) || !(ring.material.opacity > .01)) continue;
      const e = ring.matrixWorld.elements, c = point(e[12], e[13], e[14]), radius = scaleV.setFromMatrixScale(ring.matrixWorld).x;
      const near = point(e[12], e[13], e[14] + radius);
      ctx.beginPath(); ctx.ellipse(c[0], c[1], radius * c[2], Math.max(.3, Math.abs(near[1] - c[1])), 0, 0, 6.2832);
      ctx.lineWidth = Math.max(.7, ratio); ctx.strokeStyle = css(ring.material.color, Math.min(1, ring.material.opacity * 1.8)); ctx.stroke();
    }
  }
  function powder(vessel) {
    if (shown(vessel.powder)) solid(vessel.powder, vessel.powder.material.opacity, .2);
    // The bed's loose grains give it a granular edge.
    instances(vessel.grains, (x, y, r, i) => { if (i % 2) return; dot(x, y, r * .0055); ctx.fillStyle = i % 6 ? css(vessel.grains.material.color, .95) : 'rgba(96,112,116,.5)'; ctx.fill(); });
  }
  function liquid(vessel) {
    if (!shown(vessel.liquid)) return null;
    const points = outline(vessel.liquid), box = span(points), m = vessel.liquid.material; if (points.length < 3) return null;
    trace(points); ctx.fillStyle = css(m.color, m.opacity); ctx.fill();
    ctx.fillStyle = shadeAcross(box, .1); ctx.fill();
    return points;
  }
  function surface(vessel) {
    if (!shown(vessel.surface) || !vessel.liquid.visible) return;
    const points = outline(vessel.surface); if (points.length < 3) return;
    trace(points); ctx.fillStyle = css(vessel.surface.material.color, vessel.surface.material.opacity * .62); ctx.fill();
    ctx.lineWidth = Math.max(.8, ratio * .9); ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.stroke();
  }
  function plumes(mesh, clip) {
    if (!mesh || !mesh.count || !clip) return;
    ctx.save(); trace(clip); ctx.clip();
    const alpha = mesh.geometry.attributes.aAlpha, tint = new THREE.Color();
    instances(mesh, (x, y, r, i) => {
      mesh.getColorAt(i, tint); const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r)), a = Math.min(1, alpha.getX(i));
      g.addColorStop(0, css(tint, a * .8)); g.addColorStop(1, css(tint, 0)); ctx.fillStyle = g; dot(x, y, Math.max(1, r)); ctx.fill();
    });
    ctx.restore();
  }
  function turbidity(mesh) {
    if (!shown(mesh)) return;
    const u = mesh.material.uniforms, points = outline(mesh); if (points.length < 3) return;
    const box = span(points), clear = Math.min(.92, u.uClear.value), d = Math.min(.92, u.uDensity.value);
    const g = ctx.createLinearGradient(0, box.t, 0, box.b), at = n => Math.min(1, Math.max(0, n));
    // The far and the near wall add up in the 3D volume.
    const full = 1 - (1 - d) * (1 - d * .55);
    g.addColorStop(0, css(u.uColor.value, clear > .05 ? full * .06 : full * .9)); g.addColorStop(at(clear - .04), css(u.uColor.value, clear > .05 ? full * .06 : full * .9));
    g.addColorStop(at(clear + .08), css(u.uColor.value, full * .92)); g.addColorStop(1, css(u.uColor.value, Math.min(.97, full * 1.12)));
    trace(points); ctx.fillStyle = g; ctx.fill();
  }
  const FLAKES = { 'precipitate-plate': [1, .5], 'precipitate-needle': [.24, 1.5], 'precipitate-blob': [1, .85], 'precipitate-clump': [1, .9], 'precipitate-grain': [1, 1] };
  function flakes(mesh) {
    const shape = FLAKES[mesh.name];
    instances(mesh, (x, y, r, i) => {
      ctx.beginPath();
      if (mesh.name === 'precipitate-clump') {      // uneven, angular lumps, unlike the round gas bubbles
        for (let k = 0; k < 6; k++) { const a = i * 2.4 + k * 1.0472, q = Math.max(.6, r * (.62 + .38 * Math.abs(Math.sin(i * 1.7 + k * 2.3)))); ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .8); }
        ctx.closePath();
      } else if (mesh.name === 'precipitate-blob') {      // gelatinous solid: a ragged, cotton-like tuft without an outline
        for (let k = 0; k < 5; k++) {
          const a = i * 2.4 + k * 1.2566, far = k ? r * (.45 + .4 * Math.abs(Math.sin(i * 1.3 + k * 2.1))) : 0, q = Math.max(.5, r * (.34 + .3 * Math.abs(Math.sin(i * 2.9 + k * 1.7))));
          const px = x + Math.cos(a) * far * 1.25, py = y + Math.sin(a) * far * .8;
          ctx.moveTo(px + q, py); ctx.ellipse(px, py, q, q * .72, 0, 0, 6.2832);
        }
        ctx.fillStyle = css(mesh.material.color, Math.min(1, mesh.material.opacity + .22)); ctx.fill(); return;
      } else ctx.ellipse(x, y, Math.max(.5, r * shape[0]), Math.max(.5, r * shape[1]), (i * 2.4) % 3.14, 0, 6.2832);
      ctx.fillStyle = css(mesh.material.color, mesh.material.opacity); ctx.fill();
      ctx.lineWidth = .5; ctx.strokeStyle = 'rgba(30,44,46,.22)'; ctx.stroke();
    });
  }
  function streamTube(mesh) {
    if (!shown(mesh)) return;
    const position = mesh.geometry.attributes.position, sides = 11, rows = Math.floor(position.count / sides), left = [], right = [];
    for (let i = 0; i < rows; i++) {
      let x = 0, y = 0, z = 0, r = 0;
      for (let j = 0; j < sides - 1; j++) { const k = i * sides + j; x += position.getX(k); y += position.getY(k); z += position.getZ(k); }
      x /= sides - 1; y /= sides - 1; z /= sides - 1;
      r = Math.hypot(position.getX(i * sides) - x, position.getY(i * sides) - y, position.getZ(i * sides) - z);
      const p = point(x, y, z, mesh.matrixWorld); left.push([p[0], p[1], r * p[2]]);
    }
    const edge = left.map((p, i) => { const a = left[Math.max(0, i - 1)], b = left[Math.min(rows - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / n * p[2], (b[0] - a[0]) / n * p[2]]; });
    const body = left.map((p, i) => [p[0] + edge[i][0], p[1] + edge[i][1]]); left.forEach((p, i) => right.unshift([p[0] - edge[i][0], p[1] - edge[i][1]]));
    const u = mesh.material.uniforms;
    trace(body.concat(right)); ctx.fillStyle = css(u.uColor.value, Math.min(.85, u.uBody.value + .3)); ctx.fill();
    ctx.lineWidth = Math.max(.7, ratio * .8); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
  }
  // The glass picture follows the beaker's position and tilt through three of its points.
  function glass(vessel) {
    const entry = picture('beher'); if (!entry.ready) return;
    const w = entry.image.naturalWidth, h = entry.image.naturalHeight, a = AREAS.beher, r = vessel.radius, m = vessel.group.matrixWorld;
    const from = parts.beaker, to = [point(0, 0, 0, m), point(r, 0, 0, m), point(0, vessel.height, 0, m)];
    const s = from.map(p => [(p[0] - a.l) / (a.r - a.l) * w, (a.t - p[1]) / (a.t - a.b) * h]);
    const x1 = s[1][0] - s[0][0], y1 = s[1][1] - s[0][1], x2 = s[2][0] - s[0][0], y2 = s[2][1] - s[0][1], det = x1 * y2 - x2 * y1;
    const X1 = to[1][0] - to[0][0], Y1 = to[1][1] - to[0][1], X2 = to[2][0] - to[0][0], Y2 = to[2][1] - to[0][1];
    const A = (X1 * y2 - X2 * y1) / det, C = (X2 * x1 - X1 * x2) / det, B = (Y1 * y2 - Y2 * y1) / det, D = (Y2 * x1 - Y1 * x2) / det;
    ctx.save(); ctx.setTransform(A, B, C, D, to[0][0] - A * s[0][0] - C * s[0][1], to[0][1] - B * s[0][0] - D * s[0][1]);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(entry.image, 0, 0); ctx.restore();
  }
  function standShadow(vessel) {
    const p = point(0, 0, 0, vessel.group.matrixWorld), r = vessel.radius * vessel.group.scale.x * p[2];
    const lift = Math.max(0, vessel.group.position.y - parts.tableY); if (lift > .25) return;
    const g = ctx.createRadialGradient(0, 0, r * .6, 0, 0, r * 1.25); g.addColorStop(0, 'rgba(0,0,0,' + (.34 * (1 - lift * 4)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(1, .32); ctx.fillStyle = g; dot(0, 0, r * 1.25); ctx.fill(); ctx.restore();
  }
  function display() {
    const { lcd, lcdCanvas } = parts, m = lcd.matrixWorld, g = lcd.geometry.parameters, w = g.width / 2, h = g.height / 2;
    const a = point(-w, h, 0, m), b = point(w, h, 0, m), c = point(-w, -h, 0, m), W0 = lcdCanvas.width, H0 = lcdCanvas.height;
    ctx.save(); ctx.setTransform((b[0] - a[0]) / W0, (b[1] - a[1]) / W0, (c[0] - a[0]) / H0, (c[1] - a[1]) / H0, a[0], a[1]);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(lcdCanvas, 0, 0); ctx.restore();
  }

  function drawRoom() {
    const names = ['genis', 'yakin'].map(k => [k, picture(k + '-' + theme())]);
    const key = [theme(), W, H, view[0], view[5], view[8], view[9], ...names.map(n => n[1].ready)].join();
    if (key !== roomKey) {
      roomKey = key;
      if (room.width !== W || room.height !== H) { room.width = W; room.height = H; }
      roomCtx.imageSmoothingQuality = 'high';
      roomCtx.fillStyle = theme() === 'koyu' ? '#1f2628' : '#e7e6dd'; roomCtx.fillRect(0, 0, W, H);
      for (const [k, entry] of names) if (entry.ready) {
        const a = AREAS[k], x = tx(a.l), y = ty(a.t); roomCtx.drawImage(entry.image, x, y, tx(a.r) - x, ty(a.b) - y);
      }
    }
    ctx.drawImage(room, 0, 0);
  }

  function render(scene, nextCamera) {
    info.render.frame++;
    if (!parts) return;
    camera = nextCamera; view = camera.projectionMatrix.elements;
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawRoom();
    const { main, secondary, named } = parts;
    if (parts.thermometer.visible) display();
    standShadow(main);
    powder(main);
    if (shown(main.sediment)) solid(main.sediment, main.sediment.material.opacity, .16);
    const body = liquid(main);
    plumes(named['color-plume'], body);
    turbidity(named['precipitate-turbidity']);
    const probe = named['probe-in-liquid']; if (shown(probe)) solid(probe, probe.material.opacity, .1);
    parts.flakes.forEach(flakes);
    bubbles(named['pour-air-bubbles']); bubbles(named['reaction-gas-bubbles']);
    surface(main); rings(parts.rings); bubbles(named['reaction-gas-caps']);
    streamTube(named['pour-stream']);
    instances(named['pour-drops'], (x, y, r) => { dot(x, y, r); ctx.fillStyle = css(named['pour-stream'].material.uniforms.uColor.value, .7); ctx.fill(); });
    instances(named['powder-pour-grains'], (x, y, r) => { dot(x, y, r); ctx.fillStyle = css(named['powder-pour-grains'].material.color, 1); ctx.fill(); });
    glass(main);
    standShadow(secondary);
    powder(secondary); liquid(secondary); surface(secondary); glass(secondary);
  }

  // Called once by lab-scene.js when the scene objects exist and the camera stands in its desk pose.
  function attach(scene, deskCamera, objects) {
    const named = {}, ringList = [];
    scene.traverse(o => { if (o.name) named[o.name] = o; if (o.isMesh && o.geometry.type === 'TorusGeometry' && o.userData && 'active' in o.userData) ringList.push(o); });
    scene.updateMatrixWorld(true); deskCamera.updateMatrixWorld();
    const { secondary } = objects, tangent = (x, y) => { v.set(x, y, 0).applyMatrix4(secondary.group.matrixWorld).applyMatrix4(deskCamera.matrixWorldInverse); return [v.x / -v.z, v.y / -v.z]; };
    parts = { ...objects, named, rings: ringList, flakes: Object.keys(FLAKES).map(k => named[k]),
      beaker: [tangent(0, 0), tangent(secondary.radius, 0), tangent(0, secondary.height)] };
  }

  const api = {
    isFlat: true, domElement, info, shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 }, onready: null,
    // One canvas pixel per screen pixel is enough here and keeps old devices fluent.
    setPixelRatio(value) { ratio = Math.min(1.5, value); },
    setSize(w, h) {
      W = Math.max(1, Math.round(w * ratio)); H = Math.max(1, Math.round(h * ratio));
      domElement.width = W; domElement.height = H; domElement.style.width = w + 'px'; domElement.style.height = h + 'px'; roomKey = '';
    },
    attach, render, compileAsync: load
  };
  return api;
}
