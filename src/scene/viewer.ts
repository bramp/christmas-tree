import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChristmasTree } from './christmasTree.js';

export interface TreeViewerOptions {
  container: HTMLElement;
  tree?: ChristmasTree;
}

export class TreeViewer {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;
  public readonly tree: ChristmasTree;

  private readonly container: HTMLElement;
  private readonly ownsTree: boolean;
  private animationFrameId: number | null = null;
  private startTimeMs = 0;
  private readonly resizeObserver: ResizeObserver;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  public constructor(options: TreeViewerOptions) {
    this.container = options.container;
    this.ownsTree = options.tree === undefined;
    this.tree = options.tree ?? new ChristmasTree();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.FogExp2(0x070b14, 0.08);

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 50);
    this.camera.position.set(0, 1.45, 3.3);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.45;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.15, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 10;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.4;
    this.controls.update();

    this.setupLighting();
    this.setupFloor();
    this.scene.add(this.tree.group);

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0x88a8e8, 0.22);
    this.scene.add(ambient);

    const hemisphere = new THREE.HemisphereLight(0xbcd0f5, 0x101810, 0.28);
    hemisphere.position.set(0, 5, 0);
    this.scene.add(hemisphere);

    const keyLight = new THREE.DirectionalLight(0xffe8c2, 0.95);
    keyLight.position.set(2.4, 5.4, 2.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -3.5;
    keyLight.shadow.camera.right = 3.5;
    keyLight.shadow.camera.top = 3.5;
    keyLight.shadow.camera.bottom = -3.5;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4c7cf0, 0.4);
    rimLight.position.set(-2.5, 2.5, -2.8);
    this.scene.add(rimLight);
  }

  private setupFloor(): void {
    const floorGeometry = new THREE.CircleGeometry(3.2, 64);
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: 0x0d1420,
      roughness: 0.94,
      metalness: 0.05,
      envMapIntensity: 0.25,
    });
    this.disposableGeometries.push(floorGeometry);
    this.disposableMaterials.push(floorMaterial);
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.name = 'Floor';
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const skirtGeometry = new THREE.RingGeometry(0.14, 0.88, 48);
    const skirtMaterial = new THREE.MeshStandardMaterial({
      color: 0x5c161d,
      roughness: 0.88,
      metalness: 0.05,
      envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    this.disposableGeometries.push(skirtGeometry);
    this.disposableMaterials.push(skirtMaterial);
    const skirt = new THREE.Mesh(skirtGeometry, skirtMaterial);
    skirt.name = 'TreeSkirt';
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = 0.003;
    skirt.receiveShadow = true;
    this.scene.add(skirt);
  }

  public handleResize(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public start(): void {
    if (this.animationFrameId !== null) return;
    this.startTimeMs = performance.now();

    const tick = (nowMs: number): void => {
      this.animationFrameId = requestAnimationFrame(tick);
      const elapsedSec = (nowMs - this.startTimeMs) / 1000;
      this.tree.updateDecorativeAnimation(elapsedSec);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };

    this.animationFrameId = requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  public dispose(): void {
    this.stop();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    if (this.ownsTree) {
      this.tree.dispose();
    }
    for (const geo of this.disposableGeometries) geo.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    this.scene.environment = null;
    this.envRenderTarget.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
