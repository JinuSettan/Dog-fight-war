// BMW M3 cockpit overlay for the private Street View driving mode.
// The original GLB is reused; cockpit mode renders interior parts only, with glass hidden for a clear view.
// Google Street View imagery remains in Google's own viewer behind this transparent canvas.
import * as THREE from 'three';
import { loadGLTF } from './walker.js';

export class StreetCockpit {
  constructor(root) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'svCockpitCanvas';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;display:none';
    root.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(76, 1, 0.01, 30);
    // GLB coordinates: +Z is the front of the car; +X is the driver's side.
    this.camera.position.set(0.35, 1.08, -0.12);
    this.camera.lookAt(0.35, 1.06, 4.0);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(-2, 5, 4);
    this.scene.add(key);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, alpha: true, antialias: false,
      powerPreference: 'low-power', premultipliedAlpha: false,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.model = null;
    this.loading = null;
    this.enabled = false;
    this.viewMode = 'exterior';
    this.materialModes = [];
    this.active = false;
    this.raf = 0;
    this.lastRender = 0;
    this.turnAxis = new THREE.Vector3(0, 1, 0);
    this.chaseOffset = new THREE.Vector3();
    this.chaseTarget = new THREE.Vector3();
    this._tick = this._tick.bind(this);
    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize);
  }

  async _load() {
    if (this.model) return;
    if (!this.loading) {
      this.loading = loadGLTF('models/props/car_m3.glb').then((gltf) => {
        const model = gltf.scene.clone(true);
        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.frustumCulled = false;
          const source = Array.isArray(obj.material) ? obj.material : [obj.material];
          const materials = source.map((original) => {
            const material = original.clone();
            const name = material.name || '';
            const type = (/Interior/i.test(name) || name === 'red_Int') ? 'interior' : (/Window/i.test(name) || /glass/i.test(name)) ? 'window' : 'body';
            material.side = THREE.DoubleSide;
            if (type === 'window') { material.transparent = true; material.opacity = 0.18; material.depthWrite = false; }
            this.materialModes.push({ material, type });
            material.visible = type === 'interior';
            return material;
          });
          obj.material = Array.isArray(obj.material) ? materials : materials[0];
        });
        this.model = model;
        this.scene.add(model);
      }).catch((error) => {
        this.loading = null;
        throw error;
      });
    }
    await this.loading;
  }

  _resize() {
    const width = Math.max(1, this.root.clientWidth);
    const height = Math.max(1, this.root.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
  }

  async open() {
    this.enabled = true;
    await this._load();
    this._resize();
    this.setViewMode('exterior');
    this.canvas.style.display = 'block';
    this.active = true;
    if (!this.raf) this.raf = requestAnimationFrame(this._tick);
  }

  _tick(now) {
    this.raf = 0;
    if (!this.active || !this.enabled) return;
    if (this.model && this.viewMode === 'exterior') {
      // Gentle repeating left-right steering sweep for the exterior showcase view.
      const yaw = Math.sin(now * 0.00135) * 0.18;
      this.model.rotation.y = yaw;
      this.model.rotation.z = Math.sin(now * 0.00135) * 0.018;
      this.chaseOffset.set(0, 2.35, -6.8).applyAxisAngle(this.turnAxis, yaw);
      this.chaseTarget.set(0, 0.78, 0.4).applyAxisAngle(this.turnAxis, yaw);
      this.camera.position.copy(this.chaseOffset);
      this.camera.lookAt(this.chaseTarget);
    } else if (this.model) {
      this.model.rotation.y = 0;
      this.model.rotation.z = 0;
    }
    if (now - this.lastRender >= 1000 / 30) {
      this.renderer.render(this.scene, this.camera);
      this.lastRender = now;
    }
    this.raf = requestAnimationFrame(this._tick);
  }

  setViewMode(mode) {
    if (mode !== 'cockpit' && mode !== 'exterior') return this.viewMode;
    this.viewMode = mode;
    if (mode === 'cockpit') {
      this.camera.position.set(0.35, 1.08, -0.12);
      this.camera.lookAt(0.35, 1.06, 4.0);
    } else {
      // Rear chase-style view of the complete BMW model over the Street View scene.
      this.camera.position.set(0, 2.35, -6.8);
      this.camera.lookAt(0, 0.78, 0.4);
    }
    for (const item of this.materialModes) {
      item.material.visible = mode === 'exterior' || item.type === 'interior';
      if (item.type === 'window') item.material.opacity = 0.32;
    }
    return this.viewMode;
  }

  toggleView() {
    return this.setViewMode(this.viewMode === 'cockpit' ? 'exterior' : 'cockpit');
  }

  close() {
    this.active = false;
    this.enabled = false;
    this.canvas.style.display = 'none';
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
