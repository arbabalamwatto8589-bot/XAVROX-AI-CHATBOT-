import type { Scene3DData, Scene3DObject, Scene3DShape } from '../types/chat';

const ALLOWED_SHAPES = new Set<Scene3DShape>([
  'box',
  'sphere',
  'cylinder',
  'cone',
  'torus',
]);

export const FALLBACK_HOUSE_SCENE: Scene3DData = {
  title: 'Modern House',
  background: '#87ceeb',
  ground: '#7ec850',
  objects: [
    // Main house walls
    { shape: 'box', size: [4.2, 2.5, 3.8], position: [0, 1.25, 0], color: '#f8fafc' },
    // Porch base step
    { shape: 'box', size: [2.0, 0.25, 1.1], position: [0, 0.125, 2.3], color: '#cbd5e1' },
    // Roof
    { shape: 'cone', size: [4.6, 1.9, 4.4], position: [0, 3.45, 0], color: '#b3402a' },
    // Chimney
    { shape: 'box', size: [0.55, 1.4, 0.55], position: [1.2, 3.5, -0.7], color: '#7c2d12' },
    // Front door
    { shape: 'box', size: [0.85, 1.55, 0.15], position: [0, 0.85, 1.92], color: '#78350f' },
    // Left front window
    { shape: 'box', size: [0.8, 0.75, 0.14], position: [-1.25, 1.45, 1.92], color: '#38bdf8' },
    // Right front window
    { shape: 'box', size: [0.8, 0.75, 0.14], position: [1.25, 1.45, 1.92], color: '#38bdf8' },
    // Side window
    { shape: 'box', size: [0.14, 0.75, 1.1], position: [2.12, 1.45, 0], color: '#38bdf8' },
    // Garden walkway
    { shape: 'box', size: [1.2, 0.06, 2.4], position: [0, 0.03, 3.8], color: '#94a3b8' },
    // Left tree trunk & canopy
    { shape: 'cylinder', size: [0.4, 1.6, 0.4], position: [-3.8, 0.8, 1.4], color: '#713f12' },
    { shape: 'sphere', size: [1.9, 1.8, 1.9], position: [-3.8, 2.3, 1.4], color: '#22c55e' },
    // Right tree trunk & canopy
    { shape: 'cylinder', size: [0.38, 1.5, 0.38], position: [3.9, 0.75, -1.2], color: '#713f12' },
    { shape: 'cone', size: [2.0, 2.2, 2.0], position: [3.9, 2.3, -1.2], color: '#15803d' },
    // Sun accent in sky
    { shape: 'sphere', size: [1.1, 1.1, 1.1], position: [-5.5, 6.2, -5.5], color: '#fde047' },
  ],
};

