import * as THREE from 'three';
window.THREE = THREE;
globalThis.THREE = THREE;
import { OrbitControls } from './vendor/three/OrbitControls.js?v=58fbd5e45466';
import { createBeakerFactory, BEAKER_RADIUS } from './beaker-model.js?v=58fbd5e45466';
import { createPowderMotion } from './powder-motion.js?v=58fbd5e45466';
import { createLiquidSurface } from './liquid-surface.js?v=58fbd5e45466';
import { createPourStream } from './pour-stream.js?v=58fbd5e45466';
import { createPowderPour } from './powder-pour.js?v=58fbd5e45466';
import { createGasEmitter } from './gas-emitter.js?v=58fbd5e45466';
import { createPrecipitate } from './precipitate.js?v=58fbd5e45466';
import { createFlatRenderer } from './flat-renderer.js?v=58fbd5e45466';
import { createColorField } from './color-field.js?v=58fbd5e45466';

// Real load stages move the loading screen's progress (see the controller in index.html).
function loaderProgress(value) { if (window.MebiLoader) window.MebiLoader.set(value); }
loaderProgress(0.5);

function dismissLabLoader() {
  if (window.MebiLoader) { window.MebiLoader.finish(); return; }
  const loader = document.getElementById('mebiLabLoader');
  if (!loader) return;
  loader.classList.add('is-hidden');
  setTimeout(() => {
    if (loader && loader.parentNode) loader.parentNode.removeChild(loader);
  }, 600);
}

const host = document.getElementById('labWorld');
  function ekranBoy() { return (host && host.clientHeight) || window.innerHeight; }
let renderer;
// Settings > "Basit laboratuvar": slow computers choose the flat drawing themselves (js/app.js, toggleSimpleLab).
let simpleLab = false;
try { simpleLab = localStorage.getItem('mebi-simple-lab') === 'true'; } catch (e) {}
if (simpleLab) try { renderer = createFlatRenderer(); } catch (flatError) { console.warn(flatError); }
if (!renderer) try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
} catch (error) {
  console.warn('Laboratuvar WebGL görünümü başlatılamadı; düz çizim kullanılıyor.', error);
  try { renderer = createFlatRenderer(); } catch (flatError) { console.warn(flatError); }
}
// Without WebGL the same laboratory is drawn from pictures (js/flat-renderer.js): one camera pose, crop and zoom only.
const FLAT = !!(renderer && renderer.isFlat);

if (renderer) initialize();
else dismissLabLoader();

