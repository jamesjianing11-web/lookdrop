/* =====================================================================
   LookDrop 3D 模特展台
   - 模型：models/looks/<id>.glb，每套穿搭一个穿好整套衣服的 3D 模特（Meshy 先按模特和商品图生成全身图，
     再图生 3D，Private 授权；减面到约 4 万三角面，贴图转 WebP、几何用 meshopt 压缩）。
   - Three.js r171（vendor/three，MIT），按需加载：只有打开 3D 模特时才下载模型。
   - 交互：鼠标 / 触屏左右拖动旋转（带惯性），“转一圈”，换一套。
   - 渲染：按需渲染（静止时不占 GPU）；ACES 色调映射 + sRGB 输出；
     室内环境光 + 暖色主光 + 冷色轮廓光 + 柔和阴影。
   - 每个模型是一整块网格（衣服、头发、身体连在一起），换装 = 换成另一套穿搭的模型，不能单件替换。
   ===================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function webglSupported() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
  catch (e) { return false; }
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();            // url -> Promise<THREE.Group>
function loadURL(url, onProgress) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve, reject) => {
      loader.load(url, gltf => resolve(gltf.scene),
        e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); },
        err => { cache.delete(url); reject(err); });
    }));
  }
  return cache.get(url);
}

/* 单品 3D 模型：models/products/<item_id>.glb（Meshy 批量图生 3D，Private 授权）。
   只收录逐个检查过、形状和颜色都对得上商品图的款；不在表里的单品不显示「3D 看款」。 */
const PRODUCT_MODELS = new Set(['C001', 'C002', 'C003', 'C004', 'C005', 'C006', 'C007', 'C008', 'C009', 'C010', 'C011', 'C012', 'C013', 'C014', 'C015', 'C016', 'C017', 'C018', 'C025', 'C026', 'C027', 'C028', 'C029', 'C030', 'C031', 'C032', 'C033', 'C034', 'C035', 'C036', 'C038', 'C039', 'C040', 'C041', 'C042']);

let view = null, pview = null;

