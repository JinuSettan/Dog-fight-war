// BMW M3 cockpit overlay for the private Street View driving mode.
// The original GLB is reused; only its interior and transparent window materials render.
// Google Street View imagery remains in Google's own viewer behind this transparent canvas.
import * as THREE from 'three';
import { loadGLTF } from './walker.js';

export class StreetCockpit {
  constructor(root) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'svCockpitCanvas';
    this.canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:62%;z-index:1;pointer-events:none;display:none';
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
    this.enabled = true;
    this.active = false;
    this.raf = 0;
    this.lastRender = 0;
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
            if (/Interior/i.test(name) || name === 'red_Int') {
              material.side = THREE.DoubleSide;
              material.visible = true;
            } else if (/Window/i.test(name) || /glass/i.test(name)) {
              material.side = THREE.DoubleSide;
              material.transparent = true;
              material.opacity = 0.12;
              material.depthWrite = false;
              material.visible = true;
            } else {
              material.visible = false;
            }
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
    const height = Math.max(1, Math.round(this.root.clientHeight * 0.62));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  async open() {
    this.enabled = true;
    await this._load();
    this._resize();
    this.canvas.style.display = 'block';
    this.active = true;
    if (!this.raf) this.raf = requestAnimationFrame(this._tick);
  }

  _tick(now) {
    this.raf = 0;
    if (!this.active || !this.enabled) return;
    if (now - this.lastRender >= 1000 / 30) {
      this.renderer.render(this.scene, this.camera);
      this.lastRender = now;
    }
    this.raf = requestAnimationFrame(this._tick);
  }

  toggle() {
    this.enabled = !this.enabled;
    this.canvas.style.display = this.enabled && this.model ? 'block' : 'none';
    if (this.enabled && this.model) {
      this._resize();
      if (!this.raf) this.raf = requestAnimationFrame(this._tick);
    }
    return this.enabled;
  }

  close() {
    this.active = false;
    this.enabled = false;
    this.canvas.style.display = 'none';
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
