import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  createBrushedMetalMaps,
  createContactShadowTexture,
  createKnurlBumpMap,
  createStoneBumpMap,
  paintRingGlyphCanvas,
  RING_SLOTS,
} from './textures';

export interface CryptexCallbacks {
  onRingClick?: (index: number) => void;
  onCrankClick?: () => void;
  onRingLock?: (index: number, total: number) => void;
  onContextLost?: () => void;
}

interface RingEntry {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  leftCollar: THREE.Mesh;
  rightCollar: THREE.Mesh;
  glyphCanvas: HTMLCanvasElement;
  glyphTexture: THREE.CanvasTexture;
  glyphMaterial: THREE.MeshStandardMaterial;
  glyphs: string[];
  targetSlot: number;
  currentAngle: number;
  velocity: number;
  targetAngle: number;
  startDelay: number;
  settled: boolean;
  wasSpinning: boolean;
  hoverAmount: number;
  copyPulse: number;
  isAlt: boolean;
  char: string;
}

interface ThemePalette {
  bg: THREE.Color;
  fog: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  keyColor: THREE.Color;
  rimColor: THREE.Color;
  plinthColor: THREE.Color;
  stanchionColor: THREE.Color;
  brassColor: THREE.Color;
  steelColor: THREE.Color;
  accentColor: THREE.Color;
  floorColor: THREE.Color;
  keyIntensity: number;
  hemiIntensity: number;
  rimIntensity: number;
}

const LIGHT_PALETTE: ThemePalette = {
  bg: new THREE.Color('#e8ecf1'),
  fog: new THREE.Color('#e8ecf1'),
  hemiSky: new THREE.Color('#f7f9fc'),
  hemiGround: new THREE.Color('#bcc4cf'),
  keyColor: new THREE.Color('#fff4e2'),
  rimColor: new THREE.Color('#cfe0f5'),
  plinthColor: new THREE.Color('#d2d7de'),
  stanchionColor: new THREE.Color('#2c3440'),
  brassColor: new THREE.Color('#c79a4b'),
  steelColor: new THREE.Color('#adb6c2'),
  accentColor: new THREE.Color('#b47824'),
  floorColor: new THREE.Color('#dfe4eb'),
  keyIntensity: 2.35,
  hemiIntensity: 1.15,
  rimIntensity: 0.95,
};

const DARK_PALETTE: ThemePalette = {
  bg: new THREE.Color('#0c0f15'),
  fog: new THREE.Color('#0c0f15'),
  hemiSky: new THREE.Color('#3b485c'),
  hemiGround: new THREE.Color('#131720'),
  keyColor: new THREE.Color('#ffe8c8'),
  rimColor: new THREE.Color('#8cb5e8'),
  plinthColor: new THREE.Color('#191f29'),
  stanchionColor: new THREE.Color('#222936'),
  brassColor: new THREE.Color('#d4a652'),
  steelColor: new THREE.Color('#768294'),
  accentColor: new THREE.Color('#e0ae58'),
  floorColor: new THREE.Color('#0e1219'),
  keyIntensity: 2.45,
  hemiIntensity: 0.92,
  rimIntensity: 1.35,
};