function createView(el, opts = {}) {
  const product = !!opts.product;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // 单品用 ACES；整套模特用 Neutral，ACES 会把浅肤色和浅色布料压成发灰的白
  renderer.toneMapping = product ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = product ? 0.86 : 0.72;   // Meshy 贴图本身偏亮，压一点曝光，肤色和衣服颜色更接近原图
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'stage3d-canvas';
  canvas.setAttribute('role', 'img');

  const scene = new THREE.Scene();
  // 柔和的室内环境光：给布料、皮肤一层均匀的反射，避免死黑
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  // 主光：左前上方，暖色，投柔和阴影（脚和底座的接触阴影来自它）
  const key = new THREE.DirectionalLight(0xfff1e2, 2.1);
  key.position.set(-1.6, 3.2, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.4, bottom: -1.4, near: 0.5, far: 8 });
  scene.add(key, key.target);
  // 补光：右前方，低强度，减轻暗部
  const fill = new THREE.DirectionalLight(0xf3ecff, 0.55); fill.position.set(2.4, 1.2, 2.0); scene.add(fill);
  // 轮廓光：右后上方，冷白，勾出头发和肩膀的边缘
  const rim = new THREE.DirectionalLight(0xdfe9ff, 1.25); rim.position.set(1.8, 2.6, -2.6); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xfffaf3, 0xcbb9a6, 0.35));

  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
  const turntable = new THREE.Group(); scene.add(turntable);
  // 单品没有底座：在脚下放一块只接收阴影的透明地面
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.18 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.visible = product; scene.add(ground);

  let model = null, raf = 0, disposed = false;
  let vel = 0, dragging = false, lastX = 0, lastT = 0, spinAnim = null;

  const render = () => { renderer.render(scene, camera); };
  const loop = () => {
    raf = 0;
    if (disposed) return;
    let more = false;
    if (spinAnim) {
      const p = Math.min(1, (performance.now() - spinAnim.t0) / spinAnim.dur), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      turntable.rotation.y = spinAnim.from + Math.PI * 2 * e;
      if (p >= 1) spinAnim = null; else more = true;
    } else if (!dragging && Math.abs(vel) > 0.0004) {
      turntable.rotation.y += vel; vel *= 0.93; more = true;     // 松手后的惯性
    }
    render();
    if (more) raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

  // 拖动旋转：横向拖动转身，纵向手势留给页面滚动（touch-action: pan-y）
  canvas.addEventListener('pointerdown', e => {
    dragging = true; spinAnim = null; vel = 0; lastX = e.clientX; lastT = performance.now();
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('grabbing');
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX, d = dx * 0.011;
    turntable.rotation.y += d; vel = d / Math.max(1, now - lastT) * 16;
    lastX = e.clientX; lastT = now; kick();
  });
  const up = () => { if (!dragging) return; dragging = false; canvas.classList.remove('grabbing'); if (reduceMotion) vel = 0; kick(); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  // 键盘：聚焦画布后用左右方向键转
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turntable.rotation.y += (e.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 12; kick(); }
  });

  function frame() {
    if (!model) return;
    if (product) {
      // 单品：按包围盒取景（高度约占画面 82%，宽度留出转身时的余量），相机略微俯视
      const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), sph = { center: box.getCenter(new THREE.Vector3()) };
      const r = el.getBoundingClientRect(), aspect = Math.max(.3, r.width / Math.max(1, r.height));
      const vFov = THREE.MathUtils.degToRad(camera.fov), t = Math.tan(vFov / 2);
      const dist = Math.max(size.y / 0.82 / 2 / t, Math.hypot(size.x, size.z) * 1.05 / 2 / t / aspect) + Math.max(size.x, size.z) / 2;
      const el10 = THREE.MathUtils.degToRad(10);
      camera.position.set(0, sph.center.y + Math.sin(el10) * dist, Math.cos(el10) * dist);
      camera.lookAt(0, sph.center.y, 0);
      camera.near = dist / 50; camera.far = dist * 6; camera.updateProjectionMatrix();
      key.target.position.set(0, sph.center.y, 0);
      return;
    }
    // 按包围盒放好相机：人物居中，留出头顶和底座的空间
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const r = el.getBoundingClientRect(), aspect = Math.max(.3, r.width / Math.max(1, r.height));
    // 人物占画面高度约 74%，整体上移，给底部的切换按钮和说明留出位置
    const fitH = size.y / 0.74, fitW = Math.max(size.x, size.z) * 1.3;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const distH = fitH / 2 / Math.tan(vFov / 2), distW = fitW / 2 / Math.tan(vFov / 2) / aspect;
    const dist = Math.max(distH, distW), aimY = center.y - size.y * 0.1;
    camera.position.set(0, aimY + size.y * 0.05, dist);
    camera.lookAt(0, aimY, 0);
    camera.near = dist / 50; camera.far = dist * 6; camera.updateProjectionMatrix();
    key.target.position.set(0, center.y, 0);
  }
  function resize() {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); frame(); render();
  }
  const ro = new ResizeObserver(resize); ro.observe(el);

  function setModel(src) {
    if (model) turntable.remove(model);
    model = src.clone(true);
    // 把模型脚底放到原点、水平居中
    const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -box.min.y, -c.z);
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m && m.isMeshStandardMaterial) {
        // AI 生成的金属度贴图常把布料识别成半金属，压低金属感、保留粗糙度细节，去掉塑料反光
        if (product) {
          // 单品：保留金属件（表链、耳钩、包扣）的金属感，只去掉过亮的塑料反光
          m.roughness = Math.max(m.roughness, 0.35);
          m.envMapIntensity = 0.8;
        } else {
          // 整套模特：皮肤和布料都不是金属，金属度归零，否则会反射环境光把肤色洗白
          m.metalness = 0; m.metalnessMap = null;
          m.roughness = Math.max(m.roughness, 0.6);
          m.envMapIntensity = 0.7;
        }
        if (m.map) { m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
        m.needsUpdate = true;
      }
    });
    if (product) {
      // 统一缩放到约 1 个单位高，阴影相机和地面才合适
      const b2 = new THREE.Box3().setFromObject(model), sz = b2.getSize(new THREE.Vector3());
      const k = 1 / Math.max(sz.x, sz.y, sz.z, 1e-6); model.scale.multiplyScalar(k); model.position.multiplyScalar(k);
      ground.scale.set(4, 4, 1); ground.position.y = 0;
      Object.assign(key.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 }); key.shadow.camera.updateProjectionMatrix();
    } else {
      // 整套穿搭模型：统一缩放到 1.75 个单位高（含底座），每套模特在台上大小一致，阴影相机也对得上
      const b2 = new THREE.Box3().setFromObject(model), sz = b2.getSize(new THREE.Vector3());
      const k = 1.75 / Math.max(sz.y, 1e-6); model.scale.multiplyScalar(k); model.position.multiplyScalar(k);
    }
    turntable.rotation.y = 0; vel = 0; spinAnim = null;
    turntable.add(model); frame(); render();
  }

  return {
    canvas, setModel,
    spin() { if (reduceMotion) return false; spinAnim = { t0: performance.now(), dur: 1500, from: turntable.rotation.y }; kick(); return true; },
    face(deg) { turntable.rotation.y = THREE.MathUtils.degToRad(deg); render(); },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect();
      if (model) turntable.remove(model);
      scene.environment && scene.environment.dispose(); pmrem.dispose(); renderer.dispose(); canvas.remove();
    }
  };
}

/* 对外接口：app.js 只通过 window.Stage3D 调用 */
window.Stage3D = {
  supported: webglSupported(),
  /* 在 el 里展示一套整套穿搭的 3D 模特（models/looks/<id>.glb）；返回 Promise，失败时 reject */
  async showLook(el, id, { label = '', onProgress } = {}) {
    if (!this.supported) throw new Error('webgl_unavailable');
    if (!view || !el.contains(view.canvas)) {
      if (view) view.dispose();
      view = createView(el);
      el.appendChild(view.canvas);
    }
    view.canvas.setAttribute('aria-label', typeof L === 'function' ? L(`可拖动旋转的 3D 模特：${label}。按左右方向键也可以转动。`, `3D model you can drag to turn: ${label}. Left and right arrow keys also turn it.`) : `可拖动旋转的 3D 模特：${label}。按左右方向键也可以转动。`);
    const src = await loadURL(`models/looks/${id}.glb`, onProgress);
    view.setModel(src);
    return id;
  },
  preloadLook(id) { if (this.supported) loadURL(`models/looks/${id}.glb`).catch(() => {}); },
  spin() { return view ? view.spin() : false; },
  face(deg) { view && view.face(deg); },
  hide() { if (view) { view.dispose(); view = null; } },
  /* 单品 3D 看款 */
  hasProduct(id) { return this.supported && PRODUCT_MODELS.has(id); },
  async showProduct(el, id, { onProgress } = {}) {
    if (!this.hasProduct(id)) throw new Error('no_product_model');
    if (!pview || !el.contains(pview.canvas)) {
      if (pview) pview.dispose();
      pview = createView(el, { product: true });
      el.appendChild(pview.canvas);
    }
    const src = await loadURL(`models/products/${id}.glb`, onProgress);
    pview.setModel(src);
    return pview;
  },
  spinProduct() { return pview ? pview.spin() : false; },
  hideProduct() { if (pview) { pview.dispose(); pview = null; } }
};
window.dispatchEvent(new Event('stage3d-ready'));
