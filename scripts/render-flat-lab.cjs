// Renders the pictures used by js/flat-renderer.js (the laboratory on devices without WebGL) from the
// real 3D scene: the room and the bench for both themes, and one empty beaker with transparency.
// Run it again after changing the room, the bench, the thermometer or the beaker model.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { chromium } = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const root = path.resolve(__dirname, '..'), out = path.join(root, 'assets', 'images', 'lab-flat');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0]), file = path.join(root, name === '/' ? 'index.html' : name);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(file);
  // The scene keeps its objects private; only this local copy hands them to the page.
  if (/lab-scene\.js$/.test(name)) body = body.toString('utf8').replace('window.LabScene = {', 'window.__lab = { THREE, scene, camera, renderer, main, secondary, room, thermometer, home, focus, pause: () => { cancelAnimationFrame(frame); frame = 0; } };\n  window.LabScene = {');
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); res.end(body);
});

server.listen(0, '127.0.0.1', async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.waitForFunction(() => window.__lab, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const result = await page.evaluate(async () => {
      const { THREE, scene, camera, renderer, main, secondary, room, thermometer, home, focus, pause } = window.__lab;
      const files = {}, meta = {};
      // Areas are given in view tangents (x/z, y/z) of the fixed desk camera.
      const areas = {
        genis: { l: -1.05, r: 1.05, b: -0.9, t: 0.9, d: 1000 },
        yakin: { l: -0.36, r: 0.24, b: -0.26, t: 0.12, d: 3200 },
        beher: { l: -0.05, r: 0.13, b: -0.23, t: 0.06, d: 4200 }
      };
      pause();
      const target = document.createElement('canvas');
      function shoot(a) {
        const w = Math.round((a.r - a.l) * a.d), h = Math.round((a.t - a.b) * a.d), n = camera.near;
        renderer.setPixelRatio(1); renderer.setSize(w, h, false);
        camera.clearViewOffset(); camera.position.copy(home); camera.lookAt(focus); camera.updateMatrixWorld();
        camera.projectionMatrix.makePerspective(a.l * n, a.r * n, a.t * n, a.b * n, n, camera.far);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
        target.width = w; target.height = h;
        const c = target.getContext('2d', { willReadFrequently: true }); c.drawImage(renderer.domElement, 0, 0);
        return { w, h, data: c.getImageData(0, 0, w, h) };
      }
      const save = (name, type, q) => { files[name] = target.toDataURL(type, q).split(',')[1]; };
      const keep = a => ({ l: a.l, r: a.r, b: a.b, t: a.t });
      main.group.visible = secondary.group.visible = false;
      for (const theme of ['light', 'dark']) {
        document.documentElement.setAttribute('data-theme', theme); await new Promise(r => setTimeout(r, 120));
        for (const k of ['genis', 'yakin']) { shoot(areas[k]); save(k + '-' + (theme === 'dark' ? 'koyu' : 'acik') + '.webp', 'image/webp', k === 'genis' ? .8 : .86); meta[k] = keep(areas[k]); }
      }
      // Empty beaker: the same view in front of two grey levels gives colour and transparency.
      room.visible = thermometer.visible = false;
      secondary.group.visible = true; secondary.group.position.copy(new THREE.Vector3(0.15, 1.425, 0.48)); secondary.group.rotation.set(0, 0, 0);
      for (const m of [secondary.liquid, secondary.surface, secondary.powder, secondary.grains, secondary.sediment]) m.visible = false;
      const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial());
      back.position.copy(home).add(focus.clone().sub(home).normalize().multiplyScalar(9)); back.lookAt(home); scene.add(back);
      const levels = [], empty = [];
      for (const g of [0.02, 0.45]) {
        back.material.color.setScalar(g); back.material.needsUpdate = true;
        secondary.group.visible = false; empty.push(shoot(areas.beher).data.data);
        secondary.group.visible = true; levels.push(shoot(areas.beher));
      }
      const { w, h } = levels[0], A = levels[0].data.data, B = levels[1].data.data, result = new ImageData(w, h);
      for (let i = 0; i < A.length; i += 4) {
        let t = 0; for (let k = 0; k < 3; k++) t += (B[i + k] - A[i + k]) / Math.max(1, empty[1][i + k] - empty[0][i + k]) / 3;
        const a = Math.min(1, Math.max(0, 1 - t));
        for (let k = 0; k < 3; k++) result.data[i + k] = a > .004 ? Math.min(255, Math.max(0, (A[i + k] - (1 - a) * empty[0][i + k]) / a)) : 0;
        result.data[i + 3] = a > .012 ? Math.round(a * 255) : 0;
      }
      target.getContext('2d').putImageData(result, 0, 0); save('beher.webp', 'image/webp', .92); meta.beher = keep(areas.beher);
      return { files, meta };
    });
    fs.mkdirSync(out, { recursive: true });
    for (const [name, data] of Object.entries(result.files)) { fs.writeFileSync(path.join(out, name), Buffer.from(data, 'base64')); console.log(name, fs.statSync(path.join(out, name)).size); }
    console.log(JSON.stringify(result.meta));
  } catch (error) { console.error(error); process.exitCode = 1; }
  finally { await browser.close(); server.close(); }
});