function sanitizeHexColor(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeVec3(
  input: unknown,
  min: number,
  max: number,
  fallback: [number, number, number]
): [number, number, number] {
  if (!Array.isArray(input) || input.length < 3) return fallback;
  return [
    clampNum(input[0], min, max, fallback[0]),
    clampNum(input[1], min, max, fallback[1]),
    clampNum(input[2], min, max, fallback[2]),
  ];
}

function stripJsonFence(text: string): string {
  let cleaned = text.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*\n?([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

export function parseScene3DJson(raw: unknown): {
  scene: Scene3DData | null;
  reason?: string;
} {
  try {
    let obj: unknown = raw;
    if (typeof raw === 'string') {
      const stripped = stripJsonFence(raw);
      if (!stripped) {
        return { scene: null, reason: 'Empty JSON response' };
      }
      obj = JSON.parse(stripped);
    }

    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { scene: null, reason: 'Response is not a JSON object' };
    }

    const record = obj as Record<string, unknown>;
    if (!Array.isArray(record.objects) || record.objects.length === 0) {
      return { scene: null, reason: 'Missing objects array in 3D JSON' };
    }

    const normalizedObjects: Scene3DObject[] = [];
    for (const item of record.objects.slice(0, 30)) {
      if (!item || typeof item !== 'object') continue;
      const itemRec = item as Record<string, unknown>;
      const rawShape = String(itemRec.shape || '').toLowerCase().trim() as Scene3DShape;
      const shape: Scene3DShape = ALLOWED_SHAPES.has(rawShape) ? rawShape : 'box';
      const size = sanitizeVec3(itemRec.size, 0.05, 40, [1, 1, 1]);
      const position = sanitizeVec3(itemRec.position, -60, 60, [0, size[1] / 2, 0]);
      const color = sanitizeHexColor(itemRec.color, '#38bdf8');
      normalizedObjects.push({ shape, size, position, color });
    }

    if (normalizedObjects.length === 0) {
      return { scene: null, reason: 'No valid 3D shapes found in JSON' };
    }

    const title =
      typeof record.title === 'string' && record.title.trim()
        ? record.title.trim().slice(0, 80)
        : '3D Model';

    return {
      scene: {
        title,
        background: sanitizeHexColor(record.background, '#87ceeb'),
        ground: sanitizeHexColor(record.ground, '#7ec850'),
        objects: normalizedObjects,
      },
    };
  } catch (err) {
    return {
      scene: null,
      reason: err instanceof Error ? err.message : 'Invalid JSON syntax',
    };
  }
}

export function build3DSceneViewerHtml(sceneData: Scene3DData): string {
  const safeJson = JSON.stringify(sceneData).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${sceneData.title.replace(/[<>&"]/g, '')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: ${sceneData.background};
      font-family: system-ui, -apple-system, sans-serif;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }
    #hint {
      position: fixed;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      padding: 6px 12px;
      border-radius: 9999px;
      background: rgba(15, 23, 42, 0.58);
      color: #f8fafc;
      font-size: 11px;
      letter-spacing: 0.01em;
      pointer-events: none;
      backdrop-filter: blur(6px);
      white-space: nowrap;
    }
    #err {
      display: none;
      position: fixed;
      inset: 0;
      align-items: center;
      justify-content: center;
      padding: 24px;
      text-align: center;
      color: #f8fafc;
      background: #0f172a;
      font-size: 14px;
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="hint">Drag to rotate &middot; Pinch or scroll to zoom</div>
  <div id="err">Unable to initialize 3D viewer. Please reload or try again.</div>
  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    const SCENE_DATA = ${safeJson};

    function showError(msg) {
      const errEl = document.getElementById('err');
      if (errEl) {
        errEl.textContent = msg;
        errEl.style.display = 'flex';
      }
    }

    try {
      const width = window.innerWidth || 800;
      const height = window.innerHeight || 600;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(SCENE_DATA.background || '#87ceeb');

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 240);

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;

      const gl = renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const glRenderer = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer/i.test(glRenderer);

      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      document.body.appendChild(renderer.domElement);

      // Hemisphere + Directional lighting with shadows
      const hemiLight = new THREE.HemisphereLight(0xffffff, SCENE_DATA.ground || '#7ec850', 0.9);
      hemiLight.position.set(0, 20, 0);
      scene.add(hemiLight);

      const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
      scene.add(ambientLight);

      const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
      dirLight.position.set(12, 18, 14);
      if (!isSoftwareGl) {
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 1024;
        dirLight.shadow.mapSize.height = 1024;
        dirLight.shadow.camera.near = 1;
        dirLight.shadow.camera.far = 60;
        const d = 18;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        dirLight.shadow.bias = -0.0005;
      }
      scene.add(dirLight);

      // Ground plane at y = 0
      const groundGeo = new THREE.PlaneGeometry(120, 120);
      const groundMat = new THREE.MeshStandardMaterial({
        color: SCENE_DATA.ground || '#7ec850',
        roughness: 0.9,
        metalness: 0.02,
      });
      const groundMesh = new THREE.Mesh(groundGeo, groundMat);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.y = 0;
      groundMesh.receiveShadow = !isSoftwareGl;
      scene.add(groundMesh);

      // Build group of JSON scene objects
      const modelGroup = new THREE.Group();
      const unitBox = new THREE.BoxGeometry(1, 1, 1);
      const unitSphere = new THREE.SphereGeometry(0.5, 32, 24);
      const unitCylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 28);
      const unitCone = new THREE.ConeGeometry(0.5, 1, 28);
      const unitTorus = new THREE.TorusGeometry(0.38, 0.12, 18, 36);

      const items = Array.isArray(SCENE_DATA.objects) ? SCENE_DATA.objects : [];
      for (const item of items) {
        let geo = unitBox;
        if (item.shape === 'sphere') geo = unitSphere;
        else if (item.shape === 'cylinder') geo = unitCylinder;
        else if (item.shape === 'cone') geo = unitCone;
        else if (item.shape === 'torus') geo = unitTorus;

        const mat = new THREE.MeshStandardMaterial({
          color: item.color || '#38bdf8',
          roughness: 0.52,
          metalness: 0.08,
        });

        const mesh = new THREE.Mesh(geo, mat);
        const sx = Math.max(0.05, Number(item.size?.[0]) || 1);
        const sy = Math.max(0.05, Number(item.size?.[1]) || 1);
        const sz = Math.max(0.05, Number(item.size?.[2]) || 1);
        mesh.scale.set(sx, sy, sz);

        const px = Number(item.position?.[0]) || 0;
        const py = Number(item.position?.[1]) || 0;
        const pz = Number(item.position?.[2]) || 0;
        mesh.position.set(px, py, pz);

        if (!isSoftwareGl) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
        modelGroup.add(mesh);
      }
      scene.add(modelGroup);

      // Compute framing from bounding box
      const box = new THREE.Box3().setFromObject(modelGroup);
      const center = new THREE.Vector3(0, 1.5, 0);
      const size = new THREE.Vector3(6, 4, 6);
      if (!box.isEmpty()) {
        box.getCenter(center);
        box.getSize(size);
      }
      const maxDim = Math.max(size.x, size.y, size.z, 4);
      const fitDist = maxDim * 1.65;
      const initialTarget = center.clone();
      const initialCameraPos = new THREE.Vector3(
        center.x + fitDist * 0.78,
        center.y + fitDist * 0.48,
        center.z + fitDist * 0.88
      );

      camera.position.copy(initialCameraPos);
      camera.lookAt(initialTarget);

      // OrbitControls with full mouse + touch drag and pinch zoom
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(initialTarget);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.6;
      controls.minDistance = Math.max(1.5, maxDim * 0.35);
      controls.maxDistance = Math.max(40, maxDim * 6);
      controls.maxPolarAngle = Math.PI * 0.492;
      controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
      controls.update();

      // Handle commands from parent React modal (Auto Rotate, Reset View, PNG Download)
      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'xavrox-3d-cmd') {
          if (msg.cmd === 'toggle-rotate') {
            controls.autoRotate = typeof msg.value === 'boolean' ? msg.value : !controls.autoRotate;
            window.parent.postMessage({ type: 'xavrox-3d-rotate', autoRotate: controls.autoRotate }, '*');
          } else if (msg.cmd === 'reset-view') {
            camera.position.copy(initialCameraPos);
            controls.target.copy(initialTarget);
            controls.update();
          } else if (msg.cmd === 'snapshot') {
            renderer.render(scene, camera);
            const dataUrl = renderer.domElement.toDataURL('image/png');
            window.parent.postMessage({ type: 'xavrox-3d-snapshot', dataUrl }, '*');
          }
        }
      });

      window.addEventListener('resize', () => {
        const w = window.innerWidth || 800;
        const h = window.innerHeight || 600;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });

      function animate() {
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      }
      animate();
      window.parent.postMessage({ type: 'xavrox-3d-ready', autoRotate: controls.autoRotate }, '*');
    } catch (err) {
      showError('3D viewer failed to load: ' + (err && err.message ? err.message : String(err)));
    }
  </script>
</body>
</html>`;
}