// Pre-allocated math helpers (zero GC inside animation loop)
const FLOOR_RING_LIGHT = new THREE.Color('#c5cdd8');
const FLOOR_RING_DARK = new THREE.Color('#263142');
const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _color = new THREE.Color();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CryptexSceneController {
  private container: HTMLElement;
  private callbacks: CryptexCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private maxAnisotropy: number;

  // Lights
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private rectLights: THREE.RectAreaLight[] = [];

  // Shared PBR resources
  private metalBump: THREE.CanvasTexture;
  private metalRough: THREE.CanvasTexture;
  private stoneBump: THREE.CanvasTexture;
  private knurlBump: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private envRT: THREE.WebGLRenderTarget;

  private plinthMat: THREE.MeshStandardMaterial;
  private stanchionMat: THREE.MeshStandardMaterial;
  private brassMat: THREE.MeshPhysicalMaterial;
  private steelMat: THREE.MeshPhysicalMaterial;
  private collarAltMat: THREE.MeshPhysicalMaterial;
  private prismMat: THREE.MeshPhysicalMaterial;
  private accentBarMat: THREE.MeshStandardMaterial;
  private scanBeamMat: THREE.MeshBasicMaterial;
  private floorMat: THREE.MeshStandardMaterial;
  private floorRingMat: THREE.MeshBasicMaterial;

  // Structural assemblies
  private rootGroup: THREE.Group;
  private ringsGroup: THREE.Group;
  private leftStanchion: THREE.Group;
  private rightStanchion: THREE.Group;
  private axleMesh: THREE.Mesh;
  private readerBridge: THREE.Group;
  private topRailMesh: THREE.Mesh;
  private botRailMesh: THREE.Mesh;
  private scanBeamMesh: THREE.Mesh;
  private plinthMesh: THREE.Mesh;
  private feetInstanced: THREE.InstancedMesh;
  private inlayStrip: THREE.Mesh;
  private contactShadow: THREE.Mesh;
  private crankGroup: THREE.Group;
  private crankHitMesh: THREE.Mesh;
  private sparksInstanced: THREE.InstancedMesh;

  // Dynamic ring state
  private rings: RingEntry[] = [];
  private sharedRingGeo: THREE.CylinderGeometry;
  private sharedCollarGeo: THREE.TorusGeometry;
  private currentSpan = 7.4;
  private targetSpan = 7.4;
  private isDark = true;
  private themeMix = 1; // 0 = light, 1 = dark
  private targetThemeMix = 1;

  // Animation states
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTime = 0;
  private elapsedTime = 0;
  private crankPull = 0;
  private crankAngle = 0;
  private crankVelocity = 0;
  private copyWaveTime = -1;
  private copyFlash = 0;
  private camPresetActive = false;
  private sparkState: { active: boolean; pos: THREE.Vector3; vel: THREE.Vector3; life: number }[] = [];

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hoveredRingIndex = -1;
  private hoveredCrank = false;
  private pointerDownPos = new THREE.Vector2();
  private lastHoverRaycast = 0;

  // Bound listeners
  private resizeObserver: ResizeObserver;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onContextLostBound: (e: Event) => void;

  private disposed = false;
  private activePool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';

  constructor(
    container: HTMLElement,
    initialDark: boolean,
    initialPassword: string,
    pool: string,
    callbacks: CryptexCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isDark = initialDark;
    this.themeMix = initialDark ? 1 : 0;
    this.targetThemeMix = this.themeMix;
    this.activePool = pool || this.activePool;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    // Scene & Fog
    const palette = initialDark ? DARK_PALETTE : LIGHT_PALETTE;
    this.scene = new THREE.Scene();
    this.scene.background = palette.bg.clone();
    this.scene.fog = new THREE.FogExp2(palette.fog.getHex(), 0.036);

    // Procedural Studio Environment Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // Camera framed comfortably above the bottom dock
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    this.camera.position.set(0.3, 2.35, 11.4);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 0.35, 0);
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.enablePan = false;
    this.controls.addEventListener('change', () => this.requestRender());
    this.controls.addEventListener('start', () => {
      this.camPresetActive = false;
    });

    // Studio Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(
      palette.hemiSky.getHex(),
      palette.hemiGround.getHex(),
      palette.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      palette.keyColor.getHex(),
      palette.keyIntensity,
    );
    this.keyLight.position.set(6.5, 9.5, 7.5);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 28;
      this.keyLight.shadow.camera.left = -9;
      this.keyLight.shadow.camera.right = 9;
      this.keyLight.shadow.camera.top = 7;
      this.keyLight.shadow.camera.bottom = -5;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.025;
      this.keyLight.shadow.radius = 3;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      palette.rimColor.getHex(),
      palette.rimIntensity,
    );
    this.rimLight.position.set(-7.5, 4.5, -6.5);
    this.scene.add(this.rimLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topSoftbox = new THREE.RectAreaLight(0xffffff, 2.2, 11, 2.6);
      topSoftbox.position.set(0, 6.2, 3.2);
      topSoftbox.lookAt(0, 1.3, 0);
      this.scene.add(topSoftbox);
      this.rectLights.push(topSoftbox);

      const frontStrip = new THREE.RectAreaLight(0xfff4df, 1.1, 9.5, 0.7);
      frontStrip.position.set(0, 1.6, 5.2);
      frontStrip.lookAt(0, 1.3, 0);
      this.scene.add(frontStrip);
      this.rectLights.push(frontStrip);
    }

    // Shared procedural maps
    const metalMaps = createBrushedMetalMaps(this.maxAnisotropy);
    this.metalBump = metalMaps.bumpMap;
    this.metalRough = metalMaps.roughnessMap;
    this.stoneBump = createStoneBumpMap(this.maxAnisotropy);
    this.knurlBump = createKnurlBumpMap(this.maxAnisotropy);
    this.shadowTex = createContactShadowTexture();

    // Shared Materials (varied roughness >= 0.25 across adjacent parts)
    this.floorMat = new THREE.MeshStandardMaterial({
      color: palette.floorColor.clone(),
      roughness: 0.92,
      metalness: 0.04,
    });

    this.plinthMat = new THREE.MeshStandardMaterial({
      color: palette.plinthColor.clone(),
      roughness: 0.86,
      metalness: 0.06,
      bumpMap: this.stoneBump,
      bumpScale: 0.014,
    });

    this.stanchionMat = new THREE.MeshPhysicalMaterial({
      color: palette.stanchionColor.clone(),
      roughness: 0.44,
      metalness: 0.72,
      bumpMap: this.metalBump,
      bumpScale: 0.008,
      clearcoat: 0.15,
      clearcoatRoughness: 0.5,
    });

    this.brassMat = new THREE.MeshPhysicalMaterial({
      color: palette.brassColor.clone(),
      roughness: 0.24,
      metalness: 0.94,
      roughnessMap: this.metalRough,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
    });

    this.steelMat = new THREE.MeshPhysicalMaterial({
      color: palette.steelColor.clone(),
      roughness: 0.22,
      metalness: 0.96,
      bumpMap: this.knurlBump,
      bumpScale: 0.016,
    });

    this.collarAltMat = new THREE.MeshPhysicalMaterial({
      color: palette.steelColor.clone(),
      roughness: 0.28,
      metalness: 0.92,
      bumpMap: this.metalBump,
      bumpScale: 0.005,
    });

    this.prismMat = new THREE.MeshPhysicalMaterial({
      color: initialDark ? 0xdde9f8 : 0xf4f8fc,
      metalness: 0.0,
      roughness: 0.06,
      transmission: this.isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.2 : 0.92,
      ior: 1.54,
      thickness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
    });

    this.accentBarMat = new THREE.MeshStandardMaterial({
      color: palette.accentColor.clone(),
      roughness: 0.3,
      metalness: 0.85,
      emissive: palette.accentColor.clone(),
      emissiveIntensity: 0.22,
    });

    this.scanBeamMat = new THREE.MeshBasicMaterial({
      color: 0xe6b963,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Studio floor plane
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(36, 64),
      this.floorMat,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle concentric floor engraving ring for gallery grounding
    const floorRingGeo = new THREE.RingGeometry(4.6, 4.64, 96);
    this.floorRingMat = new THREE.MeshBasicMaterial({
      color: initialDark ? 0x263142 : 0xc5cdd8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const floorRing = new THREE.Mesh(floorRingGeo, this.floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.015;
    this.scene.add(floorRing);

    // Root hero assembly
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // Contact shadow plane directly underneath plinth
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 4.4),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        opacity: initialDark ? 0.65 : 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.02;
    this.rootGroup.add(this.contactShadow);

    // 1. Sculpted beveled plinth
    this.plinthMesh = this.buildPlinth();
    this.rootGroup.add(this.plinthMesh);

    // Hairline brass inlay trim recessed on top of plinth
    this.inlayStrip = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 0.02, 1.56),
      this.brassMat,
    );
    this.inlayStrip.position.set(0, 0.365, 0);
    this.rootGroup.add(this.inlayStrip);

    // 4 rubberized feet (InstancedMesh)
    const footGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.08, 20);
    const footMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.94,
      metalness: 0.05,
    });
    this.feetInstanced = new THREE.InstancedMesh(footGeo, footMat, 4);
    this.feetInstanced.castShadow = !this.isSoftwareGl;
    this.rootGroup.add(this.feetInstanced);

    // 2. Twin architectural stanchions
    this.leftStanchion = this.buildStanchion(true);
    this.rightStanchion = this.buildStanchion(false);
    this.rootGroup.add(this.leftStanchion, this.rightStanchion);

    // 3. Central stepped steel spindle (LatheGeometry)
    const axleProfile = [
      new THREE.Vector2(0.01, -0.5),
      new THREE.Vector2(0.28, -0.5),
      new THREE.Vector2(0.32, -0.45),
      new THREE.Vector2(0.32, 0.45),
      new THREE.Vector2(0.28, 0.5),
      new THREE.Vector2(0.01, 0.5),
    ];
    const axleGeo = new THREE.LatheGeometry(axleProfile, 32);
    axleGeo.rotateZ(Math.PI / 2);
    this.axleMesh = new THREE.Mesh(axleGeo, this.steelMat);
    this.axleMesh.position.y = 1.56;
    this.axleMesh.castShadow = !this.isSoftwareGl;
    this.rootGroup.add(this.axleMesh);

    // 4. Shared geometries for dynamic tumbler rings
    this.sharedRingGeo = new THREE.CylinderGeometry(0.76, 0.76, 1.0, 48, 1, true);
    this.sharedRingGeo.rotateZ(-Math.PI / 2);
    this.sharedCollarGeo = new THREE.TorusGeometry(0.765, 0.036, 12, 48);
    this.sharedCollarGeo.rotateY(Math.PI / 2);

    this.ringsGroup = new THREE.Group();
    this.ringsGroup.position.y = 1.56;
    this.rootGroup.add(this.ringsGroup);

    // 5. Front optical reader bridge framing the active generated password row
    this.readerBridge = new THREE.Group();
    this.readerBridge.position.set(0, 1.56, 0.85);
    this.rootGroup.add(this.readerBridge);

    this.topRailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.038, 0.065),
      this.brassMat,
    );
    this.topRailMesh.position.set(0, 0.23, 0);
    this.readerBridge.add(this.topRailMesh);

    this.botRailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.038, 0.065),
      this.brassMat,
    );
    this.botRailMesh.position.set(0, -0.23, 0);
    this.readerBridge.add(this.botRailMesh);

    // Thin translucent optical lens pane spanning the active password row
    const lensMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.42, 0.025),
      this.prismMat,
    );
    lensMesh.name = 'opticalLens';
    lensMesh.renderOrder = 3;
    this.readerBridge.add(lensMesh);

    // Subtle emissive edge accents flanking the reading window
    const accentTop = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.014, 0.018),
      this.accentBarMat,
    );
    accentTop.name = 'accentTop';
    accentTop.position.set(0, 0.205, 0.036);
    this.readerBridge.add(accentTop);

    const accentBot = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.014, 0.018),
      this.accentBarMat,
    );
    accentBot.name = 'accentBot';
    accentBot.position.set(0, -0.205, 0.036);
    this.readerBridge.add(accentBot);

    // Scanning beam for copy confirmation animation
    this.scanBeamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, 1.55),
      this.scanBeamMat,
    );
    this.scanBeamMesh.position.set(-4, 1.56, 0.91);
    this.scanBeamMesh.renderOrder = 4;
    this.rootGroup.add(this.scanBeamMesh);

    // 6. Articulated side crank / generate lever on right stanchion
    const crankBuilt = this.buildCrank();
    this.crankGroup = crankBuilt.group;
    this.crankHitMesh = crankBuilt.hitMesh;
    this.rootGroup.add(this.crankGroup);

    // 7. Subtle spark particles for copy burst animation (InstancedMesh)
    const sparkCount = 28;
    const sparkGeo = new THREE.OctahedronGeometry(0.035, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xe6b963,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparksInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparksInstanced.frustumCulled = false;
    for (let i = 0; i < sparkCount; i++) {
      this.sparkState.push({
        active: false,
        pos: new THREE.Vector3(0, -20, 0),
        vel: new THREE.Vector3(),
        life: 0,
      });
      _mat4.makeScale(0, 0, 0);
      this.sparksInstanced.setMatrixAt(i, _mat4);
    }
    this.sparksInstanced.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(this.sparksInstanced);

    // Build initial rings
    this.syncPassword(initialPassword, this.activePool, false);
    this.updateAssemblySpan(this.targetSpan);
    this.currentSpan = this.targetSpan;

    // Pre-warm shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    canvas.addEventListener('pointerup', this.onPointerUpBound);
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTime = performance.now();
    this.requestRender();
  }

  private buildPlinth(): THREE.Mesh {
    const shape = new THREE.Shape();
    const w = 4.6;
    const d = 1.05;
    const r = 0.24;
    shape.moveTo(-w + r, -d);
    shape.lineTo(w - r, -d);
    shape.quadraticCurveTo(w, -d, w, -d + r);
    shape.lineTo(w, d - r);
    shape.quadraticCurveTo(w, d, w - r, d);
    shape.lineTo(-w + r, d);
    shape.quadraticCurveTo(-w, d, -w, d - r);
    shape.lineTo(-w, -d + r);
    shape.quadraticCurveTo(-w, -d, -w + r, -d);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    // Shift so base sits at y = 0.065 (on top of feet)
    geo.translate(0, 0.08, 0);

    const mesh = new THREE.Mesh(geo, this.plinthMat);
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildStanchion(isLeft: boolean): THREE.Group {
    const group = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-0.78, 0.34);
    shape.lineTo(0.78, 0.34);
    shape.lineTo(0.62, 0.72);
    shape.lineTo(0.46, 1.56);
    shape.absarc(0, 1.56, 0.46, 0, Math.PI, false);
    shape.lineTo(-0.62, 0.72);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.028,
      bevelSegments: 3,
    });
    geo.center();
    geo.rotateY(Math.PI / 2);
    // Bottom of extruded shape is at y = 0.34
    const bb = new THREE.Box3().setFromBufferAttribute(
      geo.attributes.position as THREE.BufferAttribute,
    );
    geo.translate(0, 0.34 - bb.min.y, 0);

    const body = new THREE.Mesh(geo, this.stanchionMat);
    body.castShadow = !this.isSoftwareGl;
    body.receiveShadow = true;
    group.add(body);

    // Brass circular bearing housing around axle
    const bearing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.49, 0.31, 36),
      this.brassMat,
    );
    bearing.rotation.z = Math.PI / 2;
    bearing.position.set(0, 1.56, 0);
    bearing.castShadow = !this.isSoftwareGl;
    group.add(bearing);

    // Inner recessed steel race
    const race = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.35, 32),
      this.collarAltMat,
    );
    race.rotation.z = Math.PI / 2;
    race.position.set(0, 1.56, 0);
    group.add(race);

    // Front brass bracket lug supporting the reader bridge
    const lug = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.56, 0.48),
      this.stanchionMat,
    );
    lug.position.set(isLeft ? 0.04 : -0.04, 1.56, 0.65);
    lug.castShadow = !this.isSoftwareGl;
    group.add(lug);

    const lugCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.12, 16),
      this.brassMat,
    );
    lugCap.rotation.x = Math.PI / 2;
    lugCap.position.set(isLeft ? 0.04 : -0.04, 1.79, 0.87);
    group.add(lugCap);

    const lugCapBot = lugCap.clone();
    lugCapBot.position.y = 1.33;
    group.add(lugCapBot);

    // Decorative machined hex bolts via InstancedMesh (4 bolts around bearing)
    const boltGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.05, 6);
    boltGeo.rotateZ(Math.PI / 2);
    const bolts = new THREE.InstancedMesh(boltGeo, this.brassMat, 4);
    const sideX = isLeft ? -0.165 : 0.165;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      _vec3.set(sideX, 1.56 + Math.sin(a) * 0.41, Math.cos(a) * 0.41);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      bolts.setMatrixAt(i, _mat4);
    }
    bolts.instanceMatrix.needsUpdate = true;
    group.add(bolts);

    return group;
  }

  private buildCrank(): { group: THREE.Group; hitMesh: THREE.Mesh } {
    const group = new THREE.Group();
    group.position.set(4.1, 1.56, 0);

    // Crank hub
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.22, 24),
      this.brassMat,
    );
    hub.rotation.z = Math.PI / 2;
    hub.castShadow = !this.isSoftwareGl;
    group.add(hub);

    // Crank arm
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.92, 0.18),
      this.stanchionMat,
    );
    arm.position.set(0.1, 0.42, 0);
    arm.castShadow = !this.isSoftwareGl;
    group.add(arm);

    // Lathe-turned ergonomic handle knob
    const handleProfile = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.08, 0),
      new THREE.Vector2(0.09, 0.08),
      new THREE.Vector2(0.145, 0.24),
      new THREE.Vector2(0.16, 0.42),
      new THREE.Vector2(0.12, 0.56),
      new THREE.Vector2(0.04, 0.62),
      new THREE.Vector2(0.01, 0.62),
    ];
    const handleGeo = new THREE.LatheGeometry(handleProfile, 24);
    handleGeo.rotateZ(-Math.PI / 2);
    const handle = new THREE.Mesh(handleGeo, this.brassMat);
    handle.position.set(0.14, 0.84, 0);
    handle.castShadow = !this.isSoftwareGl;
    group.add(handle);

    // Simplified proxy mesh for effortless raycasting
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.4, 0.7),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.set(0.35, 0.45, 0);
    hitMesh.userData.isCrank = true;
    group.add(hitMesh);

    return { group, hitMesh };
  }

  private createRingEntry(index: number, char: string, isAlt: boolean): RingEntry {
    const group = new THREE.Group();

    const glyphCanvas = document.createElement('canvas');
    glyphCanvas.width = 1024;
    glyphCanvas.height = 128;

    const glyphTexture = new THREE.CanvasTexture(glyphCanvas);
    glyphTexture.colorSpace = THREE.SRGBColorSpace;
    glyphTexture.anisotropy = this.maxAnisotropy;
    glyphTexture.wrapS = THREE.RepeatWrapping;

    const glyphMaterial = new THREE.MeshStandardMaterial({
      map: glyphTexture,
      roughness: 0.42,
      metalness: 0.32,
      bumpMap: this.metalBump,
      bumpScale: 0.004,
      emissive: new THREE.Color(0xd4a24c),
      emissiveIntensity: 0,
    });

    const bodyMesh = new THREE.Mesh(this.sharedRingGeo, glyphMaterial);
    bodyMesh.castShadow = !this.isSoftwareGl;
    bodyMesh.receiveShadow = true;
    bodyMesh.userData.ringIndex = index;
    group.add(bodyMesh);

    // Inner dark cap core so gaps never appear hollow
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 1.02, 24),
      this.stanchionMat,
    );
    core.rotation.z = Math.PI / 2;
    group.add(core);

    const collarMat = isAlt ? this.brassMat : this.collarAltMat;
    const leftCollar = new THREE.Mesh(this.sharedCollarGeo, collarMat);
    leftCollar.position.x = -0.47;
    leftCollar.castShadow = !this.isSoftwareGl;
    group.add(leftCollar);

    const rightCollar = new THREE.Mesh(this.sharedCollarGeo, collarMat);
    rightCollar.position.x = 0.47;
    rightCollar.castShadow = !this.isSoftwareGl;
    group.add(rightCollar);

    const entry: RingEntry = {
      group,
      bodyMesh,
      leftCollar,
      rightCollar,
      glyphCanvas,
      glyphTexture,
      glyphMaterial,
      glyphs: [],
      targetSlot: 0,
      currentAngle: 0,
      velocity: 0,
      targetAngle: 0,
      startDelay: 0,
      settled: true,
      wasSpinning: false,
      hoverAmount: 0,
      copyPulse: 0,
      isAlt,
      char,
    };

    this.assignRingChar(entry, char, false);
    this.ringsGroup.add(group);
    return entry;
  }

  private disposeRingEntry(entry: RingEntry): void {
    this.ringsGroup.remove(entry.group);
    entry.glyphTexture.dispose();
    entry.glyphMaterial.dispose();
    // Dispose per-ring inner core geometry/material safely
    entry.group.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        if (
          child.geometry !== this.sharedRingGeo &&
          child.geometry !== this.sharedCollarGeo
        ) {
          child.geometry.dispose();
        }
      }
    });
  }

  private assignRingChar(entry: RingEntry, ch: string, spin: boolean, delay = 0): void {
    entry.char = ch;
    const targetSlot = Math.floor(Math.random() * RING_SLOTS);
    const glyphs: string[] = [];
    const pool = this.activePool.length > 0 ? this.activePool : 'abcdef0123456789';

    for (let i = 0; i < RING_SLOTS; i++) {
      if (i === targetSlot) {
        glyphs.push(ch);
      } else {
        glyphs.push(pool[Math.floor(Math.random() * pool.length)]);
      }
    }

    entry.glyphs = glyphs;
    entry.targetSlot = targetSlot;
    paintRingGlyphCanvas(entry.glyphCanvas, glyphs, targetSlot, this.isDark, entry.isAlt);
    entry.glyphTexture.needsUpdate = true;

    const u = (targetSlot + 0.5) / RING_SLOTS;
    const baseTarget = -u * Math.PI * 2;

    if (spin) {
      // Spin forward 2–4 full turns for tactile mechanical cascade
      const turns = 2 + Math.floor(Math.random() * 2);
      const currentTurns = Math.round(entry.currentAngle / (Math.PI * 2));
      entry.targetAngle = baseTarget + (currentTurns - turns) * Math.PI * 2;
      entry.startDelay = delay;
      entry.settled = false;
      entry.wasSpinning = false;
    } else {
      entry.currentAngle = baseTarget;
      entry.targetAngle = baseTarget;
      entry.velocity = 0;
      entry.startDelay = 0;
      entry.settled = true;
      entry.group.rotation.x = baseTarget;
    }
  }

  private updateAssemblySpan(span: number): void {
    const halfSpan = span * 0.5;
    const stanchionOffset = halfSpan + 0.28;
    this.leftStanchion.position.x = -stanchionOffset;
    this.rightStanchion.position.x = stanchionOffset;

    this.axleMesh.scale.x = span + 1.05;
    this.crankGroup.position.x = stanchionOffset + 0.34 + this.crankPull * 0.2;

    // Scale plinth width smoothly to cradle stanchions
    const plinthScaleX = Math.max(0.68, (span + 2.35) / 9.2);
    this.plinthMesh.scale.x = plinthScaleX;
    this.inlayStrip.scale.x = Math.max(0.68, (span + 1.55) / 8.2);
    this.contactShadow.scale.x = Math.max(0.75, (span + 4.0) / 11.5);

    // Reposition rubberized feet under scaled plinth corners
    const fx = 4.05 * plinthScaleX;
    const fz = 0.72;
    const corners: [number, number][] = [
      [-fx, -fz],
      [fx, -fz],
      [-fx, fz],
      [fx, fz],
    ];
    for (let i = 0; i < 4; i++) {
      _vec3.set(corners[i][0], 0.04, corners[i][1]);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      this.feetInstanced.setMatrixAt(i, _mat4);
    }
    this.feetInstanced.instanceMatrix.needsUpdate = true;

    // Scale front optical reader bridge
    const bridgeW = span + 0.44;
    this.topRailMesh.scale.x = bridgeW;
    this.botRailMesh.scale.x = bridgeW;
    this.readerBridge.children.forEach((child) => {
      if (
        child.name === 'opticalLens' ||
        child.name === 'accentTop' ||
        child.name === 'accentBot'
      ) {
        child.scale.x = bridgeW - 0.14;
      }
    });
  }

  private layoutRings(count: number): { span: number; ringWidth: number; gap: number } {
    // Keep ring width super crisp & readable for lengths 4–32
    const idealRingWidth =
      count <= 8 ? 0.62 : count <= 14 ? 0.49 : count <= 20 ? 0.39 : count <= 26 ? 0.32 : 0.275;
    const gap = count <= 16 ? 0.042 : 0.028;
    const span = count * idealRingWidth + (count - 1) * gap;
    return { span, ringWidth: idealRingWidth, gap };
  }

  public syncPassword(password: string, pool: string, animateSpin: boolean): void {
    this.activePool = pool || this.activePool;
    const chars = password.split('');
    const count = chars.length;
    const { span, ringWidth, gap } = this.layoutRings(count);
    this.targetSpan = span;

    // Resize ring pool smoothly
    while (this.rings.length > count) {
      const removed = this.rings.pop()!;
      this.disposeRingEntry(removed);
    }
    while (this.rings.length < count) {
      const idx = this.rings.length;
      this.rings.push(this.createRingEntry(idx, chars[idx], idx % 2 === 1));
    }

    const startX = -span * 0.5 + ringWidth * 0.5;
    for (let i = 0; i < count; i++) {
      const entry = this.rings[i];
      entry.bodyMesh.userData.ringIndex = i;
      entry.group.position.x = startX + i * (ringWidth + gap);
      entry.group.scale.set(ringWidth, 1, 1);

      const delay = animateSpin ? i * 0.032 : 0;
      this.assignRingChar(entry, chars[i], animateSpin, delay);
    }

    if (animateSpin) {
      this.crankVelocity += 11.5;
      this.crankPull = 1;
    }

    this.requestRender();
  }

  public updateSingleChar(index: number, newChar: string, pool: string): void {
    this.activePool = pool || this.activePool;
    const entry = this.rings[index];
    if (!entry) return;
    this.assignRingChar(entry, newChar, true, 0);
    this.requestRender();
  }

  public triggerCopyAnimation(): void {
    this.copyWaveTime = 0;
    this.copyFlash = 1;

    // Spawn delicate luminous burst particles from the reader bridge
    const count = this.sparkState.length;
    for (let i = 0; i < count; i++) {
      const s = this.sparkState[i];
      const t = i / (count - 1) - 0.5;
      s.active = true;
      s.life = 1;
      s.pos.set(t * this.currentSpan * 0.9, 1.56 + (Math.random() - 0.5) * 0.35, 0.98);
      s.vel.set(
        (Math.random() - 0.5) * 0.8,
        0.9 + Math.random() * 1.4,
        0.8 + Math.random() * 1.1,
      );
    }
    this.requestRender();
  }

  public setDarkMode(isDark: boolean): void {
    if (this.isDark === isDark) return;
    this.isDark = isDark;
    this.targetThemeMix = isDark ? 1 : 0;

    // Repaint glyph bands for optimal theme contrast
    for (const entry of this.rings) {
      paintRingGlyphCanvas(
        entry.glyphCanvas,
        entry.glyphs,
        entry.targetSlot,
        this.isDark,
        entry.isAlt,
      );
      entry.glyphTexture.needsUpdate = true;
    }

    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = isDark ? 0.65 : 0.42;
    this.requestRender();
  }

  public resetCamera(): void {
    this.camPresetActive = true;
    this.requestRender();
  }

  private updateTheme(dt: number): boolean {
    const diff = Math.abs(this.targetThemeMix - this.themeMix);
    if (diff < 0.002) {
      this.themeMix = this.targetThemeMix;
    } else {
      this.themeMix = THREE.MathUtils.damp(this.themeMix, this.targetThemeMix, 7, dt);
    }

    const t = this.themeMix;
    const bg = this.scene.background as THREE.Color;
    bg.lerpColors(LIGHT_PALETTE.bg, DARK_PALETTE.bg, t);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bg);
    }

    this.hemiLight.color.lerpColors(LIGHT_PALETTE.hemiSky, DARK_PALETTE.hemiSky, t);
    this.hemiLight.groundColor.lerpColors(LIGHT_PALETTE.hemiGround, DARK_PALETTE.hemiGround, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      LIGHT_PALETTE.hemiIntensity,
      DARK_PALETTE.hemiIntensity,
      t,
    );

    this.keyLight.color.lerpColors(LIGHT_PALETTE.keyColor, DARK_PALETTE.keyColor, t);
    this.keyLight.intensity = THREE.MathUtils.lerp(
      LIGHT_PALETTE.keyIntensity,
      DARK_PALETTE.keyIntensity,
      t,
    );

    this.rimLight.color.lerpColors(LIGHT_PALETTE.rimColor, DARK_PALETTE.rimColor, t);
    this.rimLight.intensity = THREE.MathUtils.lerp(
      LIGHT_PALETTE.rimIntensity,
      DARK_PALETTE.rimIntensity,
      t,
    );

    this.floorMat.color.lerpColors(LIGHT_PALETTE.floorColor, DARK_PALETTE.floorColor, t);
    this.floorRingMat.color.lerpColors(FLOOR_RING_LIGHT, FLOOR_RING_DARK, t);
    this.plinthMat.color.lerpColors(LIGHT_PALETTE.plinthColor, DARK_PALETTE.plinthColor, t);
    this.stanchionMat.color.lerpColors(LIGHT_PALETTE.stanchionColor, DARK_PALETTE.stanchionColor, t);
    this.brassMat.color.lerpColors(LIGHT_PALETTE.brassColor, DARK_PALETTE.brassColor, t);
    this.steelMat.color.lerpColors(LIGHT_PALETTE.steelColor, DARK_PALETTE.steelColor, t);
    this.collarAltMat.color.lerpColors(LIGHT_PALETTE.steelColor, DARK_PALETTE.steelColor, t);

    _color.lerpColors(LIGHT_PALETTE.accentColor, DARK_PALETTE.accentColor, t);
    this.accentBarMat.color.copy(_color);
    this.accentBarMat.emissive.copy(_color);

    return diff >= 0.002;
  }

  private stepSimulation(dt: number): boolean {
    let keepAnimating = false;
    this.elapsedTime += dt;

    // 1. Theme transition
    if (this.updateTheme(dt)) keepAnimating = true;

    // 2. Smooth stanchion span resizing
    if (Math.abs(this.targetSpan - this.currentSpan) > 0.005) {
      this.currentSpan = THREE.MathUtils.damp(this.currentSpan, this.targetSpan, 9, dt);
      keepAnimating = true;
    } else {
      this.currentSpan = this.targetSpan;
    }
    this.updateAssemblySpan(this.currentSpan);

    // 3. Crank pull & spring rotation
    if (this.crankPull > 0.005 || Math.abs(this.crankVelocity) > 0.02) {
      this.crankPull = THREE.MathUtils.damp(this.crankPull, 0, 7, dt);
      this.crankAngle += this.crankVelocity * dt;
      this.crankVelocity *= Math.exp(-3.8 * dt);
      this.crankGroup.rotation.x = this.crankAngle;
      keepAnimating = true;
    } else if (this.hoveredCrank) {
      this.crankGroup.rotation.x = THREE.MathUtils.damp(
        this.crankGroup.rotation.x,
        this.crankAngle - 0.14,
        10,
        dt,
      );
    }

    // 4. Copy wave & optical reader beam
    if (this.copyWaveTime >= 0) {
      this.copyWaveTime += dt;
      const progress = this.copyWaveTime / 0.58;
      if (progress <= 1.15) {
        const beamX = THREE.MathUtils.lerp(
          -this.currentSpan * 0.62,
          this.currentSpan * 0.62,
          Math.min(1, progress),
        );
        this.scanBeamMesh.position.x = beamX;
        this.scanBeamMat.opacity = Math.sin(Math.min(1, progress) * Math.PI) * 0.42;
        keepAnimating = true;
      } else {
        this.copyWaveTime = -1;
        this.scanBeamMat.opacity = 0;
      }
    }

    if (this.copyFlash > 0.005) {
      this.copyFlash = THREE.MathUtils.damp(this.copyFlash, 0, 5.5, dt);
      this.accentBarMat.emissiveIntensity = 0.22 + this.copyFlash * 2.4;
      keepAnimating = true;
    } else {
      this.accentBarMat.emissiveIntensity = 0.22;
    }

    // 5. Tumbler rings spring cascade & hover/copy micro-motion
    const totalRings = this.rings.length;
    for (let i = 0; i < totalRings; i++) {
      const ring = this.rings[i];

      if (!ring.settled) {
        keepAnimating = true;
        if (ring.startDelay > 0) {
          ring.startDelay -= dt;
        } else {
          ring.wasSpinning = true;
          const stiffness = 62;
          const damping = 10.5;
          const force = -stiffness * (ring.currentAngle - ring.targetAngle);
          const dampForce = -damping * ring.velocity;
          ring.velocity += (force + dampForce) * dt;
          ring.currentAngle += ring.velocity * dt;

          if (
            Math.abs(ring.currentAngle - ring.targetAngle) < 0.006 &&
            Math.abs(ring.velocity) < 0.04
          ) {
            ring.currentAngle = ring.targetAngle;
            ring.velocity = 0;
            ring.settled = true;
            if (ring.wasSpinning) {
              this.callbacks.onRingLock?.(i, totalRings);
            }
          }
          ring.group.rotation.x = ring.currentAngle;
        }
      }

      // Copy pulse wave per ring
      let targetCopyPulse = 0;
      if (this.copyWaveTime >= 0) {
        const ringRatio = totalRings > 1 ? i / (totalRings - 1) : 0.5;
        const deltaT = this.copyWaveTime - ringRatio * 0.36;
        if (deltaT >= 0 && deltaT <= 0.24) {
          targetCopyPulse = Math.sin((deltaT / 0.24) * Math.PI);
        }
      }
      ring.copyPulse = THREE.MathUtils.damp(ring.copyPulse, targetCopyPulse, 18, dt);

      // Hover lift
      const hoverTarget = this.hoveredRingIndex === i ? 1 : 0;
      if (Math.abs(ring.hoverAmount - hoverTarget) > 0.005) {
        ring.hoverAmount = THREE.MathUtils.damp(ring.hoverAmount, hoverTarget, 14, dt);
        keepAnimating = true;
      }

      const radialBoost = 1 + ring.hoverAmount * 0.035 + ring.copyPulse * 0.06;
      ring.group.scale.y = radialBoost;
      ring.group.scale.z = radialBoost;
      ring.glyphMaterial.emissiveIntensity =
        ring.hoverAmount * 0.14 + ring.copyPulse * 0.42;
    }

    // 6. Burst sparks animation
    let anySpark = false;
    for (let i = 0; i < this.sparkState.length; i++) {
      const s = this.sparkState[i];
      if (!s.active) continue;
      s.life -= dt * 1.6;
      if (s.life <= 0) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.sparksInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      anySpark = true;
      s.vel.y -= 3.2 * dt;
      s.pos.addScaledVector(s.vel, dt);
      const sc = s.life * 1.1;
      _quat.setFromEuler(
        new THREE.Euler(this.elapsedTime * 5 + i, this.elapsedTime * 4, 0),
      );
      _scale.set(sc, sc, sc);
      _mat4.compose(s.pos, _quat, _scale);
      this.sparksInstanced.setMatrixAt(i, _mat4);
    }
    if (anySpark) {
      this.sparksInstanced.instanceMatrix.needsUpdate = true;
      keepAnimating = true;
    }

    // 7. Smooth camera reset preset
    if (this.camPresetActive) {
      const desiredDist = Math.max(10.6, this.targetSpan * 1.48);
      _targetPos.set(0.3, 2.35, desiredDist);
      _targetLook.set(0, 0.35, 0);
      this.camera.position.lerp(_targetPos, 1 - Math.exp(-6 * dt));
      this.controls.target.lerp(_targetLook, 1 - Math.exp(-6 * dt));
      if (
        this.camera.position.distanceTo(_targetPos) < 0.04 &&
        this.controls.target.distanceTo(_targetLook) < 0.02
      ) {
        this.camPresetActive = false;
      } else {
        keepAnimating = true;
      }
    }

    return keepAnimating;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      const controlsChanged = this.controls.update();
      const simActive = this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (this.renderDirty || simActive || controlsChanged) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove(e: PointerEvent): void {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets: THREE.Object3D[] = [
      this.crankHitMesh,
      ...this.rings.map((r) => r.bodyMesh),
    ];
    const hits = this.raycaster.intersectObjects(targets, false);

    let nextRing = -1;
    let nextCrank = false;
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (obj.userData.isCrank) {
        nextCrank = true;
      } else if (typeof obj.userData.ringIndex === 'number') {
        nextRing = obj.userData.ringIndex;
      }
    }

    if (nextRing !== this.hoveredRingIndex || nextCrank !== this.hoveredCrank) {
      this.hoveredRingIndex = nextRing;
      this.hoveredCrank = nextCrank;
      this.renderer.domElement.style.cursor =
        nextRing >= 0 || nextCrank ? 'pointer' : 'grab';
      this.requestRender();
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    this.pointerDownPos.set(e.clientX, e.clientY);
  }

  private handlePointerUp(e: PointerEvent): void {
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moved > 6) return; // Was an orbit drag, not a click

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets: THREE.Object3D[] = [
      this.crankHitMesh,
      ...this.rings.map((r) => r.bodyMesh),
    ];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const obj = hits[0].object;
    if (obj.userData.isCrank) {
      this.callbacks.onCrankClick?.();
    } else if (typeof obj.userData.ringIndex === 'number') {
      this.callbacks.onRingClick?.(obj.userData.ringIndex);
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    canvas.removeEventListener('pointerup', this.onPointerUpBound);
    canvas.removeEventListener('webglcontextlost', this.onContextLostBound);

    this.controls.dispose();
    while (this.rings.length > 0) {
      this.disposeRingEntry(this.rings.pop()!);
    }

    this.sharedRingGeo.dispose();
    this.sharedCollarGeo.dispose();
    this.metalBump.dispose();
    this.metalRough.dispose();
    this.stoneBump.dispose();
    this.knurlBump.dispose();
    this.shadowTex.dispose();
    this.envRT.dispose();

    this.plinthMat.dispose();
    this.stanchionMat.dispose();
    this.brassMat.dispose();
    this.steelMat.dispose();
    this.collarAltMat.dispose();
    this.prismMat.dispose();
    this.accentBarMat.dispose();
    this.scanBeamMat.dispose();
    this.floorMat.dispose();
    this.floorRingMat.dispose();

    this.renderer.dispose();
    if (canvas.parentNode === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