function initialize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ekranBoy() < 650 ? 1.25 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  host.addEventListener('contextmenu', (e) => e.preventDefault());
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7e6dd');
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.panSpeed = 0.8;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN
  };
  controls.enableZoom = true;
  controls.zoomSpeed = 0.65;
  controls.minDistance = 1.1;
  controls.maxDistance = 7.7;
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = 1.45;
  controls.minAzimuthAngle = -1.1;
  controls.maxAzimuthAngle = 1.1;
  controls.rotateSpeed = 0.45;
  if (FLAT) controls.enableRotate = controls.enableZoom = controls.enablePan = false;
  const home = new THREE.Vector3(0, 2.40, 2.90);
  const focus = new THREE.Vector3(0, 1.84, 0.25);
  const closeViewPosition = new THREE.Vector3(-0.03, 2.07, 1.85);
  const closeViewFocus = new THREE.Vector3(-0.02, 1.70, 0.34);
  const roomView = new THREE.Vector3(3.8, 3.45, 5.5);
  const roomFocus = new THREE.Vector3(0, 1.60, -0.9);
  const viewFov = { desk: 40, closeup: 38, wide: 52 };
  // Keep the eye inside the floor footprint and clear of walls/ceiling.
  const cameraBounds = new THREE.Box3(
    new THREE.Vector3(-5.6, 1.6, -4.4), new THREE.Vector3(5.6, 4.55, 5.5));
  // The entrance opens on the bench (desk view), the same pose the experiment starts from.
  camera.position.copy(home);
  controls.target.copy(focus);
  camera.fov = viewFov.desk;
  camera.updateProjectionMatrix();
  controls.update();

  const hemisphere = new THREE.HemisphereLight(0xf2ffff, 0x8a9191, 1.7);
  scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight(0xfff4dc, 2.2);
  sunlight.position.set(-3.5, 7.5, 4);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  Object.assign(sunlight.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 0.5, far: 18 });
  sunlight.shadow.normalBias = 0.035;
  sunlight.shadow.bias = -0.0002;
  scene.add(sunlight);
  const fill = new THREE.DirectionalLight(0xd9f6fa, 0.8);
  fill.position.set(5, 4, -1);
  scene.add(fill);

  const environmentCanvas = document.createElement('canvas');
  environmentCanvas.width = 512;
  environmentCanvas.height = 256;
  const environmentContext = environmentCanvas.getContext('2d');
  environmentContext.fillStyle = '#abbec5';
  environmentContext.fillRect(0, 0, 512, 256);
  environmentContext.fillStyle = '#efffff';
  environmentContext.fillRect(50, 35, 115, 100);
  environmentContext.fillRect(280, 45, 75, 60);
  environmentContext.fillStyle = '#ffffff';
  environmentContext.fillRect(0, 0, 512, 25);
  const environmentTexture = new THREE.CanvasTexture(environmentCanvas);
  environmentTexture.mapping = THREE.EquirectangularReflectionMapping;
  environmentTexture.colorSpace = THREE.SRGBColorSpace;
  if (!FLAT) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromEquirectangular(environmentTexture);
    scene.environment = environment.texture;
    pmrem.dispose();
  }
  environmentTexture.dispose();

  const materials = {
    wall: standard('#efe1c8', 0.92),
    white: standard('#f5f8f6', 0.53),
    teal: standard('#a6b69a', 0.65),
    dark: standard('#34494b', 0.45),
    metal: new THREE.MeshStandardMaterial({ color: '#bccbd0', metalness: 0.82, roughness: 0.24 }),
    black: standard('#263133', 0.7),
    rubber: standard('#183e40', 0.86)
  };

  function standard(color, roughness = 0.4) {
    return new THREE.MeshStandardMaterial({ color, roughness });
  }

  function mesh(geometry, material, parent = scene, x = 0, y = 0, z = 0) {
    const item = new THREE.Mesh(geometry, material);
    item.position.set(x, y, z);
    item.castShadow = !material.transparent;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  function box(w, h, d, material, parent, x, y, z) {
    return mesh(new THREE.BoxGeometry(w, h, d), material, parent, x, y, z);
  }

  function cylinder(radius, height, material, parent, x = 0, y = 0, z = 0) {
    return mesh(new THREE.CylinderGeometry(radius, radius, height, 40), material, parent, x, y, z);
  }

  // Room geometry adapted from 3b-lab/sicak-sinif-laboratuvari.
  const room = new THREE.Group(); scene.add(room);
  const selected = 'C';
  const t = {wall:'#efe1c8',floor:'#c6ad8b',cabinet:'#a6b69a',top:'#fff2d7',wood:'#aa7a49',tile:'#eee7d9',metal:'#76664f'};
  const tableColor = '#3d4547';
  const EPOXY_COLOR = '#25282b';
  let tableSurface;
  const tableY = 1.425;
// Dark theme: the room turns to slate, with neutral grey tiles behind the beakers so solution colours read true.
const ROOM_DARK={'#efe1c8':'#1f2628','#c6ad8b':'#23292b','#a6b69a':'#2e3739','#fff2d7':'#3a4244','#aa7a49':'#4a3a2c','#eee7d9':'#2d3234','#76664f':'#3d4446','#c2c9c4':'#1b2022','#b79b79':'#1c2123','#f9f8f0':'#3a4244','#e9f2e4':'#3b4a50','#e7e6dd':'#151b1d'};
const roomThemed=[];
const roomMat=(color,roughness=.7)=>{const m=new THREE.MeshStandardMaterial({color,roughness});if(ROOM_DARK[color])roomThemed.push([m,color]);return m;};
function roomBox(w,h,d,x,y,z,m,parent=room){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
function roomCylinder(rt,rb,h,x,y,z,m,parent=room){const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,64),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
function roomRing(r,t,x,y,z,m,parent){const o=new THREE.Mesh(new THREE.TorusGeometry(r,t,10,80),m);o.rotation.x=Math.PI/2;o.position.set(x,y,z);parent.add(o);return o}
function roomLabel(text,w,h,color,bg){const c=document.createElement('canvas');c.width=1024;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,1024,256);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 50px Segoe UI, "Plus Jakarta Sans", sans-serif';ctx.fillText(text,512,128);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));}
function roomCabinet(x,z,w,t){roomBox(w,1.13,.64,x,.62,z,roomMat(t.cabinet));roomBox(w+.08,.1,.76,x,1.23,z,roomMat(t.top,.33));const n=Math.round(w/.85);for(let i=0;i<n;i++){let cx=x-w/2+(i+.5)*w/n;roomBox(w/n-.025,.96,.026,cx,.66,z+.334,roomMat(t.cabinet));roomBox(.24,.032,.045,cx,1.02,z+.369,roomMat(t.wood,.4));}roomBox(w,.09,.6,x,.095,z,roomMat(t.metal));}
roomBox(12,.12,12,0,-.06,0,roomMat(t.floor));for(let x=-6;x<=6;x+=1.2)roomBox(.014,.003,12,x,.003,0,roomMat(selected==='C'?'#b79b79':'#aab3b1'));for(let z=-6;z<=6;z+=1.2)roomBox(12,.003,.014,0,.004,z,roomMat(selected==='C'?'#b79b79':'#aab3b1'));
roomBox(12,4.8,.15,0,2.4,-4.8,roomMat(t.wall));roomBox(.15,4.8,10,-6,2.4,.1,roomMat(t.wall));roomBox(12,.11,.12,0,.1,-4.68,roomMat(t.metal));
roomBox(9.2,1.55,.035,0,2.03,-4.69,roomMat(t.tile));for(let x=-4.6;x<4.7;x+=selected==='B'?.8:.32)roomBox(.009,1.55,.01,x,2.03,-4.663,roomMat('#c2c9c4'));for(let y=1.3;y<2.8;y+=selected==='B'?.38:.32)roomBox(9.2,.009,.01,0,y,-4.66,roomMat('#c2c9c4'));
roomCabinet(-3,-4.25,2.8,t);roomCabinet(0,-4.25,2.8,t);roomCabinet(3,-4.25,2.8,t);
for(let y of [2.85,3.5]){roomBox(7.8,.075,.36,0,y,-4.48,roomMat(t.wood,.4));for(let x of [-3.2,3.2]){roomBox(.035,.28,.035,x,y-.15,-4.57,roomMat(t.metal));}} // deliberately empty wall shelves
if(selected==='B'){for(let x of [-3,0,3]){roomBox(2.68,.74,.33,x,3.98,-4.49,roomMat(t.cabinet));roomBox(.016,.7,.025,x,3.98,-4.31,roomMat(t.metal));}}
if(selected==='C'){for(let i=0;i<16;i++)roomBox(.07,2.9,.06,4.75+i*.064,2.45,-4.65,roomMat(t.wood));}
// Window on the left wall, with a daylight panel and deep frames.
const windowMat=new THREE.MeshBasicMaterial({color:selected==='C'?'#e9f2e4':'#d5ebf3'});roomThemed.push([windowMat,'#e9f2e4']);roomBox(.03,2.05,3.1,-5.905,2.82,-1.2,windowMat);for(let z of [-2.79,.39])roomBox(.19,2.22,.085,-5.83,2.82,z,roomMat('#f9f8f0'));for(let y of [1.72,3.91])roomBox(.19,.085,3.25,-5.83,y,-1.2,roomMat('#f9f8f0'));roomBox(.19,2.17,.055,-5.81,2.82,-1.2,roomMat('#f9f8f0'));roomBox(.19,.055,3.16,-5.81,2.8,-1.2,roomMat('#f9f8f0'));roomBox(.38,.09,3.4,-5.76,1.68,-1.2,roomMat(t.top));
const sign=roomLabel('M E B İ   K İ M Y A   L A B O R A T U V A R I',5.4,.42,selected==='B'?'#44616c':'#536a53',t.wall);sign.position.set(0,4.23,-4.7);room.add(sign);
// Central island from the warm classroom reference.
tableSurface=roomBox(7,.15,2.2,0,1.34,0,roomMat(tableColor,.28));roomBox(6.95,.035,2.16,0,1.255,0,roomMat(t.wood,.4));
if(selected==='B'){for(let x of [-3.1,3.1]){for(let z of [-.83,.83])roomBox(.085,1.21,.085,x,.63,z,roomMat(t.metal,.4));roomBox(.09,.08,1.77,x,.17,0,roomMat(t.metal));}roomBox(6.2,.07,.07,0,.39,-.83,roomMat(t.metal));}
else {roomBox(6.5,1.13,1.75,0,.65,0,roomMat(selected==='C'?t.wood:t.cabinet));for(let i=0;i<7;i++){const x=-2.79+i*.93;roomBox(.89,.96,.025,x,.69,.889,roomMat(t.cabinet));roomBox(.28,.025,.04,x,1.03,.918,roomMat(t.wood,.45));}roomBox(6.28,.1,1.56,0,.13,0,roomMat(t.metal));}
// Two interactive experiment beakers replace the six decorative samples.
// Ceiling pendant fixtures give the room scale without cluttering the table.
for(let x of [-2,2]){roomBox(.022,.7,.022,x,4.4,.05,roomMat(t.metal));roomBox(1.45,.065,.38,x,4.04,.05,roomMat(t.metal));roomBox(1.34,.012,.3,x,4,.05,new THREE.MeshBasicMaterial({color:'#fff9dc'}));}
const signLight=sign.material.map,signDark=roomLabel('M E B İ   K İ M Y A   L A B O R A T U V A R I',5.4,.42,'#8a9c9e',ROOM_DARK[t.wall]).material.map;
let roomDark=null;
function applyRoomTheme(){
  const dark=document.documentElement.getAttribute('data-theme')==='dark';
  if(dark===roomDark)return;roomDark=dark;
  for(const [m,light] of roomThemed)m.color.set(dark?ROOM_DARK[light]:light);
  scene.background.set(dark?ROOM_DARK['#e7e6dd']:'#e7e6dd');
  sign.material.map=dark?signDark:signLight;sign.material.needsUpdate=true;
}
applyRoomTheme();
// The first paint renders anyway; later theme switches must wake the on-demand render loop.
new MutationObserver(()=>{const was=roomDark;applyRoomTheme();if(was!==roomDark)requestFrame();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  // Fixed epoxy bench top (from the tuy laboratory): a dark resin with fine light speckles and a
  // roughness map with faint wipe marks. Both textures are drawn once on a canvas; no image files.
  function epoxyCanvas(size, base, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, size, size);
    let seed = draw.seed;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    draw(x, size, rnd);
    const img = x.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * draw.grain; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(img, 0, 0);
    return c;
  }
  function epoxyTexture(canvas, color) {
    const tex = new THREE.CanvasTexture(canvas);
    if (color) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 2);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  const speckles = Object.assign((x, size, rnd) => {
    for (let k = 0; k < 9000; k++) {
      x.fillStyle = `rgba(${150 + rnd() * 80},${150 + rnd() * 80},${150 + rnd() * 80},${.05 + rnd() * .12})`;
      x.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    }
  }, { seed: 77, grain: 8 });
  const wipes = Object.assign((x, size, rnd) => {
    for (let k = 0; k < 60; k++) {
      x.strokeStyle = `rgba(150,150,150,${.05 + rnd() * .08})`;
      x.lineWidth = 8 + rnd() * 30;
      x.beginPath(); x.arc(rnd() * size, rnd() * size, 30 + rnd() * 120, rnd() * 6, rnd() * 6 + 1.5); x.stroke();
    }
  }, { seed: 8, grain: 25 });
  tableSurface.material = new THREE.MeshStandardMaterial({
    // Our room is lit brighter and warmer than tuy's; this tint brings the rendered top back
    // to tuy's dark graphite tone.
    color: '#868b96',
    map: epoxyTexture(epoxyCanvas(1024, EPOXY_COLOR, speckles), true),
    roughnessMap: epoxyTexture(epoxyCanvas(512, '#5a5a5a', wipes), false),
    roughness: .42, metalness: 0, envMapIntensity: .35
  });
  tableSurface.name = 'epoxy-bench-top';
  const createBeaker = createBeakerFactory(renderer, scene);
  // Keep the existing display height, positions, contents and experiment timing.
  const beakerScale = 0.42 / 1.1;
  const beakerRadius = BEAKER_RADIUS;
  const main = createBeaker(beakerRadius, 1.1);
  main.group.scale.setScalar(beakerScale);
  main.group.name = 'experiment-beaker-1';
  main.group.position.set(-0.4, tableY, 0.48);
  const secondary = createBeaker(beakerRadius, 1.1);
  secondary.group.scale.setScalar(beakerScale);
  secondary.group.name = 'experiment-beaker-2';
  const secondaryHome = new THREE.Vector3(0.15, tableY, 0.48);
  const secondaryAway = new THREE.Vector3(2.9, tableY, -1.1);
  secondary.group.position.copy(secondaryHome);
  main.powderMotion = createPowderMotion(main);
  secondary.powderMotion = createPowderMotion(secondary);

  function createBenchNameplate(x, slot) {
    const group = new THREE.Group();
    group.position.set(x, tableY + 0.009, 0.73);
    group.name = 'beaker-nameplate-' + slot;
    scene.add(group);
    const canvas = document.createElement('canvas');
    canvas.width = 768; canvas.height = 320;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const card = mesh(new THREE.PlaneGeometry(0.34, 0.19), new THREE.MeshBasicMaterial({ map: texture }), group);
    card.rotation.x = -Math.PI / 2;
    return { group, canvas, texture, key: '' };
  }

  function updateBenchNameplate(plate, id, slot) {
    const reagent = window.MebiData.getReagent(id);
    const key = slot + '|' + (id || 'empty');
    if (plate.key === key) return;
    plate.key = key;
    const ctx = plate.canvas.getContext('2d');
    ctx.fillStyle = '#f4f2df'; ctx.fillRect(0, 0, 768, 320);
    ctx.strokeStyle = '#718171'; ctx.lineWidth = 12; ctx.strokeRect(6, 6, 756, 308);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#294536'; ctx.font = '700 44px Segoe UI, sans-serif';
    ctx.fillText(slot + '. BEHER' + (reagent ? '  ·  ' + reagent.f : ''), 384, 70);
    ctx.fillStyle = '#30453a'; ctx.font = '600 34px Segoe UI, sans-serif';
    ctx.fillText(reagent ? reagent.name : 'Madde seçimini bekliyor', 384, 160);
    ctx.fillStyle = '#41735b'; ctx.font = '500 26px Segoe UI, sans-serif';
    ctx.fillText(reagent ? reagent.state : 'Boş beher', 384, 242);
    plate.texture.needsUpdate = true;
  }

  const mainNameplate = createBenchNameplate(main.group.position.x, 1);
  const secondaryNameplate = createBenchNameplate(secondaryHome.x, 2);


  /* Digital thermometer adapted from tuy (js/lab/glassware.js): a hand-held meter leaning back on
     the bench left of beaker 1, a stainless probe clipped to the beaker's left wall and a cable between
     them. tuy's sizes are in metres for a 125 mm beaker; K scales them to this beaker. */
  main.group.updateWorldMatrix(true, false);
  const beakerTopY = main.group.localToWorld(new THREE.Vector3(0, main.height, 0)).y;
  const beakerWallX = main.group.localToWorld(new THREE.Vector3(-main.radius, 0, 0)).x;
  const beakerR = main.group.position.x - beakerWallX;
  const K = (beakerTopY - tableY) / 0.125;
  const thermometer = new THREE.Group();
  thermometer.name = 'experiment-thermometer';
  scene.add(thermometer);
  const tPlastic = standard('#1a1d21', 0.55), tClip = standard('#2b2f36', 0.5);
  function tCyl(rTop, rBottom, h, material, parent, x, y, z) { return mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 20), material, parent, x, y, z); }
  // probe clipped to the rim, tip in the liquid near the left wall
  const probeTip = new THREE.Vector3(beakerWallX + 0.0085 * K, tableY + 0.012 * K, main.group.position.z + 0.004 * K);
  const clipY = beakerTopY - 0.006 * K;
  box(0.0016 * K, 0.014 * K, 0.011 * K, tClip, thermometer, beakerWallX - 0.0022 * K, clipY, probeTip.z);
  box(0.0016 * K, 0.014 * K, 0.011 * K, tClip, thermometer, beakerWallX + 0.0026 * K, clipY, probeTip.z);
  box(0.0064 * K, 0.0018 * K, 0.011 * K, tClip, thermometer, beakerWallX + 0.0002 * K, beakerTopY + 0.0012 * K, probeTip.z);
  box(Math.abs(probeTip.x - beakerWallX), 0.004 * K, 0.006 * K, tClip, thermometer, (probeTip.x + beakerWallX) / 2 + 0.0015 * K, clipY, probeTip.z);
  tCyl(0.0042 * K, 0.0042 * K, 0.012 * K, tClip, thermometer, probeTip.x, clipY, probeTip.z);
  const rodTop = beakerTopY + 0.012 * K, rodLen = rodTop - probeTip.y;
  tCyl(0.0018 * K, 0.0018 * K, rodLen, materials.metal, thermometer, probeTip.x, probeTip.y + rodLen / 2, probeTip.z);
  // The part of the rod inside a dark solution is lightened a little, so the measuring tip stays readable.
  const probeInLiquid = mesh(new THREE.CylinderGeometry(0.0019 * K, 0.0019 * K, 1, 18), new THREE.MeshBasicMaterial({ color: '#dfeaee', transparent: true, opacity: 0, depthWrite: false }), thermometer);
  probeInLiquid.name = 'probe-in-liquid'; probeInLiquid.renderOrder = 4; probeInLiquid.visible = false; probeInLiquid.castShadow = probeInLiquid.receiveShadow = false;
  probeInLiquid.scale.y = rodLen; probeInLiquid.position.set(probeTip.x, probeTip.y + rodLen / 2, probeTip.z);
  const probeColor = new THREE.Color(), probeSurface = new THREE.Vector3();
  function lightProbe(liquid, color, opacity) {
    const c = probeColor.set(color).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace), luma = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    const strength = liquid > 0.005 ? 0.5 * THREE.MathUtils.clamp((0.42 - luma) / 0.24, 0, 1) * Math.min(1, opacity / 0.66) : 0;
    probeInLiquid.visible = strength > 0.01; if (!probeInLiquid.visible) return;
    const top = Math.min(rodTop, main.group.localToWorld(probeSurface.set(0, main.floor + 0.002 + liquid, 0)).y), length = Math.max(0.001, top - probeTip.y);
    probeInLiquid.material.opacity = strength; probeInLiquid.scale.y = length; probeInLiquid.position.y = probeTip.y + length / 2;
  }
  tCyl(0.0046 * K, 0.0034 * K, 0.006 * K, tPlastic, thermometer, probeTip.x, rodTop + 0.003 * K, probeTip.z);
  tCyl(0.0046 * K, 0.0046 * K, 0.022 * K, tPlastic, thermometer, probeTip.x, rodTop + 0.017 * K, probeTip.z);
  tCyl(0.0024 * K, 0.0046 * K, 0.007 * K, tPlastic, thermometer, probeTip.x, rodTop + 0.0315 * K, probeTip.z);
  const handleTop = new THREE.Vector3(probeTip.x, rodTop + 0.035 * K, probeTip.z);
  // hand-held meter
  const mw = 0.052, mh = 0.088, md = 0.02, meterTilt = 0.27;
  const meter = new THREE.Group();
  meter.position.set(main.group.position.x - beakerR - 0.045 * K, tableY, main.group.position.z + 0.016 * K);
  meter.rotation.y = 0.24;
  meter.scale.setScalar(0.9 * K);
  thermometer.add(meter);
  const thermoHead = new THREE.Group();
  thermoHead.rotation.x = -meterTilt;
  meter.add(thermoHead);
  box(mw, mh, md - 0.004, standard('#dfe3e7', 0.5), thermoHead, 0, mh / 2, md / 2);
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 368; faceCanvas.height = 640;
  (function drawFace(x, W, H) {
    x.fillStyle = '#30363d'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#0d1013'; x.beginPath(); x.roundRect(12, 34, W - 24, 204, 14); x.fill();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(235,240,245,0.85)'; x.font = '700 21px Arial, sans-serif';
    x.fillText('DİJİTAL TERMOMETRE', W / 2, 272);
    x.fillStyle = 'rgba(235,240,245,0.55)'; x.font = '600 15px Arial, sans-serif';
    x.fillText('−50 … +200 °C   ·   0,1 °C', W / 2, 300);
    [80, 184, 288].forEach((bx, i) => {
      x.fillStyle = '#1b1f24'; x.beginPath(); x.arc(bx, 384, 42, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(235,240,245,0.8)'; x.font = '700 19px Arial, sans-serif';
      x.fillText(['AÇ/KAPA', '°C/°F', 'TUT'][i], bx, 452);
    });
    x.fillStyle = 'rgba(235,240,245,0.4)'; x.font = '600 14px Arial, sans-serif';
    x.fillText('SENSÖR ▲', W / 2, 590);
  })(faceCanvas.getContext('2d'), 368, 640);
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  const faceW = mw - 0.006, faceH = mh - 0.008, faceZ = md - 0.0015;
  mesh(new THREE.PlaneGeometry(faceW, faceH), new THREE.MeshStandardMaterial({ map: faceTexture, roughness: 0.6 }), thermoHead, 0, mh / 2, faceZ);
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = 512; displayCanvas.height = 282;
  const displayTexture = new THREE.CanvasTexture(displayCanvas);
  displayTexture.colorSpace = THREE.SRGBColorSpace;
  displayTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const lcdY = mh / 2 + faceH / 2 - 0.0035 - 0.0128;
  const lcdPlane = mesh(new THREE.PlaneGeometry(0.0385, 0.0212), new THREE.MeshBasicMaterial({ map: displayTexture }), thermoHead, 0, lcdY, faceZ + 0.0003);
  [[-0.013, '#b23a32'], [0, '#6d757d'], [0.013, '#6d757d']].forEach(([bx, color]) => {
    const button = tCyl(0.0037, 0.0041, 0.0022, standard(color, 0.45), thermoHead, bx, mh / 2 + faceH / 2 - 0.048, faceZ + 0.0011);
    button.rotation.x = Math.PI / 2;
  });
  tCyl(0.0042, 0.0042, 0.006, tPlastic, thermoHead, 0, mh + 0.003, md / 2);
  tCyl(0.0024, 0.0034, 0.008, tPlastic, thermoHead, 0, mh + 0.009, md / 2);
  // fold-out stand behind the meter, down to the bench
  const hingeY = mh * 0.62, standBack = new THREE.Vector3(0, hingeY * Math.cos(meterTilt), -hingeY * Math.sin(meterTilt));
  const standFoot = new THREE.Vector3(0, 0.0016, standBack.z - 0.03);
  const stand = box(mw * 0.62, standBack.distanceTo(standFoot), 0.0028, tPlastic, meter, 0, 0, 0);
  stand.position.copy(standBack).add(standFoot).multiplyScalar(0.5);
  stand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), standBack.clone().sub(standFoot).normalize());
  // cable from the probe handle to the meter's socket
  meter.updateMatrixWorld(true);
  const socket = thermoHead.localToWorld(new THREE.Vector3(0, mh + 0.013, md / 2));
  const socketUp = thermoHead.localToWorld(new THREE.Vector3(0, mh + 0.036, md / 2));
  socketUp.y = socket.y + 0.008 * K;
  const cableMid = handleTop.clone().lerp(socket, 0.5);
  cableMid.y = (handleTop.y + socket.y) / 2 + 0.004 * K; cableMid.z += 0.014 * K;
  const cableCurve = new THREE.CatmullRomCurve3([handleTop.clone(), handleTop.clone().add(new THREE.Vector3(-0.006 * K, 0.009 * K, 0.004 * K)), cableMid, socketUp, socket], false, 'centripetal');
  mesh(new THREE.TubeGeometry(cableCurve, 64, 0.0015 * K, 10, false), standard('#15171a', 0.45), thermometer);

  // Pour visuals and motion adapted from tepkimenin-uc-yuzu's LabGlassware.
  const pourVisualScale = main.height * beakerScale / 0.57;
  // Liquid pours use a physical stream (parabola, continuity thinning, drop
  // breakup, splash, entrained air and ripples); see pour-stream.js.
  const liquidPour = createPourStream(scene);
  const pourSpout = new THREE.Vector3(), pourCenter = new THREE.Vector3();
  const fillStreams = [main, secondary].map(vessel => {
    const flow = cylinder(0.008, 0.15, vessel.liquid.material.clone()); flow.visible = false;
    const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0054, 0), standard('#ffffff', 0.95), 30);
    scene.add(grains); grains.visible = false;
    return { flow, grains, vessel, started: -Infinity, id: null };
  });
  // Solid pours: ballistic grains that settle on a dry bed or sink (and
  // dissolve, unless insoluble) in liquid; see powder-pour.js.
  const powderPour = createPowderPour(scene);
  // Reaction effects read one amount model (stoichiometry.js): gas, precipitate,
  // colour plumes and the remaining solid all follow the instantaneous amounts.
  const mobileEffects = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;
  const gasEmitter = createGasEmitter(main.group, { mobile: mobileEffects });
  const precipitate = createPrecipitate(main.group, main, { mobile: mobileEffects });
  const colorField = createColorField(main.group, { mobile: mobileEffects });
  if (FLAT) renderer.attach(scene, camera, { main, secondary, thermometer, lcd: lcdPlane, lcdCanvas: displayCanvas, tableY });
  let reactionTracker = null, trackerKey = '', trackerTransfer = 0, trackerSettled = false, lastSnapshot = null;
  let lastExtent = 0, hazeLevel = 0;
  const shownLiquidColor = new THREE.Color('#ffffff');
  const effectImpact = { x: main.innerRadius * .3, z: 0 }, impactWorld = new THREE.Vector3(), solidLocal = new THREE.Vector3();
  let timeScaleLabel = null;  const dummy = new THREE.Object3D();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const projection = new THREE.Vector3();
  const clock = new THREE.Clock();
  let state = null;
  let particleLayer = null;
  let particleLoading = null;
  let particleLoadError = false;
  function ensureParticleLayer() {
    if (particleLayer || particleLoading || particleLoadError) return;
    particleLoading = import('./beaker-particles.js?v=58fbd5e45466').then(module => {
      particleLayer = module.createBeakerParticles({THREE,scene,renderer,camera,controls,main,secondary,secondaryHome,setTemperature});
      particleLayer.sync(state);resize();if (labHidden()) renderParticlesOnly(); else renderFrame();
    }).catch(error => {
      particleLoadError = true;
      console.error('Tanecik görünümü yüklenemedi.',error);
      const status = document.getElementById('particleInspectionPhase');
      if (status) status.textContent='Tanecik görünümü açılamadı. Kartına dönüp yeniden deneyebilirsin.';
    }).finally(() => {particleLoading=null;});
  }
  let dispatch = null;
  let lastPair = '';
  let lastStep = '';
  let motionRun = 0;
  let motionAt = performance.now();
  let completionQueued = false;
  let previousFlow = 0;
  // Camera choreography of a pour: desk view while the beaker moves, then the
  // "Beherleri Merkeze Al" framing once it is back in place after a full transfer.
  let pourCamera = false;
  const SIDE_CARD_WIDE = 1024; // matches the wide side-card rule in css/floating-cards.css
  let reactionStarted = 0;
  let temperature = 22;
  let drag = null;
  let cameraTransition = null;
  let zoomMotion = null;
  let cameraFraming = null;
  let hasPlayedIntro = false;
  let closeView = false;
  let panelWasCompact = false;
  let activeView = 'wide';
  let frame = 0;
  let lastFrameAt = 0;
  let overlay = null;
  let dragButton = null;
  let handGuide = null;
  let thermo = null;
  let mainLabel = null;
  let secondaryLabel = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let viewportWidth = 0, viewportHeight = 0;
  const cameraTools = document.createElement('div');
  cameraTools.id = 'labCameraTools';
  cameraTools.className = 'lab-camera-tools';
  cameraTools.setAttribute('role','toolbar');
  cameraTools.setAttribute('aria-label','Laboratuvar Kamera Kontrolleri');
  cameraTools.hidden = true;
  cameraTools.innerHTML = [['in','Yakınlaştır','+'],['out','Uzaklaştır','−'],['center','Beherleri Merkeze Al',null]].map(([action,label,symbol]) => '<button type="button" data-lab-camera="' + action + '" aria-label="' + label + '" title="' + label + '">' + (symbol ? '<span class="lab-zoom-symbol" aria-hidden="true">' + symbol + '</span>' : window.MebiSVG.icon('focus')) + '</button>').join('');
  cameraTools.addEventListener('click',event => {
    const button = event.target.closest('[data-lab-camera]');
    if (!button || cameraTools.hidden) return;
    if (button.dataset.labCamera === 'center') { dkYakin = false; centerBeakers(); }
    else zoomCamera(button.dataset.labCamera === 'in');
  });
  document.body.appendChild(cameraTools);

  function updateCameraTools() {
    const card = document.querySelector('#app .prediction-card:not([data-floating-ghost])');
    const focused = state && state.screen === 'lab' && !state.stageReview && !window.MebiExperiment.get(state).safetyOpen && (!card || card.classList.contains('is-minimized') || card.classList.contains('is-collapsed'));
    cameraTools.hidden = FLAT || !focused;
  }

  function zoomCamera(nearer) {
    const distance = zoomMotion ? zoomMotion.distance : camera.position.distanceTo(controls.target);
    if (!zoomMotion) stopCameraInertia();
    cameraTransition = null;
    // Rapid taps accumulate from the pending destination, retaining a smooth dolly.
    zoomMotion = {distance:THREE.MathUtils.clamp(distance * (nearer ? 1 / 1.2 : 1.2),controls.minDistance,controls.maxDistance),at:performance.now()};
  }

  function stopCameraInertia() {
    // Drain OrbitControls' pending drag through its public API without showing
    // that extra movement. A deliberate toolbar command takes over this pose.
    const position = camera.position.clone(), target = controls.target.clone(), damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
    camera.position.copy(position);controls.target.copy(target);camera.lookAt(target);
  }

  function visibleRect(node) {
    if (!node || !node.getClientRects().length || getComputedStyle(node).visibility === 'hidden') return null;
    const r = node.getBoundingClientRect();
    return r.width && r.height ? {left:Math.max(0,r.left),right:Math.min(innerWidth,r.right),top:Math.max(0,r.top),bottom:Math.min(ekranBoy(),r.bottom)} : null;
  }

  function freeCameraRect() {
    // Explicit centering reserves room for the visible control cards.
    const gap = ekranBoy() < 650 ? 8 : 14;
    const top = Math.max(...['.mebi-top-shell','.mebi-stepper'].map(s => visibleRect(document.querySelector(s))?.bottom || 0)) + gap;
    // The zoom tools are a small column at the bench's bottom-left (not a full-width bar): they are
    // one obstacle among the others, so they no longer cut the whole bottom of the free area.
    // Work-desk layout (js/arayuz/masa.js): the beakers go into the scene box between the panels.
    const sahne = visibleRect(document.querySelector('.masa[data-sahne="true"] .masa-sahne'));
    const base = sahne ? {left:sahne.left+gap,right:sahne.right-gap,top:sahne.top+gap,bottom:sahne.bottom-gap} : {left:gap,right:innerWidth-gap,top,bottom:ekranBoy()-gap};
    // Telefonda sahnenin üstüne açılan Ölçüm alanı ve adım paneli de beherleri örtmesin (css/30-asamalar/deney.css).
    const selectors = '#labCameraTools,.masa[data-asama="deney"] > .masa-sol,.masa[data-asama="deney"] > .masa-yan[data-kalici="true"],.lab-experiment-heading,.observation-live-dock>.experiment-live-data,#benchDock:not(.observation-live-dock),.observation-live-dock>.beaker-particle-entry,.prediction-card.is-minimized:not(.observation-card),.observation-card.is-collapsed,.observation-card.is-side';
    const obstacles = [...document.querySelectorAll(selectors)].filter(n => !n.closest('[data-floating-ghost]') && !n.hidden).map(visibleRect).filter(r => r && r.right>base.left && r.left<base.right && r.bottom>base.top && r.top<base.bottom);
    const xs = [base.left,base.right], ys = [base.top,base.bottom];
    for (const r of obstacles) {
      xs.push(THREE.MathUtils.clamp(r.left-gap,base.left,base.right),THREE.MathUtils.clamp(r.right+gap,base.left,base.right));
      ys.push(THREE.MathUtils.clamp(r.top-gap,base.top,base.bottom),THREE.MathUtils.clamp(r.bottom+gap,base.top,base.bottom));
    }
    const x = [...new Set(xs)].sort((a,b)=>a-b), y = [...new Set(ys)].sort((a,b)=>a-b);
    let best = null, score = -1;
    for (let l=0;l<x.length-1;l++) for (let r=l+1;r<x.length;r++) for (let t=0;t<y.length-1;t++) for (let b=t+1;b<y.length;b++) {
      const rect = {left:x[l],right:x[r],top:y[t],bottom:y[b]};
      if (rect.right-rect.left<60 || rect.bottom-rect.top<60 || obstacles.some(o => rect.left<o.right+gap && rect.right>o.left-gap && rect.top<o.bottom+gap && rect.bottom>o.top-gap)) continue;
      const area = (rect.right-rect.left)*(rect.bottom-rect.top);
      if (area>score) {best=rect;score=area;}
    }
    return best || base;
  }

  function vesselCorners(vessel) {
    vessel.group.updateWorldMatrix(true,false);
    const points = [];
    for (const x of [-vessel.radius-.015,vessel.radius+.015]) for (const y of [0,vessel.height+.015]) for (const z of [-vessel.radius-.015,vessel.radius+.015]) points.push(vessel.group.localToWorld(new THREE.Vector3(x,y,z)));
    points.push(vessel.group.localToWorld(vessel.spoutPoint.clone()));
    return points;
  }

  function projectedBounds(points, viewCamera = camera) {
    const p = points.map(point => point.clone().project(viewCamera));
    return {left:(Math.min(...p.map(v=>v.x))+1)*innerWidth/2,right:(Math.max(...p.map(v=>v.x))+1)*innerWidth/2,top:(1-Math.max(...p.map(v=>v.y)))*ekranBoy()/2,bottom:(1-Math.min(...p.map(v=>v.y)))*ekranBoy()/2};
  }

  // hepsi: termometre ve iki beher (son okumaya kadar); karisimTermometre: termometre ve 1. beher.
  let dkSimdi = null, dkGecis = null;
  function dikeyEkran() { return FLAT || /^(dikey|yatay)$/.test(document.documentElement.dataset.ekran) || ekranBoy() > innerWidth || !!state?.explanationReview; }
  // Telefonda sıcaklık yazılırken kamera yerinde kalır: canlı değer kutunun yanında yazar.
  function telefonda() { return /^(dikey|yatay)$/.test(document.documentElement.dataset.ekran); }
  function sicaklikYaziyor() { const a = document.activeElement; return telefonda() && (document.documentElement.dataset.klavye === 'acik' || !!(a && a.matches && a.matches('#app [data-temp-input]'))); }
  // Termometreye dokununca yakınlaşır, bir daha dokununca geri döner.
  let dkYakin = false;
  function dikeyDeney() { return dikeyEkran() && !!deskFocus(); }
  // dkKay: Safari klavye açıkken görünen alanı aşağı kaydırır; sahne ekranda yerinde kalsın diye o kadar aşağı çizilir.
  let dkKay = 0;
  function dikeyUygula(v) { dkSimdi = v; camera.setViewOffset(innerWidth, ekranBoy(), v.x, v.y - dkKay / v.o, innerWidth / v.o, ekranBoy() / v.o); camera.updateProjectionMatrix(); }
  function dikeyKaydir() {
    const kay = sicaklikYaziyor() && window.visualViewport ? Math.max(0, window.visualViewport.offsetTop) : 0;
    if (Math.abs(kay - dkKay) < .5) return;
    dkKay = kay; if (dkSimdi) { dikeyUygula(dkSimdi); requestFrame(); }
  }
  // Yalnız ekran boyu değişince (klavye, Safari çubuğu) beher ekranda aynı yerde ve boyda kalır.
  function dikeyBoyDegisti(eski, yeni) {
    const v = dkGecis ? dkGecis.son : dkSimdi, k = yeni / eski; dkGecis = null;
    dikeyUygula({ x: innerWidth / 2 - (innerWidth / 2 - v.x) * k, y: v.y * k, o: v.o / k });
  }
  function dikeyBirak() { dkYakin = false; if (!dkSimdi) return; dkSimdi = dkGecis = null; camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
  function kadrajNoktalari() {
    const ikisi = !dkYakin && deskFocus() !== 'karisimTermometre', points = dkYakin ? [] : vesselCorners(main);
    if (ikisi) {
      // Dökülürken 2. beher yerinden kalkar; kadraj hep masadaki yerine göre kurulur.
      const p = secondary.group.position.clone(), q = secondary.group.quaternion.clone();
      secondary.group.position.copy(secondaryHome); secondary.group.rotation.set(0, 0, 0);
      points.push(...vesselCorners(secondary));
      secondary.group.position.copy(p); secondary.group.quaternion.copy(q); secondary.group.updateWorldMatrix(true, true);
    }
    const kutu = new THREE.Box3().setFromObject(dkYakin ? thermoHead : thermometer);
    for (const x of [kutu.min.x,kutu.max.x]) for (const y of [kutu.min.y,kutu.max.y]) for (const z of [kutu.min.z,kutu.max.z]) points.push(new THREE.Vector3(x,y,z));
    return { points, ikisi };
  }
  // Yatayda panel açılıp kapanınca beherler yeni boş alana sığıyorsa kamera yerinde kalır.
  let dkOdak = '';
  function kadrajSigiyor(r) {
    if (!dkSimdi || dkOdak !== deskFocus() + dkYakin || document.documentElement.dataset.ekran !== 'yatay') return false;
    camera.updateMatrixWorld(); const b = projectedBounds(kadrajNoktalari().points);
    return b.left >= r.left - 2 && b.right <= r.right + 2 && b.top >= r.top - 2 && b.bottom <= r.bottom + 2;
  }
  function dikeyKadraj() {
    const rect = freeCameraRect(), pad = 6, sk = visibleRect(document.querySelector('.masa[data-sahne="true"] .masa-sahne')), once = dkSimdi;
    // "×12 hızlı" etiketi beherin altına sığsın (dikey telefonda dökerken sahne zaten uzar).
    const kl = document.documentElement.dataset.klavye === 'acik', yat = document.documentElement.dataset.ekran === 'yatay';
    // Yatayda iPhone'un klavye üstündeki ✓ çubuğu görüntünün altını örter: 40 piksel boş bırakılır.
    if (sk && kl && yat) { if (sk.bottom - sk.top > 140) rect.bottom = Math.min(rect.bottom, sk.bottom - 40); }
    else if (sk && (document.documentElement.dataset.ekran !== 'dikey' || state.explanationReview || (kl && state.labStep === 'observed'))) rect.bottom = Math.min(rect.bottom, sk.bottom - 36);
    moveCamera(home, focus, 1, viewFov.desk);
    camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const { points, ikisi } = kadrajNoktalari();
    const b = projectedBounds(points);
    // Dökerken 2. beher 1. beherin üstüne kalkar; ona baştan yer ayrılır ki kamera oynamasın.
    const sahne = sk, kalkis = ikisi && !kl ? (document.documentElement.dataset.ekran === 'masa' ? 1.62 : 1.32) : 1;
    const gen = rect.right - rect.left - 2 * pad, yuk = rect.bottom - rect.top - 2 * pad;
    const h = b.bottom - b.top, tam = rect.bottom - (sahne ? sahne.top : rect.top) - pad;
    const o = Math.min(gen / (b.right - b.left), yuk / h, tam / (h * kalkis)), bosluk = Math.max(0, Math.min(yuk - h * o, tam - h * kalkis * o));
    // Artan yükseklik üstte kalır: dökülen beher oraya kalkar.
    const altY = rect.bottom - pad - bosluk * .3;
    const hedef = { x: (b.left + b.right) / 2 - (rect.left + rect.right) / 2 / o, y: b.bottom - altY / o, o };
    activeView = 'desk'; closeView = false; state.labView = 'desk'; dkOdak = deskFocus() + dkYakin;
    if (once && !reducedMotion.matches) { dkGecis = { bas: once, son: hedef, an: performance.now() }; dikeyUygula(once); } else { dkGecis = null; dikeyUygula(hedef); }
    cameraFraming = {safeRect:rect,frameRect:rect};
    requestFrame();
  }
  // Panel açılıp kapandıkça boş alan değişir: kadraj, ölçü durulunca yeniden kurulur. Dökülürken yerinden oynamaz.
  let dkAnahtar = '', dkBekle = 0;
  const dkGozcu = new ResizeObserver(() => dikeyIzle());
  function dikeyIzle() {
    if (!dikeyDeney()) return;
    document.querySelectorAll('.masa[data-asama="deney"] :is(.masa-sahne, .masa-sol, .masa-yan)').forEach(n => dkGozcu.observe(n));
    clearTimeout(dkBekle);
    dkBekle = setTimeout(() => {
      const deney = state && window.MebiExperiment.get(state);
      const itik = document.querySelector('#app .masa');
      if (itik && itik.style.translate && document.documentElement.dataset.klavye !== 'acik') return;
      if (!dikeyDeney() || deney.safetyOpen || drag || (dkSimdi && sicaklikYaziyor())) return;
      // Yeniden izlemede (Açıkla) panel yerleşir yerleşmez kadraj kurulur; dökme o sırada başlamış olabilir.
      if (!state.explanationReview && ((dkSimdi && deney.mode !== 'idle') || pourCamera || (dkSimdi && !/^(ready|observed)$/.test(state.labStep)))) return;
      const r = freeCameraRect(), a = [deskFocus(), dkYakin, innerWidth, ekranBoy(), ...[r.left, r.right, r.top, r.bottom].map(v => Math.round(v / 4))].join('|');
      if (dkSimdi && a === dkAnahtar) return;
      const kalsin = kadrajSigiyor(r); dkAnahtar = a; if (!kalsin) dikeyKadraj();
    }, 90);
  }
  document.addEventListener('transitionend', dikeyIzle); document.addEventListener('animationend', dikeyIzle);
  function centerBeakers() {
    if (dikeyDeney()) { dikeyKadraj(); return; }
    dikeyBirak();
    if (FLAT) { setView('desk'); return; }
    const safeRect = freeCameraRect(), rect = {...safeRect};
    const padding = Math.min(24,Math.max(6,(rect.right-rect.left)*.035));
    rect.left+=padding;rect.right-=padding;rect.top+=padding;rect.bottom-=padding;
    // With the wide desktop observation card open, the emptied second beaker may sit behind
    // the card: only the beaker holding the mixture has to stay in view.
    const sideCardOnly = !state?.particleInspection && innerWidth >= SIDE_CARD_WIDE && !!document.querySelector('#app .observation-card.is-side');
    // Work desk (js/asamalar/deney.js): the frame follows what the student is doing (deskFocus).
    const odak = deskFocus();
    let points = sideCardOnly || odak === 'karisim' || odak === 'karisimTermometre' ? vesselCorners(main) : [...vesselCorners(main),...vesselCorners(secondary)];
    if (odak === 'termometre') points = thermometerReadPoints();
    const hideTherm = !!(state?.particleInspection && ['model', 'card'].includes(state.particleInspection.returnScreen));
    const meterIdle = odak === 'karisim' || (odak === 'beherler' && state.labStep === 'ready');
    if (thermometer.visible && !hideTherm && odak !== 'termometre' && !meterIdle) {
      const box = new THREE.Box3().setFromObject(thermometer);
      for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) points.push(new THREE.Vector3(x,y,z));
    }
    const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const direction = home.clone().sub(focus).normalize();
    const right = new THREE.Vector3().crossVectors(camera.up,direction).normalize(), up = new THREE.Vector3().crossVectors(direction,right);
    // Layout can run before the renderer's resize callback; fit the new viewport.
    const aspect=innerWidth/ekranBoy();
    const fitCamera = new THREE.PerspectiveCamera(viewFov.desk,aspect,camera.near,camera.far);
    const tangent = Math.tan(THREE.MathUtils.degToRad(fitCamera.fov/2));
    const ndcX = (rect.left+rect.right)/innerWidth-1, ndcY = 1-(rect.top+rect.bottom)/ekranBoy();
    function pose(distance) {
      const shift = right.clone().multiplyScalar(-ndcX*distance*tangent*aspect).addScaledVector(up,-ndcY*distance*tangent);
      const target = center.clone().add(shift), position = target.clone().addScaledVector(direction,distance);
      fitCamera.position.copy(position);fitCamera.lookAt(target);fitCamera.updateMatrixWorld();
      return {target,position,bounds:projectedBounds(points,fitCamera)};
    }
    let low = controls.minDistance, high = controls.maxDistance;
    for (let i=0;i<32;i++) {
      const middle=(low+high)/2, b=pose(middle).bounds;
      if (b.left>=rect.left && b.right<=rect.right && b.top>=rect.top && b.bottom<=rect.bottom) high=middle;
      else low=middle;
    }
    let fit = pose(high);
    // Geniş masaüstü (genel): kadraj genişlikten dolduğunda alt tarafta tezgâhın önü ve zemin kalıyordu;
    // içerik aşağı kaydırılır, boşluk üstte (duvar) kalır.
    if (odak === 'genel') {
      const bosAlt = rect.bottom - fit.bounds.bottom, bosUst = fit.bounds.top - rect.top;
      const kay = Math.min(bosAlt - (rect.bottom - rect.top) * 0.06, bosUst);
      if (kay > 4) {
        const dy = 2 * kay / ekranBoy() * high * tangent;
        fit.target.addScaledVector(up, dy); fit.position.addScaledVector(up, dy);
      }
    }
    cameraFraming = {safeRect,frameRect:rect};
    activeView = 'desk'; closeView = false;
    if (state) state.labView = 'desk';
    moveCamera(fit.position,fit.target,reducedMotion.matches ? 1 : 650,viewFov.desk);
  }

  /* Work-desk camera focus, by the student's task (same on desktop, landscape and portrait phones; the
     frame is always fitted into the scene box between the panels):
       termometre: a reading is due (before the pour, and once the change has stopped) — the display and
                   the beaker's rim, close enough to read the digits;
       karisim   : the change has stopped and the reading is in — only the beaker holding the mixture
                   (the emptied beaker may sit behind the Gözlem alanı);
       beherler  : otherwise — both beakers and the thermometer.
     Old layouts (no work desk) keep their own framing: null. */
  var okumaOdak = false;
  function deskFocus() {
    if (!state || state.screen !== 'lab' || state.particleInspection || (state.explanationReview && !dikeyEkran())) return null;
    if (!document.querySelector('.masa[data-asama="deney"][data-sahne="true"]')) return null;
    // Geniş masaüstü: sahnede yer var; termometre ve iki beher hep birlikte görünür, okumada yakınlaşma olmaz
    // (değer Ölçüm alanındaki canlı ekran kopyasında da okunur).
    if (dikeyEkran()) return state.labStep === 'observed' && !state.explanationReview && !(telefonda() && window.MebiExperiment.needsFinalReading(state)) ? 'karisimTermometre' : 'hepsi';
    if (genisMasa()) return state.labStep === 'observed' ? 'karisimTermometre' : 'genel';
    const E = window.MebiExperiment, r = E && E.reading ? E.reading(state) : {};
    // Termometreye yalnız öğrenci sıcaklık kutusuna dokununca yaklaşılır; kaydedince adımın olağan görünümüne dönülür.
    if (state.labStep === 'ready') return 'genel';
    if (state.labStep === 'observed') return 'karisimTermometre';
    return 'beherler';
  }
  function genisMasa() {
    if (document.documentElement.dataset.ekran !== 'masa') return false;
    const s = document.querySelector('.masa[data-asama="deney"] .masa-sahne'), r = s && s.getBoundingClientRect();
    return !!r && r.width >= 640 && r.height >= 420;
  }
  function thermometerReadPoints() {
    const points = [];
    const box = new THREE.Box3().setFromObject(thermoHead);
    for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) points.push(new THREE.Vector3(x,y,z));
    main.group.updateWorldMatrix(true,false);
    points.push(new THREE.Vector3(beakerWallX, beakerTopY + 0.02 * K, main.group.position.z), new THREE.Vector3(beakerWallX, tableY + 0.03 * K, main.group.position.z));
    return points;
  }
  let lastDeskFocus = null;
  function followDeskFocus() {
    copyLcd();
    const odak = deskFocus();
    if (dkSimdi && !dikeyDeney()) dikeyBirak();
    if (odak && dikeyEkran()) { dikeyIzle(); return; }
    // Son okumadan sonra gözlem paneli genişler, sahne daralır: odak aynı kalsa da kadraj yeniden kurulur.
    const sahne = odak && document.querySelector('.masa[data-sahne="true"] .masa-sahne');
    const anahtar = odak ? odak + '|' + (sahne ? Math.round(sahne.clientWidth / 8) + 'x' + Math.round(sahne.clientHeight / 8) : '') : null;
    if (anahtar === lastDeskFocus) return;
    lastDeskFocus = anahtar;
    if (odak && !drag && !pourCamera) frameWhenSettled();
  }

  // Frame the beakers once the step card has finished sliding in: the framing keeps clear of it.
  let settleFrame = 0;
  function frameWhenSettled() {
    const run = ++settleFrame;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const moving = document.getAnimations ? document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#app') && isFinite(a.effect.getComputedTiming().endTime)) : [];
      const timeout = new Promise(resolve => setTimeout(resolve, 1500));
      Promise.race([Promise.all(moving.map(a => a.finished.catch(() => {}))), timeout]).then(() => {
        if (run !== settleFrame || !state || state.screen !== 'lab' || !/^(ready|reacting|observed)$/.test(state.labStep) || drag || pourCamera) return;
        refreshLayout();
        centerBeakers();
      });
    }));
  }

  // Phones: the reading form shows a live copy of the LCD, so the value stays readable while the
  // keyboard covers the scene (tuy's notebook LCD).
  function copyLcd() {
    document.querySelectorAll('.temp-read-lcd canvas').forEach(c => { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(displayCanvas, 0, 0, c.width, c.height); });
  }
  function setTemperature(value) {
    temperature = value;
    const x = displayCanvas.getContext('2d'), W = 512, H = 282;
    const ON = '#1c221d', OFF = 'rgba(30,45,32,0.075)';
    const SEG = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', '': '' };
    const digit = (ch, x0, y0, w, h, t) => {
      const g = t * 0.18;
      const hs = (cx, cy, len) => { const l = len / 2, k = t / 2; x.moveTo(cx - l, cy); x.lineTo(cx - l + k, cy - k); x.lineTo(cx + l - k, cy - k); x.lineTo(cx + l, cy); x.lineTo(cx + l - k, cy + k); x.lineTo(cx - l + k, cy + k); x.closePath(); };
      const vs = (cx, cy, len) => { const l = len / 2, k = t / 2; x.moveTo(cx, cy - l); x.lineTo(cx + k, cy - l + k); x.lineTo(cx + k, cy + l - k); x.lineTo(cx, cy + l); x.lineTo(cx - k, cy + l - k); x.lineTo(cx - k, cy - l + k); x.closePath(); };
      const segs = { a: () => hs(x0 + w / 2, y0, w - 2 * g), g: () => hs(x0 + w / 2, y0 + h / 2, w - 2 * g), d: () => hs(x0 + w / 2, y0 + h, w - 2 * g),
        f: () => vs(x0, y0 + h / 4, h / 2 - 2 * g), b: () => vs(x0 + w, y0 + h / 4, h / 2 - 2 * g), e: () => vs(x0, y0 + 3 * h / 4, h / 2 - 2 * g), c: () => vs(x0 + w, y0 + 3 * h / 4, h / 2 - 2 * g) };
      const lit = SEG[ch] || '';
      for (const k of 'abcdefg') { x.beginPath(); segs[k](); x.fillStyle = lit.includes(k) ? ON : OFF; x.fill(); }
    };
    x.setTransform(1, 0, 0, 1, 0, 0);
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#c3cdb9'); bg.addColorStop(1, '#a9b5a0');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const shade = x.createLinearGradient(0, 0, 0, 26); shade.addColorStop(0, 'rgba(0,0,0,0.22)'); shade.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = shade; x.fillRect(0, 0, W, 26);
    x.font = '700 24px Arial, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillStyle = 'rgba(30,45,32,0.12)'; x.fillText('TUT', 30, 36); x.fillText('MAKS', 100, 36); x.fillText('MİN', 178, 36);
    x.strokeStyle = ON; x.lineWidth = 3; x.strokeRect(W - 74, 26, 38, 20); x.fillStyle = ON; x.fillRect(W - 36, 31, 4, 10); x.fillRect(W - 70, 30, 26, 12);
    const text = value.toFixed(1), negative = text[0] === '-';
    const digits = text.replace('-', '').replace('.', '').split('');
    if (negative) digits.unshift('-');
    while (digits.length < 4) digits.unshift('');
    const dw = 66, dh = 150, th = 17, pitch = 94, y0 = 78, x0 = 34;
    x.setTransform(1, 0, -0.09, 1, 0.09 * (y0 + dh / 2), 0);
    digits.slice(-4).forEach((ch, i) => digit(ch, x0 + i * pitch, y0, dw, dh, th));
    // decimal comma, not a point (Turkish number style, teacher review)
    const cx = x0 + 2 * pitch + dw + 14, cy = y0 + dh - 4;
    x.fillStyle = ON; x.beginPath(); x.arc(cx, cy, 11, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(cx + 4, cy + 6); x.quadraticCurveTo(cx + 6, cy + 24, cx - 8, cy + 34); x.lineTo(cx - 10, cy + 30); x.quadraticCurveTo(cx - 1, cy + 20, cx - 3, cy + 8); x.closePath(); x.fill();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = ON; x.font = '700 46px Arial, sans-serif'; x.textAlign = 'left'; x.fillText('°C', 418, 112);
    displayTexture.needsUpdate = true;
    copyLcd();
    displayTexture.userData.drawn = true;
  }

  function resize() {
    const w = window.innerWidth;
    const h = ekranBoy();
    // Only a real viewport resize changes projection.
    if (w !== viewportWidth || h !== viewportHeight) {
      const yalnizBoy = w === viewportWidth && viewportHeight > 0 && telefonda() && dkSimdi && dikeyDeney(), eskiBoy = viewportHeight;
      viewportWidth = w; viewportHeight = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, h < 650 ? 1.25 : 1.75));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      if (yalnizBoy) { dikeyBoyDegisti(eskiBoy, h); dikeyIzle(); }
      else if (dkSimdi) { dkSimdi = dkGecis = null; if (dikeyDeney()) { dikeyKadraj(); dikeyIzle(); } }
    }
    refreshLayout();
  }

  // Entrance (split screen): the title panel covers the left of the screen. The picture, not the
  // camera, is shifted so the beakers stand in the middle of the free right side and, where the
  // height allows, below the menu card. Leaving the entrance restores the plain projection.
  let menuShifted = false;
  function applyMenuShift() {
    const ad = state && state.screen === 'menu' && !state.stageReview && innerWidth <= 700 && ekranBoy() > innerWidth ? document.querySelector('#app[data-screen="menu"] .entrance-brand') : null;
    const dg = ad && document.querySelector('#app[data-screen="menu"] .entrance-menu');
    if (dg) {
      const kay = ad.closest('.entrance-card').scrollTop || 0, ust = ad.getBoundingClientRect().bottom + kay, alt = dg.getBoundingClientRect().top + kay;
      if (alt - ust > 60) {
        camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        const kn = [...vesselCorners(main), ...vesselCorners(secondary)], tk = new THREE.Box3().setFromObject(thermometer);
        for (const x of [tk.min.x,tk.max.x]) for (const yy of [tk.min.y,tk.max.y]) for (const z of [tk.min.z,tk.max.z]) kn.push(new THREE.Vector3(x,yy,z));
        const k = projectedBounds(kn);
        const o = Math.min((innerWidth - 32) / (k.right - k.left), (alt - ust - 28) / (k.bottom - k.top));
        camera.setViewOffset(innerWidth, ekranBoy(), (k.left + k.right) / 2 - innerWidth / 2 / o, (k.top + k.bottom) / 2 - (ust + alt) / 2 / o, innerWidth / o, ekranBoy() / o);
        camera.updateProjectionMatrix(); menuShifted = true; return;
      }
    }
    const panel = state && state.screen === 'menu' && !state.stageReview ? visibleRect(document.querySelector('#app[data-screen="menu"] .entrance-overview')) : null;
    const W = innerWidth, H = ekranBoy();
    const side = panel && panel.left <= 1 && panel.right < W * .8 && panel.bottom >= H - 2;
    if (!side && !menuShifted) return;
    camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    menuShifted = false;
    if (!side) return;
    const points = [...vesselCorners(main), ...vesselCorners(secondary)];
    const box = new THREE.Box3().setFromObject(thermometer);
    for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) points.push(new THREE.Vector3(x,y,z));
    const b = projectedBounds(points), menu = visibleRect(document.querySelector('#app[data-screen="menu"] .entrance-menu'));
    const dx = (panel.right + W) / 2 - (b.left + b.right) / 2;
    const bosW = W - panel.right, dar = (bosW - 36) / (b.right - b.left);
    if (dar < 1) {
      const ustY = menu ? menu.bottom + 16 : 0, yy = (b.bottom - b.top) * dar / 2, ortaY = Math.min(H - 10 - yy, Math.max(ustY + yy, ustY + (H - ustY) * .42));
      camera.setViewOffset(W, H, (b.left + b.right) / 2 - (panel.right + W) / 2 / dar, (b.top + b.bottom) / 2 - ortaY / dar, W / dar, H / dar);
      camera.updateProjectionMatrix(); menuShifted = true; return;
    }
    const dy = menu ? Math.max(0, Math.min(menu.bottom + 16 - b.top, H - 10 - b.bottom)) : 0;
    camera.setViewOffset(W, H, -dx, -dy, W, H); camera.updateProjectionMatrix();
    menuShifted = true;
  }
  let particleFramingSnapshot = null, particleFramingSize = "", sideFramingSnapshot = null, sideFramingSize = '';
  function refreshLayout() {
    applyMenuShift();
    const h = ekranBoy();
    const dock = document.getElementById('benchDock');
    const left = document.querySelector('.lab-live-card, .lab-reagent-panel');
    const app = document.getElementById('app');
    if (app) {
      const shell = document.querySelector('.mebi-top-shell'), stepper = document.querySelector('.mebi-stepper');
      const headerBottom = Math.max(shell ? shell.getBoundingClientRect().bottom : 0,stepper ? stepper.getBoundingClientRect().bottom : 0);
      // app.js owns this value once it manages the header (it knows the collected strip and the attached card).
      if (!app.dataset.headerManaged) app.style.setProperty('--lab-card-top', Math.ceil(headerBottom + (h < 650 ? 8 : 12)) + 'px');
      const pair = document.getElementById('beakerParticlePairBadge');
      app.style.setProperty('--particle-summary-bottom', Math.ceil(pair ? pair.getBoundingClientRect().bottom : 46) + 'px');
      app.style.setProperty('--particle-bottom-reserve', '16px');
    }
    if (left && !left.classList.contains('is-collapsed')) {
      const heading = left.querySelector('.lab-panel-heading');
      const content = left.querySelector('.lab-panel-content');
      const available = Math.max(180, h - left.getBoundingClientRect().top - 18);
      const needed = (heading ? heading.scrollHeight : 0) + (content ? content.scrollHeight : 0) + 38;
      const compact = needed > available;
      document.body.dataset.panelCompact = String(compact);
      if (compact && !panelWasCompact) {
        const list = left.querySelector('.lab-reagent-list');
        if (list) list.scrollTop = 0;
      }
      panelWasCompact = compact;
    } else {
      document.body.dataset.panelCompact = 'false';
      panelWasCompact = false;
    }
    if (dock && !dock.classList.contains('observation-live-dock')) {
      const topOffset = dock.getBoundingClientRect().top || 86;
      dock.style.maxHeight = Math.max(100, h - topOffset - 12) + 'px';
    }
    const inspection = !!state?.particleInspection && state.screen === 'lab' && document.querySelector('.beaker-particle-panel');
    if (inspection) {
      if (!particleFramingSnapshot) particleFramingSnapshot = {position:camera.position.clone(),target:controls.target.clone(),fov:camera.fov,view:activeView,close:closeView};
      const size = innerWidth + 'x' + ekranBoy() + (state?.particleInspection ? '-' + state.particleInspection.returnScreen + (state.particleInspection.lab ? '-lab' : '-card') : '');
      if (particleFramingSize !== size) { particleFramingSize = size; centerBeakers(); }
    } else if (particleFramingSnapshot) {
      const previous = particleFramingSnapshot; particleFramingSnapshot = null; particleFramingSize = '';
      activeView = previous.view; closeView = previous.close;
      if (state) state.labView = previous.view;
      moveCamera(previous.position,previous.target,1,previous.fov);
    }
    // Observation card docked at the side: frame the beakers in the remaining space and
    // return to the student's view when the card folds back into the strip.
    const sideCard = !inspection && state?.screen === 'lab' && document.querySelector('#app .observation-card.is-side');
    if (sideCard) {
      if (!sideFramingSnapshot) sideFramingSnapshot = {position:camera.position.clone(),target:controls.target.clone(),fov:camera.fov,view:activeView,close:closeView};
      const size = innerWidth + 'x' + ekranBoy() + '-' + Math.round(sideCard.getBoundingClientRect().width);
      if (sideFramingSize !== size) { sideFramingSize = size; centerBeakers(); }
    } else if (sideFramingSnapshot) {
      const previous = sideFramingSnapshot; sideFramingSnapshot = null; sideFramingSize = '';
      activeView = previous.view; closeView = previous.close;
      if (state) state.labView = previous.view;
      moveCamera(previous.position,previous.target,1,previous.fov);
    }
    updateCameraTools();
  }

  // Whether the mixture has visibly come to rest: everything poured, no gas still
  // leaving and no precipitate still drifting down. Without a tracker it counts as settled.
  function reactionStatus() {
    const s = lastSnapshot;
    if (!s) return { settled: true, known: false };
    const pouring = s.transfer < 1 - 1e-6;
    const gas = !!(s.gas && s.gas.active);
    const ppt = !!(s.ppt && s.ppt.visible > .01 && s.ppt.suspended > s.ppt.visible * .15);
    return { settled: !(pouring || gas || ppt), known: true, pouring, gas, ppt, slow: !!(s.gas && s.gas.slow) };
  }

  function moveCamera(position, target = focus, duration = 650, fov = 40) {
    if (FLAT) { position = home; target = focus; duration = 1; fov = viewFov.desk; }
    stopCameraInertia();
    zoomMotion = null;
    if (duration <= 1 || (typeof reducedMotion !== 'undefined' && reducedMotion.matches)) {
      cameraTransition = null;
      camera.position.copy(position);
      controls.target.copy(target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      controls.update();
      camera.lookAt(target);
      camera.updateMatrixWorld();
      return;
    }
    cameraTransition = { from: camera.position.clone(), to: position.clone(),
      targetFrom: controls.target.clone(), targetTo: target.clone(), fromFov: camera.fov, toFov: fov,
      started: performance.now(), duration };
  }

  function setView(view, duration = 650) {
    activeView = !FLAT && Object.prototype.hasOwnProperty.call(viewFov, view) ? view : 'desk';
    closeView = activeView === 'closeup';
    const position = activeView === 'wide' ? roomView : activeView === 'closeup' ? closeViewPosition : home;
    const target = activeView === 'wide' ? roomFocus : activeView === 'closeup' ? closeViewFocus : focus;
    moveCamera(position, target, reducedMotion.matches ? 1 : duration, viewFov[activeView]);
  }

  function sync(nextState, nextDispatch) {
    const wasInLab = state && (state.screen === 'lab' || state.screen === 'pool');
    state = nextState;
    dispatch = nextDispatch;
    if (!state.particleInspection) particleLoadError=false;
    if (particleLayer) particleLayer.sync(state);
    if (state.particleInspection) ensureParticleLayer();
    const experiment = window.MebiExperiment.get(state);
    if (drag && (state.screen !== 'lab' || state.labStep !== 'ready' || experiment.run !== motionRun || experiment.safetyOpen || experiment.mode !== 'manual')) {
      const oldDrag = drag; drag = null;
      if (oldDrag.capture.hasPointerCapture(oldDrag.pointerId)) oldDrag.capture.releasePointerCapture(oldDrag.pointerId);
    }
    const inLab = state.screen === 'lab' || state.screen === 'pool';
    mainNameplate.group.visible = false;
    secondaryNameplate.group.visible = false;
    document.body.dataset.labScreen = state.screen;
    const predictionStage = state.screen === 'pool' || (state.screen === 'lab' && state.labStep === 'predict');
    document.body.dataset.predictionStage = String(predictionStage);
    if (state.screen !== 'lab' && experiment.mode !== 'idle') window.MebiExperiment.park(state);
    host.inert = experiment.safetyOpen;
    host.style.pointerEvents = inLab && !experiment.safetyOpen ? 'auto' : 'none';
    controls.enabled = inLab && experiment.mode === 'idle' && !experiment.safetyOpen;
    overlay = document.querySelector('.bench-stage');
    mainLabel = document.getElementById('mainVessel');
    secondaryLabel = document.getElementById('dragReagentWrap');
    thermo = document.getElementById('digitalThermoWrap'); if (thermo) thermo.style.display = 'none';
    dragButton = null;
    handGuide = null;
    if (overlay && thermo) overlay.appendChild(thermo);
    if (inLab) {
      document.querySelectorAll('[data-lab-view]').forEach(button => {
        button.addEventListener('click', () => {
          const view = button.dataset.labView;
          if (view === 'close') {
            setView(activeView === 'closeup' ? 'desk' : 'closeup');
            button.setAttribute('aria-pressed', String(activeView === 'closeup'));
          } else if (view === 'general') {
            setView('wide');
          } else {
            setView('desk');
          }
        });
      });
    }
    if (!hasPlayedIntro) {
      hasPlayedIntro = true;
      camera.position.copy(home);
      controls.target.copy(focus);
      camera.fov = viewFov.desk;
      camera.updateProjectionMatrix();
      controls.update();
      activeView = 'desk';
    }
    [state.selectedSlot1, state.selectedSlot2].forEach((id, index) => {
      const filling = fillStreams[index];
      if (id !== filling.id) { filling.id = id; filling.started = performance.now(); }
    });
    const pair = state.selectedSlot1 + '|' + state.selectedSlot2;
    if (pair !== lastPair || motionRun !== experiment.run) {
      motionRun = experiment.run; motionAt = performance.now(); previousFlow = 0;
      lastPair = pair;
      main.group.position.set(-0.4, tableY, 0.48);
      secondary.group.position.copy(secondaryHome);
      secondary.group.rotation.set(0, 0, 0);
      main.level = 0.42;
      secondary.level = 0.52;
    }
    if (state.labStep !== lastStep) {
      dkYakin = false;
      if (state.labStep === 'reacting') reactionStarted = performance.now();
      if (state.labStep === 'predict' || state.labStep === 'ready') {
        secondary.group.position.copy(secondaryHome);
        secondary.group.rotation.set(0, 0, 0);
        main.level = 0.42; secondary.level = 0.52;
        liquidPour.clear(); powderPour.clear();
      }
      // The experiment starts in the "Beherleri Merkeze Al" framing, so the thermometer's display
      // can be read for the first temperature (on phones the desk view leaves it small and far).
      if (state.labStep === 'ready' && state.screen === 'lab' && !state.particleInspection && !state.explanationReview && !dikeyDeney()) frameWhenSettled();
      lastStep = state.labStep;
    }
    followDeskFocus();
    setTemperature(state.currentTemp);
    renderer.shadowMap.needsUpdate = true;
    resize();
    renderFrame();
    wake();
  }

  function pointerRay(event) {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / ekranBoy()) * 2 + 1);
    // View offsets are included by the projection matrix used by Raycaster.
    raycaster.setFromCamera(pointer, camera);
  }

  function beginDrag(event, force = false) {
    if (!state || state.screen !== 'lab' || state.labStep !== 'ready' || event.button > 0) return;
    const experiment = window.MebiExperiment.get(state);
    if (experiment.mode !== 'idle' || experiment.transfer >= 1) return;
    pointerRay(event);
    if (!force && !raycaster.intersectObject(secondary.group, true).length) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (!experiment.safetyAccepted) { dispatch('requestManualPour'); return; }
    if (!window.MebiExperiment.startManual(state)) return;
    cameraTransition = null; controls.enabled = false;
    const from = screenPoint(secondaryHome), to = screenPoint(main.group.position);
    drag = { startX:event.clientX, pointerId:event.pointerId, capture:event.currentTarget,
      travel:Math.max(110, Math.min(300, Math.abs(from.x - to.x) * 1.05)) };
    drag.capture.setPointerCapture(event.pointerId);
    if (window.MebiAudio) window.MebiAudio.playClick();
  }

  function dragMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    // Scrub the original automatic timeline. Rewinding changes the vessel pose,
    // while already transferred matter stays in the receiving beaker.
    window.MebiExperiment.scrub(state, (drag.startX - event.clientX) / drag.travel * 0.80);
  }

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const active = drag; drag = null;
    if (active.capture.hasPointerCapture(event.pointerId)) active.capture.releasePointerCapture(event.pointerId);
    window.MebiExperiment.release(state);
    controls.enabled = false;
  }

  // Dökme yalnızca alttaki "Beheri dök" düğmesiyle yapılır; beheri sürükleyerek dökme kaldırıldı.
  window.addEventListener('pointermove', dragMove);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('blur', () => { if (drag) endDrag({ pointerId:drag.pointerId }); });

  let dokunus = null;
  renderer.domElement.addEventListener('pointerdown', event => { dokunus = event.isPrimary ? { x:event.clientX, y:event.clientY, an:performance.now() } : null; });
  renderer.domElement.addEventListener('pointerup', event => {
    const d = dokunus; dokunus = null;
    if (!d || !event.isPrimary || performance.now() - d.an > 500 || Math.hypot(event.clientX - d.x, event.clientY - d.y) > 10) return;
    if (!telefonda() || !dkSimdi || !dikeyDeney() || sicaklikYaziyor() || pourCamera || !thermometer.visible) return;
    if (!dkYakin) {
      const box = new THREE.Box3().setFromObject(thermoHead), kose = [];
      for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) kose.push(new THREE.Vector3(x,y,z));
      const k = projectedBounds(kose);
      if (event.clientX < k.left - 8 || event.clientX > k.right + 8 || event.clientY < k.top - 8 || event.clientY > k.bottom + 8) return;
    }
    dkYakin = !dkYakin; dikeyKadraj();
  });

  function screenPoint(point) {
    projection.copy(point).project(camera);
    return { x: (projection.x + 1) * window.innerWidth / 2, y: (1 - projection.y) * ekranBoy() / 2 };
  }

  // Labels and drag targets live in .bench-stage; in the work-desk layout that box starts beside the panels,
  // not at the window's corner, so screen points are shifted into its own coordinates.
  function overlayOrigin() { const o = overlay && overlay.getBoundingClientRect(); return o ? { x:o.left, y:o.top } : { x:0, y:0 }; }
  function place(element, point, dy = 0) {
    if (!element) return;
    const p = screenPoint(point), o = overlayOrigin();
    element.style.left = (p.x - o.x).toFixed(1) + 'px';
    element.style.top = (p.y - o.y + dy).toFixed(1) + 'px';
  }

  function updateOverlays() {
    if (!state || (state.screen !== 'lab' && state.screen !== 'pool')) return;
    const mainPoint = screenPoint(main.group.position);
    const secondaryPoint = screenPoint(secondaryHome);
    const labelWidth = Math.min(window.innerWidth <= 1100 ? 176 : 210, Math.max(90, Math.abs(secondaryPoint.x - mainPoint.x) - 18));
    if (mainLabel) mainLabel.style.width = labelWidth + 'px';
    if (secondaryLabel) secondaryLabel.style.width = labelWidth + 'px';
    place(mainLabel, main.group.position.clone().add(new THREE.Vector3(0, 0.025, 0.22)), -2);
    place(secondaryLabel, secondaryHome.clone().add(new THREE.Vector3(0, 0.025, 0.22)), -2);
    // 3D dijital termometre artık beherin kenarına doğrudan 3B olarak monte edilmiştir.
    if (dragButton) {
      const top = screenPoint(secondary.group.position.clone().add(new THREE.Vector3(0, secondary.height * beakerScale, 0)));
      const base = screenPoint(secondary.group.position);
      const edge = screenPoint(secondary.group.position.clone().add(new THREE.Vector3(secondary.radius * beakerScale, 0, 0)));
      const width = Math.max(54, Math.abs(edge.x - base.x) * 2.3);
      const o = overlayOrigin();
      Object.assign(dragButton.style, { left: (base.x - width / 2 - o.x) + 'px', top: (top.y - 8 - o.y) + 'px',
        width: width + 'px', height: Math.max(50, base.y - top.y + 18) + 'px' });
      place(handGuide, secondary.group.position.clone().add(new THREE.Vector3(0, secondary.height * beakerScale, 0)), -18);
      // Keep the hint inside the scene box: in the work desk it would slide under the side panel.
      if (handGuide && overlay) { const half = handGuide.offsetWidth / 2, room = overlay.clientWidth; if (room > half * 2 + 8) handGuide.style.left = Math.min(Math.max(parseFloat(handGuide.style.left), half + 4), room - half - 4).toFixed(1) + 'px'; }
      const moving = window.MebiExperiment.get(state).mode !== 'idle';
      dragButton.style.visibility = moving && !drag ? 'hidden' : 'visible';
      if (handGuide) handGuide.style.visibility = moving || state.experiment.transfer >= 1 ? 'hidden' : 'visible';
    }

  }

  function setVesselContents(vessel, liquid, powder, color, opacity, angle = 0) {
    vessel.liquid.visible = liquid > 0.005;
    vessel.surface.visible = liquid > 0.005;
    vessel.powder.visible = vessel.grains.visible = powder > 0.005;
    const positions = vessel.liquid.geometry.attributes.position;
    const floor = vessel.floor + 0.002;
    const slope = Math.tan(angle);
    let plane = liquid;
    if (angle > 0.01 && liquid > 0) {
      const radius = vessel.innerRadius - 0.002, height = vessel.rimHeight - floor - 0.018;
      const samples = vessel.volumeSamples || (vessel.volumeSamples = Array.from({length:64}, (_, i) => Math.sqrt((i + .5) / 64) * Math.cos(i * 2.399963) * radius));
      let low = -radius * Math.abs(slope), high = height + radius * Math.abs(slope);
      for (let i = 0; i < 17; i++) {
        const mid = (low + high) / 2;
        const average = samples.reduce((sum, x) => sum + THREE.MathUtils.clamp(mid - x * slope, 0, height), 0) / samples.length;
        if (average < liquid) low = mid; else high = mid;
      }
      plane = (low + high) / 2;
    }
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const baseY = vessel.liquidBaseY[vertex];
      const y = baseY > 0.45
        ? floor + THREE.MathUtils.clamp(plane - positions.getX(vertex) * slope, 0.002, vessel.rimHeight - floor - 0.018)
        : floor;
      positions.setY(vertex, y);
    }
    positions.needsUpdate = true;
    vessel.liquid.geometry.computeVertexNormals();
    vessel.liquid.geometry.computeBoundingSphere();
    vessel.liquid.position.y = 0;
    vessel.liquid.scale.y = 1;
    if(!vessel.liquidSurface)vessel.liquidSurface=createLiquidSurface(vessel);
    vessel.liquidSurface.update(plane,slope,floor,vessel.rimHeight-floor-.018,opacity);
    vessel.powderMotion.update(powder, angle);
    vessel.liquid.material.color.set(color);
    vessel.liquid.material.opacity = angle > .05 ? Math.max(.32,opacity) : opacity;
    vessel.surface.material.color.set(color);
    vessel.powder.material.color.set(color);
    vessel.grains.material.color.set(color);
    if (vessel === main) lightProbe(liquid, color, vessel.liquid.material.opacity);
  }

  function updateContents(vessel, reagent, level, angle = 0) {
    const visual = window.MebiChemistry.appearance(reagent);
    setVesselContents(vessel, reagent && !reagent.solid ? level : 0,
      reagent && reagent.solid ? level : 0, visual.color, visual.opacity, angle);
  }

  function updateFilling(vessel, reagent, index, time) {
    const filling = fillStreams[index];
    const elapsed = performance.now() - filling.started;
    const duration = reducedMotion.matches ? 1 : 750;
    const p = Math.min(1, elapsed / duration);
    const active = !!reagent && p < 1 && state && state.screen === 'pool';
    // Selection fills emerge inside the vessel from the base upward.
    filling.flow.visible = false;
    filling.grains.visible = false;
    return active ? p : 1;
  }

  function updateExperiment(time) {
    const r1 = window.MebiData.getReagent(state && state.selectedSlot1);
    const r2 = window.MebiData.getReagent(state && state.selectedSlot2);
    const rx = state && state.activeReaction;
    const step = state ? state.labStep : 'predict';
    const experiment = state ? window.MebiExperiment.get(state) : null;
    const hasActiveRx = !!rx && rx.typeCategory !== 'none';
    const transfer = experiment ? experiment.transfer : (/^(reacting|observed)$/.test(step) ? 1 : 0);
    const reacting = hasActiveRx ? (step === 'reacting' || step === 'observed' || (step === 'pouring' && transfer > 0.03)) : (step === 'reacting' || step === 'observed');
    const now = performance.now(), dt = Math.min(.10, Math.max(0, (now - motionAt) / 1000)); motionAt = now;
    if (experiment && state.screen === 'lab' && (step === 'ready' || step === 'pouring')) {
      const complete = window.MebiExperiment.advance(state, document.hidden ? 0 : dt, reducedMotion.matches);
      if (experiment.flow > 0 && previousFlow === 0 && experiment.mode === 'manual' && window.MebiAudio) window.MebiAudio.playPour();
      previousFlow = experiment.flow;
      // Liquid pours sound for as long as the stream runs; the pitch rises as the receiving
      // 100 mL beaker fills (its air column shortens). Powder additions stay silent here.
      if (window.MebiAudio && window.MebiAudio.pourFlow && !(r2 && r2.solid)) {
        window.MebiAudio.pourFlow(experiment.flow, lastSnapshot ? lastSnapshot.liquidMl / 100 : experiment.transfer * .5);
      }
      if (hasActiveRx && experiment.transfer > 0.03) {
        const tProg = THREE.MathUtils.clamp((experiment.transfer - 0.03) / 0.85, 0, 1);
        const curT = rx.tempInit + (rx.tempFinal - rx.tempInit) * tProg;
        state.currentTemp = Math.round(curT * 10) / 10;
        const digitalValEl = document.getElementById('digitalTempValue');
        if (digitalValEl) digitalValEl.textContent = state.currentTemp.toFixed(1).replace('.', ',');
        const sensorEl = document.getElementById('sensorTempDisplay');
        if (sensorEl) {
          const curD = Math.round((state.currentTemp - rx.tempInit) * 10) / 10;
          const curSign = (curD > 0 ? '+' : '') + curD.toFixed(1).replace('.', ',');
          sensorEl.innerHTML = window.MebiSVG.icon('temp') + '<span>' + state.currentTemp.toFixed(1).replace('.', ',') + ' °C</span><span style="font-size:12px;opacity:0.9;margin-left:4px;">(ΔT: ' + curSign + ' °C)</span>';
        }
      }
      if (experiment.mode === 'idle' && !experiment.safetyOpen) controls.enabled = true;
      window.MebiExperiment.paint(state);
      if (complete && !completionQueued) {
        completionQueued = true;
        const run = experiment.run;
        setTimeout(() => {
          completionQueued = false;
          if (!state.experiment || state.experiment.run !== run) return;
          if (state.screen === 'lab') dispatch('finishPour');
          else state.experiment.completionNotified = false;
        }, 0);
      }
    }
    const pouring = !!experiment && experiment.mode !== 'idle' && state.screen === 'lab';
    // "Deneyi Tekrar Gözle" moves the camera like the real pour: the pour view while pouring, then
    // both beakers framed beside the review card (not the student's last camera position).
    const inspecting = !!state?.particleInspection, reviewing = !!state?.explanationReview;
    if (pouring && !pourCamera) {
      pourCamera = true;
      const yakindi = dkYakin; dkYakin = false;
      if (!inspecting) { if (dikeyDeney()) { if (!dkSimdi || yakindi) dikeyKadraj(); } else { setView('desk'); state.labView = 'desk'; } }
    } else if (!pouring && pourCamera) {
      pourCamera = false;
      // Partial pours keep the desk view; a finished transfer frames both beakers.
      if (!inspecting && state.screen === 'lab' && experiment && (reviewing || experiment.transfer >= 1)) { if (dikeyDeney()) dikeyIzle(); else centerBeakers(); }
    }
    const progress = pouring ? experiment.path : 0;
    const reactionProgress = state?.particleInspection && state.particleReplayProgress != null ? state.particleReplayProgress : state?.explanationReview ? state.explanationReplayProgress || 0 : reacting ? (step === 'pouring' ? THREE.MathUtils.clamp((transfer - 0.03) / 0.82, 0, 1) : THREE.MathUtils.clamp((performance.now() - reactionStarted) / 1200, 0, 1)) : 0;
    const fill1 = updateFilling(main, r1, 0, time);
    const fill2 = updateFilling(secondary, r2, 1, time);
    const mlDepth = (vessel, ml) => ml * Math.pow(vessel.height / 6.68, 3) / (Math.PI * Math.pow(vessel.innerRadius - .002, 2));
    const amount = window.MebiExperiment.defaults.solutionMl;
    updateContents(main, r1, (r1 && r1.solid ? .42 * window.MebiExperiment.initialAmount(r1).solidGrams : mlDepth(main, amount)) * fill1);
    const pose = window.MebiExperiment.sample(progress, r2 && r2.solid);
    const lift = pose.lift, returnPhase = pose.returning, pourAngle = pouring ? pose.angle : 0;
    updateContents(secondary, r2, (r2 && r2.solid ? .52 * window.MebiExperiment.initialAmount(r2).solidGrams : mlDepth(secondary, amount)) * fill2 * (1 - transfer), pourAngle);
    const mix = window.MebiChemistry.mixture(r1, r2, rx, transfer, reactionProgress);
    if (state && r1 && r2) mix.liquid = mlDepth(main, window.MebiExperiment.quantities(state).volume);
    const snap = stepReactionTracker(r1, r2, step, transfer, dt);
    if (snap && transfer > 0) applySnapshot(mix, snap, r1, r2, dt);
    if (transfer > 0) setVesselContents(main, mix.liquid, mix.powder, mix.color, mix.opacity);
    if (snap && transfer > 0 && snap.ppt && snap.ppt.type === 'coating') {
      // Slow surface reactions coat the remaining solid with the product colour.
      const coat = Math.min(.75, snap.ppt.formed / Math.max(1e-6, snap.extentFinal * 1));
      main.powder.material.color.lerp(new THREE.Color(snap.ppt.color), coat);
      main.grains.material.color.copy(main.powder.material.color);
    }
    const transferring = pouring && experiment.flow > 0 && transfer < 1 && r2;
    let liquidPourActive = false, pourStreamRan = false, powderPourRan = false;
    main.surface.scale.set(1, 1, 1);
    main.surface.rotation.set(0, 0, 0);
    if (pouring && r2) {
      secondary.group.rotation.z = pourAngle;
      const spoutLocal = secondary.spoutPoint.clone();
      const spoutOffset = spoutLocal.clone().multiplyScalar(beakerScale)
        .applyAxisAngle(new THREE.Vector3(0, 0, 1), pourAngle);
      const restSpout = secondaryHome.clone().add(spoutLocal.clone().multiplyScalar(beakerScale));
      const targetSpout = main.group.position.clone().add(new THREE.Vector3(
        main.radius * beakerScale * 0.30,
        main.height * beakerScale + 0.18 * pourVisualScale, 0));
      let desiredSpout;
      if (progress < 0.22) {
        desiredSpout = restSpout.clone().lerp(targetSpout, lift);
        desiredSpout.y += Math.sin(lift * Math.PI) * 0.16 * pourVisualScale;
      } else if (progress < 0.80) {
        desiredSpout = targetSpout.clone();
      } else {
        desiredSpout = targetSpout.clone().lerp(restSpout, returnPhase);
        desiredSpout.y += Math.sin(returnPhase * Math.PI) * 0.12 * pourVisualScale;
      }
      secondary.group.position.copy(desiredSpout).sub(spoutOffset);
      const start = secondary.group.localToWorld(spoutLocal.clone());
      const end = main.group.position.clone();
      end.x += main.radius * beakerScale * 0.30;

      // Beher 1 içindeki anlık sıvı/katı yüzeyi (Dökme akışı yüzeye çarpar ve sıvı doldukça yükselir)
      let localSurfaceY = 0.07;
      if (mix && mix.liquid > 0.005) {
        localSurfaceY = main.floor + .002 + mix.liquid;
      } else if (mix && mix.powder > 0.005) {
        localSurfaceY = 0.065 + (mix.powder * 0.35);
      } else if (r1 && !r1.solid) {
        localSurfaceY = main.floor + .002 + mlDepth(main, amount) * fill1;
      } else if (r1 && r1.solid) {
        localSurfaceY = 0.065 + (0.42 * window.MebiExperiment.initialAmount(r1).solidGrams * fill1 * 0.35);
      }
      end.y = main.group.position.y + (localSurfaceY * beakerScale);
      end.z = main.group.position.z;

      const visual = window.MebiChemistry.appearance(r2);
      liquidPourActive = !r2.solid && !!transferring;
      if (!r2.solid) {
        // Visual flow: the experiment's rate, a head term that weakens as the
        // source empties (Torricelli, v ∝ √h) and a short start-up ramp.
        const rate = THREE.MathUtils.clamp(experiment.flow / .5, 0, 1);
        const head = .45 + .55 * Math.sqrt(Math.max(0, 1 - transfer));
        const ramp = .4 + .6 * Math.min(1, transfer / .05);
        const hasLiquid = (mix && mix.liquid > 0.005) || (!!r1 && !r1.solid);
        pourSpout.copy(start);
        pourCenter.set(main.group.position.x, end.y, main.group.position.z);
        const impact = liquidPour.update({
          dt: document.hidden ? 0 : dt, time, active: liquidPourActive, spout: pourSpout,
          surfaceY: end.y, floorY: main.group.position.y + main.floor * beakerScale,
          center: pourCenter, innerRadius: main.innerRadius * beakerScale, liquid: hasLiquid,
          flow: liquidPourActive ? rate * head * ramp : 0,
          color: visual.color, opacity: visual.opacity, reduced: reducedMotion.matches
        });
        pourStreamRan = true;
        if (impact) { impactWorld.copy(impact); main.group.worldToLocal(impactWorld); effectImpact.x = impactWorld.x; effectImpact.z = impactWorld.z; }
        if (impact && hasLiquid && !reducedMotion.matches) main.surface.rotation.set(0.005 * Math.sin(time * 19),
          0, 0.006 * Math.cos(time * 16));
      }
      if (r2.solid) {
        const flowing = !!transferring;
        const hasLiquid = (mix && mix.liquid > 0.005) || (!!r1 && !r1.solid);
        pourSpout.copy(start);
        pourCenter.set(main.group.position.x, end.y, main.group.position.z);
        powderPour.update({
          dt: document.hidden ? 0 : dt, time, active: flowing, spout: pourSpout,
          surfaceY: end.y, floorY: main.group.position.y + (main.floor + .004) * beakerScale,
          rimY: main.group.position.y + main.rimHeight * beakerScale,
          center: pourCenter, innerRadius: main.innerRadius * beakerScale, liquid: hasLiquid,
          // CaCO₃ is insoluble; the carbonate/hydrogencarbonate salts dissolve.
          soluble: r2.id !== 'CaCO3',
          flow: flowing ? THREE.MathUtils.clamp(experiment.flow / .5, 0, 1) : 0,
          color: visual.color
        });
        powderPourRan = true;
        impactWorld.copy(end); main.group.worldToLocal(impactWorld); effectImpact.x = impactWorld.x; effectImpact.z = impactWorld.z;
      }
    }
    if (!pourStreamRan) liquidPour.update({ dt: document.hidden ? 0 : dt, time, active: false, flow: 0, reduced: reducedMotion.matches });
    if (!powderPourRan) powderPour.update({ dt: document.hidden ? 0 : dt, time, active: false, flow: 0 });
    if (!(pouring && r2) && !drag) {
      main.surface.scale.set(1, 1, 1);
      // Gözlemde boş 2. beher masanın sağ arkasına çekilir; tekrar izlemede ve yeniden başlatınca yerine döner.
      const bosBeherCekil = !!state && state.screen === 'lab' && state.labStep === 'observed' && !state.explanationReview && !state.particleInspection && transfer >= 1;
      secondary.group.position.lerp(bosBeherCekil ? secondaryAway : secondaryHome, bosBeherCekil ? 0.06 : 0.12);
      secondary.group.rotation.z *= 0.82;
    }
    updateReactionEffects(snap, mix, dt, time, step, transfer);
  }

  // Keeps one stoichiometry tracker per run, pair and condition. It restarts
  // when the transfer runs backwards (a replay) and fast-forwards when the
  // scene opens on a finished experiment or the user prefers reduced motion.
  function stepReactionTracker(r1, r2, step, transfer, dt) {
    const S = window.MebiStoichiometry;
    if (!S || !state || !r1 || !r2) { lastSnapshot = null; return null; }
    const run = state.experiment ? state.experiment.run : '';
    const condition = window.MebiData.reactionCondition ? window.MebiData.reactionCondition(r1.id, r2.id) : null;
    const key = r1.id + '|' + r2.id + '|' + run + '|' + (condition || '-');
    if (!reactionTracker || key !== trackerKey || transfer < trackerTransfer - 1e-6) {
      reactionTracker = S.createTracker({ r1: r1.id, r2: r2.id, condition });
      trackerKey = key; trackerSettled = false; lastExtent = 0; hazeLevel = 0;
      gasEmitter.reset(); precipitate.reset(); colorField.reset();
      if (transfer >= 1 && /^(reacting|observed)$/.test(step)) { reactionTracker.settle(90, 1); trackerSettled = true; }
      const first = reactionTracker.snapshot(); shownLiquidColor.set(first.liquidMl > 0 ? first.color : '#ffffff');
    }
    trackerTransfer = transfer;
    let snap = reactionTracker.step(document.hidden ? 0 : dt, transfer);
    if (reducedMotion.matches && transfer >= 1 && !trackerSettled) { snap = reactionTracker.settle(90, 1); trackerSettled = true; }
    lastSnapshot = snap;
    return snap;
  }

  function applySnapshot(mix, snap, r1, r2, dt) {
    // Bulk colour follows the mixed composition with a spreading lag; the
    // local plume (color-field.js) shows where the change starts.
    if (snap.liquidMl > 0) {
      shownLiquidColor.lerp(new THREE.Color(snap.color), reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 1.4));
      mix.color = '#' + shownLiquidColor.getHexString();
      mix.opacity = Math.min(.66, .24 + snap.colorStrength * .45);
    }
    // Remaining solid: reacted or dissolved solid leaves the bed; CaCO₃ stays.
    if (snap.solid && snap.liquidMl > 0 && !(r1.solid && r2.solid)) {
      const grams = window.MebiExperiment.initialAmount(snap.solid.id).solidGrams;
      const base = (snap.solid.id === r1.id ? .42 : .34) * grams;
      mix.powder = base * (snap.solid.initial ? snap.solid.inBeaker / snap.solid.initial : 0);
    }
  }

  function updateReactionEffects(snap, mix, dt, time, step, transfer) {
    const floorY = main.floor + .002, surfaceY = floorY + mix.liquid, liquid = mix.liquid > .005;
    const powderTop = mix.powder > .005 ? .065 + mix.powder * .35 : floorY;
    const innerRadius = main.innerRadius - .004, reduced = reducedMotion.matches;
    const fxDt = document.hidden ? 0 : dt;
    const gas = snap && transfer > 0 ? snap.gas : null;
    gasEmitter.update({ dt: fxDt, gas, surfaceY, floorY: Math.max(floorY, powderTop - .01), innerRadius, impact: effectImpact,
      liquid, reduced, mobile: mobileEffects, solidPoint: (random) => solidBirthPoint(random, powderTop) });
    // Insoluble grains (CaCO₃) stir up a brief haze of fines that settles again.
    const grains = powderPour.summary();
    hazeLevel = hazeLevel * Math.exp(-fxDt / 4) + (snap && snap.solid && !snap.solid.soluble ? grains.sinking * .0009 : 0);
    hazeLevel = Math.min(.6, hazeLevel);
    const ppt = precipitate.update({ dt: fxDt, time, ppt: snap && transfer > 0 ? snap.ppt : null, surfaceY, floorY,
      bedBase: Math.max(floorY, powderTop), innerRadius, impact: effectImpact, liquid, haze: hazeLevel, reduced });
    const sources = [];
    const r2 = state && window.MebiData.getReagent(state.selectedSlot2);
    const experiment = state && state.experiment;
    if (r2 && !r2.solid && experiment && experiment.flow > 0 && transfer < 1) {
      const look = window.MebiChemistry.appearance(r2);
      if (look.color.toLowerCase() !== '#ffffff') sources.push({ color: look.color, strength: Math.min(1, experiment.flow / .4) });
    }
    if (snap && snap.liquidMl > 0 && reactionTracker && reactionTracker.profile && reactionTracker.profile.colorProduct) {
      const formed = Math.max(0, snap.extent - lastExtent);
      if (formed > 0 && fxDt > 0) sources.push({ color: reactionTracker.profile.colorProduct, strength: Math.min(1, formed / fxDt / 1.5) });
    }
    lastExtent = snap ? snap.extent : 0;
    colorField.update({ dt: fxDt, sources, impact: effectImpact, surfaceY, floorY, innerRadius, liquid, reduced });
    // Reaction sounds follow the stoichiometry snapshot: the fizz loop tracks the gas vent rate,
    // and a soft cue marks the moment a precipitate first becomes visible.
    if (window.MebiAudio && window.MebiAudio.gasLevel && state && state.screen === 'lab' && gas && gas.active) {
      window.MebiAudio.gasLevel(Math.min(1, .25 + gas.rate * 1.5));
    }
    if (snap && snap.ppt && snap.ppt.visible > .01 && transfer > 0 && experiment && !experiment.precipCuePlayed && /^(pouring|reacting)$/.test(step)) {
      experiment.precipCuePlayed = true;
      if (window.MebiAudio && window.MebiAudio.playPrecipitate) window.MebiAudio.playPrecipitate();
    }
    updateTimeScaleLabel(snap, step, transfer, ppt);
  }

  // Gas from solids rises from sinking grains and the bed surface.
  function solidBirthPoint(random, powderTop) {
    const world = powderPour.sample(random);
    if (world && random() < .6) { solidLocal.copy(world); main.group.worldToLocal(solidLocal); return solidLocal; }
    if (!main.powder.visible) return world ? (solidLocal.copy(world), main.group.worldToLocal(solidLocal)) : null;
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * (main.innerRadius - .03);
    return solidLocal.set(Math.cos(a) * r, powderTop, Math.sin(a) * r);
  }

  function effectSummary() {
    const s = lastSnapshot;
    return { gas: gasEmitter.summary(), snapshot: s && { key: s.key, condition: s.condition, timeScale: s.timeScale, time: s.time, color: s.color,
      gas: s.gas && { produced: s.gas.produced, vented: s.gas.vented, rate: s.gas.rate, active: s.gas.active },
      ppt: s.ppt && { type: s.ppt.type, formed: s.ppt.formed, settled: s.ppt.settled, suspended: s.ppt.suspended },
      solid: s.solid && { id: s.solid.id, inBeaker: s.solid.inBeaker, initial: s.solid.initial } },
      sediment: main.sediment.visible ? main.sediment.scale.y : 0, timeLabel: timeScaleLabel ? timeScaleLabel.textContent : '' };
  }

  // Slow processes (settling, slow decomposition) are time-compressed on screen.
  function updateTimeScaleLabel(snap, step, transfer, ppt) {
    const host = renderer.domElement.parentElement;
    if (!host) return;
    if (!timeScaleLabel) {
      timeScaleLabel = document.createElement('div');
      timeScaleLabel.className = 'lab-time-scale';
      timeScaleLabel.setAttribute('role', 'status');
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.appendChild(timeScaleLabel);
    }
    const busy = snap && transfer > .03 && /^(pouring|reacting|observed)$/.test(step) &&
      ((snap.gas && snap.gas.active && snap.gas.slow) || (snap.ppt && snap.ppt.suspended > snap.ppt.visible * .03 && snap.ppt.visible > .01));
    const parts = [];
    // Teacher review: on time-compressed pairs the representative elapsed time is shown too.
    if (busy && snap.timeScale > 1) { const real = (snap.time || 0) * snap.timeScale, m = Math.round(real / 60); parts.push('×' + snap.timeScale + ' hızlı · temsili ≈ ' + (real < 60 ? Math.round(real) + ' s' : m + ' dk')); }
    const spec = snap && snap.condition && window.MebiStoichiometry.conditionSpec(snap.key, snap.condition);
    if (spec && spec.molarity && Object.keys(spec.molarity).length && transfer > .03) parts.push('Sanal koşul: ' + spec.short);
    const text = parts.join(' · '), label = busy && snap.timeScale > 1 ? 'Zaman ' + snap.timeScale + ' kat hızlandırıldı' : text;
    if (timeScaleLabel.textContent !== text) { timeScaleLabel.textContent = text; timeScaleLabel.setAttribute('aria-label', label); timeScaleLabel.title = label; }
    const visible = !!text && state.screen === 'lab';
    timeScaleLabel.hidden = !visible;
    if (visible) placeTimeScaleLabel(host);
  }
  // Minimal pill right under the reacting (first) beaker, following the camera.
  const timeScaleAnchor = new THREE.Vector3();
  function placeTimeScaleLabel(host) {
    main.group.updateMatrixWorld();
    timeScaleAnchor.set(0, 0, main.radius); main.group.localToWorld(timeScaleAnchor).project(camera);
    const canvas = renderer.domElement.getBoundingClientRect(), box = host.getBoundingClientRect();
    const x = canvas.left - box.left + (timeScaleAnchor.x + 1) / 2 * canvas.width;
    const y = canvas.top - box.top + (1 - timeScaleAnchor.y) / 2 * canvas.height + 10;
    const floor = box.height - 8;
    // Work desk: keep it inside the scene box, between the side panels.
    const sahne = document.querySelector('.masa[data-sahne="true"] .masa-sahne'), s = sahne && sahne.getBoundingClientRect();
    const lo = s && s.width ? s.left - box.left : 0, hi = s && s.width ? s.right - box.left : box.width;
    const half = timeScaleLabel.offsetWidth / 2, left = Math.max(lo + half + 8, Math.min(hi - half - 8, x)), top = Math.max(8, Math.min(floor - timeScaleLabel.offsetHeight, y));
    const value = Math.round(left) + 'px,' + Math.round(top) + 'px';
    if (timeScaleLabel.dataset.at !== value) { timeScaleLabel.dataset.at = value; timeScaleLabel.style.transform = 'translate(' + Math.round(left) + 'px,' + Math.round(top) + 'px) translateX(-50%)'; }
  }
  function renderFrame() {
    const time = clock.getElapsedTime();
    if (dkGecis) {
      const t = Math.min(1, (performance.now() - dkGecis.an) / 600), e = t * t * (3 - 2 * t), a = dkGecis.bas, s = dkGecis.son;
      dikeyUygula({ x: a.x + (s.x - a.x) * e, y: a.y + (s.y - a.y) * e, o: 1 / (1 / a.o + (1 / s.o - 1 / a.o) * e) }); if (t === 1) dkGecis = null;
    }
    if (cameraTransition) {
      const t = reducedMotion.matches ? 1 : Math.min(1, (performance.now() - cameraTransition.started) / cameraTransition.duration);
      const eased = t * t * (3 - 2 * t);
      camera.position.lerpVectors(cameraTransition.from, cameraTransition.to, eased);
      controls.target.lerpVectors(cameraTransition.targetFrom, cameraTransition.targetTo, eased);
      camera.fov = THREE.MathUtils.lerp(cameraTransition.fromFov, cameraTransition.toFov, eased);
      camera.updateProjectionMatrix();
      if (t === 1) cameraTransition = null;
    }
    if (zoomMotion) {
      const now = performance.now(), offset = camera.position.clone().sub(controls.target), distance = offset.length();
      const desired = THREE.MathUtils.clamp(zoomMotion.distance,controls.minDistance,controls.maxDistance);
      const next = reducedMotion.matches ? desired : THREE.MathUtils.lerp(distance,desired,1-Math.exp(-Math.min(120,now-zoomMotion.at)/65));
      zoomMotion.at = now;
      offset.setLength(Math.abs(next-desired)<.00001 ? desired : next);
      camera.position.copy(controls.target).add(offset);
      if (Math.abs(next-desired)<.00001) zoomMotion = null;
    }
    controls.update();
    const cameraFloor = tableY + .008;
    if ((!state || !state.particleInspection) && controls.minDistance < 1.1) controls.minDistance = Math.min(1.1,camera.position.distanceTo(controls.target));
    // A dolly ends at the room boundary instead of chasing an unreachable target.
    if (zoomMotion && (camera.position.x < cameraBounds.min.x || camera.position.x > cameraBounds.max.x || camera.position.y < cameraFloor || camera.position.y > cameraBounds.max.y || camera.position.z < cameraBounds.min.z || camera.position.z > cameraBounds.max.z)) zoomMotion = null;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, cameraBounds.min.x, cameraBounds.max.x);
    camera.position.y = THREE.MathUtils.clamp(camera.position.y, cameraFloor, cameraBounds.max.y);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, cameraBounds.min.z, cameraBounds.max.z);
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    const recordedState = state;
    const hideThermometer = !!(recordedState?.particleInspection && ['model', 'card'].includes(recordedState.particleInspection.returnScreen));
    thermometer.visible = !hideThermometer;
    if (recordedState?.explanationReview) {
      const replay=recordedState.explanationReview,now=performance.now();
      const delta=replay.frameAt==null?0:Math.min(.1,Math.max(0,(now-replay.frameAt)/1000));replay.frameAt=now;
      state=window.MebiExperiment.replayState(recordedState,document.hidden||replay.paused?0:delta);
      window.MebiExperiment.paint(state);setTemperature(state.currentTemp);
      window.MebiExperiment.updateReviewCard(replay,state);
    } else if (particleLayer) state = particleLayer.displayState(recordedState);
    const displayState = state;
    updateExperiment(time);
    state = recordedState;
    if (particleLayer) particleLayer.update(recordedState,displayState);
    renderer.render(scene, camera);
    if (recordedState?.explanationReview) kareAl(recordedState.explanationReview, displayState.experiment.transfer);
    updateOverlays();
  }
  // Teacher review: the replay keeps three pictures of the mixing beaker (start, during pouring, end), taken
  // from the same frame the student sees.
  function kareAl(replay, transfer) {
    const kare = replay.kare || (replay.kare = {});
    const ad = replay.elapsed >= 9 ? 'end' : transfer >= .6 ? 'mid' : transfer === 0 && replay.elapsed > .15 ? 'start' : '';
    if (!ad || kare[ad]) return;
    const b = projectedBounds(vesselCorners(main)), canvas = renderer.domElement, k = canvas.width / innerWidth;
    const pay = (b.right - b.left) * .06, x = b.left - pay, y = b.top - pay, g = b.right - b.left + 2 * pay, h = b.bottom - b.top + 2 * pay;
    const out = document.createElement('canvas'); out.width = 220; out.height = Math.max(1, Math.round(220 * h / g));
    out.getContext('2d').drawImage(canvas, x * k, y * k, g * k, h * k, 0, 0, out.width, out.height);
    kare[ad] = out.toDataURL('image/jpeg', .86);
  }

  // Render on demand. Screens and dialogs that cover the whole laboratory keep the
  // last frame ('frozen'); while a card covers a resting scene, frames are drawn only
  // for a short while after a change ('idle'); everything else draws every frame ('live').
  const WAKE_MS = 1600;
  let awakeUntil = 0, frameRequested = false;
  function wake(ms = WAKE_MS) { awakeUntil = Math.max(awakeUntil, performance.now() + ms); }
  function requestFrame() { frameRequested = true; wake(); }
  function coveringCard() {
    const card = document.querySelector('#app .prediction-card:not([data-floating-ghost]):not(dialog)');
    return !!card && !card.classList.contains('is-minimized') && !card.classList.contains('is-collapsed');
  }
  function renderMode() {
    if (!state) return 'live';
    const experiment = window.MebiExperiment.get(state);
    if (experiment.safetyOpen) return 'frozen';
    if (state.particleInspection || state.explanationReview) return 'live';
    if (state.screen !== 'lab' && state.screen !== 'pool') return 'frozen';
    if (dkGecis || cameraTransition || zoomMotion || drag || state.isFilling || experiment.mode !== 'idle') return 'live';
    if (state.screen === 'pool') return 'idle';
    if (/^(pouring|reacting)$/.test(state.labStep) || (state.labStep === 'observed' && !reactionStatus().settled)) return 'live';
    // The flat camera has no inertia: a resting experiment needs no new frames.
    return FLAT || coveringCard() ? 'idle' : 'live';
  }

  // Hidden lab: the particle card covers the screen, so only its 2D canvases are drawn.
  const labHidden = () => !!(state && state.particleInspection && !state.particleInspection.lab && state.screen === 'lab');
  function renderParticlesOnly() {
    if (!particleLayer) return;
    const display = particleLayer.displayState(state);
    particleLayer.update(state, display);
  }
  function animate() {
    frame = requestAnimationFrame(animate);
    if (labHidden()) { frameRequested = false; renderParticlesOnly(); return; }
    const now = performance.now(), mode = renderMode();
    if (!frameRequested && (mode === 'frozen' || (mode === 'idle' && now > awakeUntil))) return;
    frameRequested = false;
    lastFrameAt = now;
    renderFrame();
  }

  function resume() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!document.hidden) animate();
  }

  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame); frame = 0;
    document.body.classList.remove('lab-3d-active');
    window.LabScene.available = false;
    host.style.visibility = 'hidden';
    if (window.TepkimeArenasi) window.TepkimeArenasi.render(false);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    host.style.visibility = '';
    window.LabScene.available = true;
    document.body.classList.add('lab-3d-active');
    if (window.TepkimeArenasi) window.TepkimeArenasi.render(false);
    resume();
  });
  // A resize clears the canvas, so it always draws a fresh frame, even when frozen.
  window.addEventListener('resize', () => requestAnimationFrame(() => { resize(); requestFrame(); }));
  // User input takes priority over a preset-camera transition.
  controls.addEventListener('start', () => { cameraTransition = null; zoomMotion = null; wake(); });
  // Damped orbiting keeps reporting changes until the camera comes to rest.
  controls.addEventListener('change', () => wake());
  document.addEventListener('visibilitychange', resume);
  if (FLAT) renderer.onready = requestFrame;
  window.LabScene = {
    available: true,
    flat: FLAT,
    // js/experiment.js: sıcaklık kutusu odakta mı (termometre yakın planı).
    okumaOdagi: (acik) => { okumaOdak = !!acik; followDeskFocus(); },
    kadrajYenile: () => { if (state) { dikeyKaydir(); dikeyIzle(); } },
    handlesTransfer: true,
    // Read-only scene values also allow the shared trajectory to be verified.
    getTransferPose: () => ({ path:state && state.experiment ? state.experiment.path : 0, angle:secondary.group.rotation.z, position:secondary.group.position.toArray(), home:secondaryHome.toArray(), screen:screenPoint(secondary.group.position.clone().add(new THREE.Vector3(0,.20,0))), powder:secondary.powderMotion.summary, powderFlow:powderPour.summary().flowing, powderGrains:powderPour.summary(), liquids:[main,secondary].map(v=>({visible:v.liquid.visible,opacity:v.liquid.material.opacity,surface:v.surface.visible,surfaceOpacity:v.surface.material.opacity,surfaceVertices:v.liquidSurface?.summary?.vertices||0})), stream:liquidPour.summary(), effects:effectSummary(), probeLight:probeInLiquid.visible ? probeInLiquid.material.opacity : 0, spout:secondary.group.localToWorld(secondary.spoutPoint.clone()).toArray() }),
    sync,
    refreshLayout: () => { refreshLayout(); requestFrame(); },
    reactionStatus,
    getCameraState: () => ({position:camera.position.toArray(),target:controls.target.toArray(),projection:camera.projectionMatrix.toArray(),fov:camera.fov,view:activeView,near:camera.near,minDistance:controls.minDistance,zoomToCursor:controls.zoomToCursor,thermometerVisible:thermometer.visible}),
    getCameraFraming: () => ({...cameraFraming,beakers:[projectedBounds(vesselCorners(main)),projectedBounds(vesselCorners(secondary))]}),
    getParticleState: () => particleLayer && particleLayer.enabled ? particleLayer.getSummary() : null,
    // Number of 3D frames drawn so far (the hidden-lab mode must not draw any).
    getFrameCount: () => renderer.info.render.frame,
    getReplayState: () => {
      if(!state?.explanationReview)return null;
      const display=window.MebiExperiment.replayState(state,0);
      return {elapsed:state.explanationReview.elapsed,transfer:display.experiment.transfer,path:display.experiment.path,temperature:display.currentTemp,quantities:window.MebiExperiment.quantities(display),finished:state.explanationReview.elapsed>=9};
    },
    setTemperature: value => { setTemperature(value); requestFrame(); },
    setView: (view, duration) => { setView(view, duration); requestFrame(); },
    getRenderMode: () => renderMode()
  };
  document.body.classList.add('lab-3d-active');
  loaderProgress(0.75);
  resize();
  setTemperature(22);
  if (window.TepkimeArenasi) sync(window.TepkimeArenasi.state, window.TepkimeArenasi.dispatch);
  animate();
  // Compile every shader while the loader is still up (in parallel where the GPU driver allows),
  // so the first frames after it closes, or entering the arena later, do not stall.
  const closeLoader = () => requestAnimationFrame(() => requestAnimationFrame(dismissLabLoader));
  let warmed = false;
  const warm = () => { if (warmed) return; warmed = true; requestFrame(); closeLoader(); };
  try {
    if (renderer.compileAsync) renderer.compileAsync(scene, camera).then(warm, warm);
    else { renderer.compile(scene, camera); warm(); }
  } catch (error) { warm(); }
  // Never keep the student waiting on a slow driver.
  setTimeout(warm, 6000);
}
