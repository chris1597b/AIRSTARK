import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as ANAT from './data/anatomyAtlas.gen.ts';

const GLB_BASE = '/anatomy/models_decoded/models';

interface AnatomyViewerProps {
  onClose: () => void;
}

type ActiveTool = 'orbit' | 'cut';

const CUT_PLANE_NORMAL_DEFAULT = new THREE.Vector3(1, 0, 0);

const VIEWS: Array<{ label: string; position: [number, number, number]; target: [number, number, number]; }> = [
  { label: 'Frontal', position: [0, 1.6, 4.5], target: [0, 1.0, 0] },
  { label: 'Lateral R', position: [4.2, 1.5, 0.2], target: [0, 1.0, 0] },
  { label: 'Lateral L', position: [-4.2, 1.5, 0.2], target: [0, 1.0, 0] },
  { label: 'Dorsal', position: [0, 1.5, -4.2], target: [0, 1.0, 0] },
  { label: 'Superior', position: [0, 4.5, 0.2], target: [0, 1.0, 0] },
  { label: 'Inferior', position: [0, -2.0, 0.4], target: [0, 1.0, 0] },
  { label: 'Reset', position: [2.2, 1.6, 3.2], target: [0, 1.0, 0] },
];

export const AnatomyViewer: React.FC<AnatomyViewerProps> = ({ onClose }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const toolRef = useRef<ActiveTool>('orbit');
  const controlsRef = useRef<OrbitControls | null>(null);
  const clockRef = useRef<THREE.Clock | null>(null);
  const folderRef = useRef<THREE.Object3D | null>(null);
  const meshesRef = useRef<THREE.Mesh[]>([]);
  const globalIdxCounterRef = useRef(0);

  const [tool, setTool] = useState<ActiveTool>('orbit');
  toolRef.current = tool;
  const [cutLine, setCutLine] = useState<THREE.Vector2[]>([]);
  const [cutPlane, setCutPlane] = useState<THREE.Plane | null>(null);
  const [cutActive, setCutActive] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedConceptIdx, setSelectedConceptIdx] = useState<number | null>(null);
  const [opacityBySystem, setOpacityBySystem] = useState<Record<string, number>>(() => {
    const o: Record<string, number> = {};
    for (const s of ANAT.ANAT_SYSTEMS) o[s.key] = 1;
    return o;
  });
  const [systemVisible, setSystemVisible] = useState<Record<string, boolean>>(() => {
    const v: Record<string, boolean> = {};
    for (const s of ANAT.ANAT_SYSTEMS) v[s.key] = true;
    return v;
  });

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const w = container.clientWidth;
    const h = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e14);
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(4, 6, 4);
    scene.add(dirLight);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(2.2, 1.6, 3.2);
    camera.lookAt(0, 1.0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.6;
    controls.maxDistance = 10;
    controls.update();
    controlsRef.current = controls;

    clockRef.current = new THREE.Clock();
    return () => {
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
      scene.clear();
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      clockRef.current = null;
    };
  }, []);

  // ---- Load models and assign globalMeshIdx sequentially ----
  useEffect(() => {
    if (!sceneRef.current || !folderRef.current) return;
    const scene = sceneRef.current;
    const folder = folderRef.current;
    const loader = new GLTFLoader();

    const pending = ANAT.ANAT_MODEL_FILES.map(f => ({
      key: f.key,
      fileIdx: f.fileIdx,
      url: `${GLB_BASE}/${f.key}.glb`,
    }));

    let finished = 0;
    const total = pending.length;

    function onFileDone() {
      finished++;
      if (finished >= total) applySystemAppearance();
    }

    for (const item of pending) {
      loader.load(
        item.url,
        (gltf) => {
          const group = new THREE.Group();
          group.name = item.key;
          group.userData.systemKey = item.key;
          const root = gltf.scene || gltf.scenes?.[0];
          if (root) {
            root.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.userData.systemKey = item.key;
                child.userData.fileIdx = item.fileIdx;
                child.visible = true;
                meshesRef.current.push(child);
              }
            });
            group.add(root);
          }
          folder.add(group);
          // Assign globalMeshIdx sequentially to meshes added
          assignGlobalIndices();
          onFileDone();
        },
        undefined,
        (err) => {
          console.warn('AnatomyViewer: failed to load', item.url, err);
          onFileDone();
        }
      );
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function assignGlobalIndices() {
    // For each group in folder, traverse meshes in order and assign globalMeshIdx from counter.
    const folder = folderRef.current;
    if (!folder) return;
    let meshIdxInFile = 0;
    for (const child of folder.children) {
      if (!(child instanceof THREE.Group)) continue;
      const sk = child.userData.systemKey as string | undefined;
      if (!sk) continue;
      meshIdxInFile = 0;
      child.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          const gi = globalIdxCounterRef.current++;
          node.userData.globalMeshIdx = gi;
          node.userData.fileIdx = node.userData.fileIdx ?? -1;
          node.userData.meshIdx = meshIdxInFile;
          node.userData.nodeIdx = gi;
          meshIdxInFile++;
        }
      });
    }
  }

  // ---- Apply system appearance ----
  useEffect(() => {
    applySystemAppearance();
  }, [systemVisible, opacityBySystem]);

  function applySystemAppearance() {
    const meshes = meshesRef.current;
    for (const mesh of meshes) {
      const sk = mesh.userData.systemKey as string | undefined;
      if (!sk) continue;
      mesh.visible = systemVisible[sk] !== false;
      const op = opacityBySystem[sk] ?? 1;
      mesh.traverse((c) => {
        if (c instanceof THREE.Mesh && c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of mats) {
            if (m && m.type === 'MeshStandardMaterial') {
              m.transparent = op < 1;
              m.opacity = op;
              m.depthWrite = op >= 1;
              m.needsUpdate = true;
            }
          }
        }
      });
    }
  }

  // ---- Animation loop ----
  useEffect(() => {
    const loop = () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const clock = clockRef.current;
      if (!renderer || !scene || !camera || !controls || !clock) return;
      controls.update();
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return () => {};
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Resize ----
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const r = rendererRef.current;
      const c = cameraRef.current;
      if (r && c) {
        r.setSize(w, h);
        c.aspect = w / h;
        c.updateProjectionMatrix();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---- Cut tool: build plane from cut line ----
  const buildCutPlane = useCallback((pts: THREE.Vector2[]): THREE.Plane | null => {
    if (pts.length < 2) return null;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!renderer || !camera) return null;

    const v = new THREE.Vector3();
    const pts3: THREE.Vector3[] = [];
    for (const p of pts) {
      v.set(p.x, p.y, 0).unproject(camera);
      pts3.push(v.clone());
    }
    if (pts3.length < 2) return null;

    const a = pts3[0];
    const b = pts3[pts3.length - 1];
    const dir = new THREE.Vector3().subVectors(b, a).normalize();

    const camRight = new THREE.Vector3();
    camera.getWorldDirection(new THREE.Vector3());
    camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    let normal = camRight.clone().cross(dir).normalize();
    if (normal.length() < 1e-6) {
      normal.copy(CUT_PLANE_NORMAL_DEFAULT);
    }
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    if (normal.dot(camDir) < 0) normal.negate();

    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, a);
    return plane;
  }, []);

  // Cut-tool click handler + listener: efecto que adjunta/desadjunta listener inline cuando tool=='cut'.
  // Usar función inline directamente (sin useCallback intermedio) para asegurar que Vite no lo tree-shakee.
  useEffect(() => {
    if (tool !== 'cut') return;
    const handler = (e: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;
      if (!container.contains(e.target as Node)) return;
      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const p = new THREE.Vector2(x, y);
      setCutLine(prev => {
        const next = [...prev, p];
        if (next.length >= 2) {
          const plane = buildCutPlane(next);
          setCutPlane(plane);
          setCutActive(plane !== null);
        }
        return next;
      });
    };
    window.addEventListener('click', handler);
    return () => window.removeEventListener('click', handler);
  }, [tool, buildCutPlane]);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'cut') return;
    const canvas = e.currentTarget as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const p = new THREE.Vector2(x, y);
    setCutLine(prev => {
      const next = [...prev, p];
      if (next.length >= 2) {
        const plane = buildCutPlane(next);
        setCutPlane(plane);
        setCutActive(plane !== null);
      }
      return next;
    });
  }, [tool, buildCutPlane]);

  const clearCut = useCallback(() => {
    setCutLine([]);
    setCutPlane(null);
    setCutActive(false);
  }, []);

  // ---- Apply cut plane (clipping) ----
  useEffect(() => {
    const meshes = meshesRef.current;
    for (const mesh of meshes) {
      mesh.traverse((c) => {
        if (c instanceof THREE.Mesh && c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of mats) {
            if (m) {
              if (!m.clippingPlanes) m.clippingPlanes = [];
              if (cutActive && cutPlane) {
                if (!m.clippingPlanes.includes(cutPlane)) m.clippingPlanes.push(cutPlane);
              } else {
                const idx = m.clippingPlanes.indexOf(cutPlane);
                if (idx >= 0) m.clippingPlanes.splice(idx, 1);
              }
              m.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [cutPlane, cutActive]);

  // ---- Search ----
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const out: Array<{ kind: 'concept' | 'part'; idx: number; hit: string; }> = [];
    for (let i = 0; i < ANAT.ANAT_DATA_CONCEPTS.length; i++) {
      const c = ANAT.ANAT_DATA_CONCEPTS[i];
      if (c.n.toLowerCase().includes(q) || c.s.toLowerCase().includes(q) || c.g.toLowerCase().includes(q)) {
        out.push({ kind: 'concept', idx: i, hit: c.n });
      }
    }
    for (let i = 0; i < ANAT.ANAT_DATA_PARTS.length; i++) {
      const p = ANAT.ANAT_DATA_PARTS[i];
      const id = String(p.id);
      if (id.toLowerCase().includes(q) || p.sd.toLowerCase().includes(q) || p.en.toLowerCase().includes(q)) {
        out.push({ kind: 'part', idx: i, hit: `${id} ${p.en}` });
      }
    }
    return out.slice(0, 40);
  }, [search]);

  const findConceptForPart = useCallback((partIdx: number): number | null => {
    const part = ANAT.ANAT_DATA_PARTS[partIdx];
    if (!part) return null;
    for (let i = 0; i < ANAT.ANAT_DATA_CONCEPTS.length; i++) {
      const c = ANAT.ANAT_DATA_CONCEPTS[i];
      const f = c.f;
      if (Array.isArray(f) && f.includes(part.id)) return i;
    }
    return null;
  }, []);

  const showFicha = useCallback((conceptIdx: number | null, partIdx: number | null) => {
    setSelectedConceptIdx(conceptIdx ?? null);
    if (conceptIdx !== null) setSearch('');
  }, []);

  const highlightPart = useCallback((globalMeshIdx: number) => {
    const meshes = meshesRef.current;
    for (const m of meshes) {
      m.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          const gi = (c as any).userData.globalMeshIdx;
          if (gi === globalMeshIdx) {
            c.traverse((cc) => {
              if (cc instanceof THREE.Mesh && cc.material) {
                const mats = Array.isArray(cc.material) ? cc.material : [cc.material];
                for (const mm of mats) {
                  if (mm && mm.type === 'MeshStandardMaterial') {
                    mm.emissive = new THREE.Color(0x44aaff);
                    mm.emissiveIntensity = 0.6;
                    mm.needsUpdate = true;
                  }
                }
              }
            });
          }
        }
      });
    }
  }, []);

  const toggleSystem = useCallback((key: string) => {
    setSystemVisible(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const setSystemOpacity = useCallback((key: string, v: number) => {
    setOpacityBySystem(prev => ({ ...prev, [key]: v }));
  }, []);

  const goToView = useCallback((view: (typeof VIEWS)[0]) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    controls.target.set(view.target[0], view.target[1], view.target[2]);
    camera.position.set(view.position[0], view.position[1], view.position[2]);
    controls.update();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />

      {/* Tool selector */}
      <div className="absolute top-3 left-3 z-20 flex flex-col gap-2">
        <button
          onClick={() => setTool(tool === 'cut' ? 'orbit' : 'cut')}
          className={`w-10 h-10 rounded-full flex items-center justify-center border backdrop-blur-md text-white shadow-lg transition-all ${
            tool === 'cut' ? 'bg-red-600 border-red-400' : 'bg-gray-900/80 border-gray-700 hover:bg-gray-700'
          }`}
          title="Herramienta de corte"
        >
          {tool === 'cut' ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v18M3 12h18" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Cut tool UI */}
      {tool === 'cut' && (
        <div className="absolute top-14 left-3 z-20 w-64 bg-gray-900/90 border border-gray-700 rounded-2xl p-3 text-white text-sm shadow-xl backdrop-blur">
          <div className="font-semibold mb-2 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            Cortar con plano
          </div>
          <p className="text-gray-300 text-xs mb-3">Toca la pantalla para trazar una línea. El plano de corte pasa por ella, con la normal por defecto (perpendicular a la vista).</p>
          <div className="flex items-center gap-2">
            <button
              onClick={clearCut}
              className="flex-1 px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-white text-xs font-semibold transition"
            >
              Limpiar corte
            </button>
            <button
              onClick={() => { clearCut(); setTool('orbit'); }}
              className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition"
            >
              Salir del corte
            </button>
          </div>
          {cutActive && cutPlane && (
            <div className="mt-3 pt-2 border-t border-gray-700 text-xs text-gray-200">
              Plano activo: normal ≈ ({cutPlane.normal.x.toFixed(2)}, {cutPlane.normal.y.toFixed(2)}, {cutPlane.normal.z.toFixed(2)})
            </div>
          )}
        </div>
      )}

      {/* Panel hamburguesa */}
      <div className="absolute top-14 right-3 z-20 w-72 bg-gray-900/92 border border-gray-700 rounded-2xl shadow-2xl backdrop-blur p-3 text-white text-sm overflow-y-auto  max-h-[calc(100%-4rem)]">
        <div className="font-semibold mb-3 flex items-center gap-2 border-b border-gray-700 pb-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
          Herramientas
        </div>

        {/* Búsqueda */}
        <div className="mb-3">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar estructura o concepto"
            className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-white text-xs placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          {search && searchResults.length > 0 && (
            <div className="mt-2 bg-gray-800 rounded-xl border border-gray-700 overflow-hidden text-xs">
              {searchResults.map((r, i) => (
                <button
                  key={i}
                  onClick={() => {
                    if (r.kind === 'part') {
                      const order = ANAT.ANAT_MESH_ORDER[r.idx];
                      if (order) highlightPart(order.globalMeshIdx);
                      const ci = findConceptForPart(r.idx);
                      showFicha(ci, r.idx);
                    } else if (r.kind === 'concept') {
                      showFicha(r.idx, null);
                    }
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg border-gray-700 text-gray-200"
                >
                  <span className="text-emerald-400 font-medium">{r.hit}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Vistas */}
        <div className="mb-3">
          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1.5">Vistas</div>
          <div className="grid grid-cols-2 gap-1">
            {VIEWS.map(v => (
              <button
                key={v.label}
                onClick={() => goToView(v)}
                className="px-2 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs text-gray-200 border border-gray-700 transition"
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {/* Reset cámara */}
        <div className="mb-3">
          <button
            onClick={() => {
              const c = cameraRef.current;
              const ctrl = controlsRef.current;
              if (c && ctrl) { c.position.set(2.2, 1.6, 3.2); ctrl.target.set(0, 1, 0); ctrl.update(); }
            }}
            className="w-full px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-xs text-white border border-gray-600 transition"
          >
            Reset de cámara
          </button>
        </div>

        {/* Sistemas con color + visibilidad */}
        <div className="mb-3">
          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1.5">Sistemas y capas</div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto ">
            {ANAT.ANAT_SYSTEMS.map(s => (
              <div key={s.key} className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <div className="absolute inset-0 rounded-full opacity-30" style={{ background: s.color }} />
                  <div className="relative flex items-center justify-between text-xs bg-gray-800/70 rounded-lg px-2 py-1 border border-gray-700">
                    <span className="truncate font-medium text-gray-100">{s.name}</span>
                    <span className="text-gray-400 tabular-nums">{s.meshCount}</span>
                  </div>
                </div>
                <button
                  onClick={() => toggleSystem(s.key)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs border transition ${
                    systemVisible[s.key] ? 'bg-gray-700 border-gray-600' : 'bg-gray-900 border-gray-700 opacity-60'
                  }`}
                  title={systemVisible[s.key] ? 'Ocultar' : 'Mostrar'}
                >
                  {systemVisible[s.key] ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.944-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L6.59 13.16M12 19v-7" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.878 9.878l4.242 4.242M9.878 9.878L6.59 13.16M12 19v-7" />
                    </svg>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Opacidad por sistema */}
        <div className="mb-3">
          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1.5">Opacidad por sistema</div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto ">
            {ANAT.ANAT_SYSTEMS.map(s => {
              const op = opacityBySystem[s.key] ?? 1;
              const vis = systemVisible[s.key] !== false;
              return (
                <div key={s.key} className="flex items-center gap-2">
                  <div className="w-24 truncate text-xs text-gray-200">{s.name}</div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={vis ? op : 0}
                    onChange={e => {
                      const v = parseFloat(e.target.value);
                      if (vis) setSystemOpacity(s.key, v);
                    }}
                    disabled={!vis}
                    className="flex-1 accent-emerald-600 h-1.5 cursor-pointer"
                  />
                  <span className="w-8 text-right text-xs text-gray-400 tabular-nums">{Math.round(vis ? op * 100 : 0)}%</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ficha actual */}
        {selectedConceptIdx !== null && (
          <div className="mt-3 pt-3 border-t border-gray-700">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300 uppercase tracking-wider mb-1.5">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.75.43l1.858.742 1.379 1.379a1 1 0 01.43.75H19a2 2 0 012 2v14a2 2 0 01-2 2h-5.586a1 1 0 01-.75-.43l-1.858-.742-1.379-1.379a1 1 0 01-.43-.75H6a2 2 0 01-2-2v-1" />
              </svg>
              Ficha
            </div>
            <Ficha conceptIdx={selectedConceptIdx} onClose={() => setSelectedConceptIdx(null)} />
          </div>
        )}
      </div>

      {/* Botón volver */}
      <button
        onClick={onClose}
        className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-4 py-1.5 rounded-full text-sm font-semibold bg-gray-900/90 text-gray-200 border border-gray-700 hover:text-white hover:border-gray-500 transition-colors shadow-lg backdrop-blur"
      >
        ← Volver a Explorar
      </button>
    </div>
  );
};

const Ficha: React.FC<{ conceptIdx: number; onClose: () => void; }> = ({ conceptIdx, onClose }) => {
  const c = ANAT.ANAT_DATA_CONCEPTS[conceptIdx];
  const en = (ANAT.ANAT_I18N_EN_CONCEPTS[conceptIdx] as { n?: string; s?: string; g?: string; d?: string; f?: readonly (string | string[])[]; } | undefined);

  if (!c) return <div className="text-gray-400 text-xs">Sin datos</div>;

  return (
    <div className="text-xs text-gray-200 space-y-1">
      <div className="font-semibold text-white">{c.n}</div>
      {c.s && <div className="text-gray-400 italic">{c.s}</div>}
      {c.g && <div className="text-gray-300"><span className="text-gray-400">Grupo: </span>{c.g}</div>}
      {c.d && <div className="text-gray-300 leading-relaxed">{c.d}</div>}
      {c.f && Array.isArray(c.f) && c.f.length > 0 && (
        <div className="text-gray-400">
          <span className="text-gray-500">Estructuras: </span>
          {c.f.slice(0, 60).map((item: string | string[], i: number) => (
            <span key={i} className="inline-block bg-gray-800 px-1.5 py-0.5 rounded mr-1 text-gray-200">{Array.isArray(item) ? item.join(' — ') : item}</span>
          ))}
          {c.f.length > 60 && <span className="text-gray-500 ml-1">...</span>}
        </div>
      )}
      {en && (
        <div className="pt-1 border-t border-gray-700 mt-1">
          <div className="text-gray-200"><span className="text-gray-500">EN: </span><span className="font-medium">{en.n}</span></div>
          {en.s && <div className="text-gray-400 text-[11px]"><span className="text-gray-500">EN grupo: </span>{en.s}</div>}
          {en.g && <div className="text-gray-400 text-[11px]"><span className="text-gray-500">EN grupo: </span>{en.g}</div>}
          {en.d && <div className="text-gray-300 leading-relaxed text-[11px]">{en.d}</div>}
          {en.f && Array.isArray(en.f) && en.f.length > 0 && (
            <div className="text-gray-400 text-[11px] mt-1">
              <span className="text-gray-500">EN estructuras: </span>
              {en.f.slice(0, 40).map((item: string|string[], i: number) => (
                <span key={i} className="inline-block bg-gray-800 px-1.5 py-0.5 rounded mr-1 text-gray-200">{Array.isArray(item) ? item.map((x: string) => x).join(' — ') : item}</span>
              ))}
              {en.f.length > 40 && <span className="text-gray-500 ml-1">...</span>}
            </div>
          )}
        </div>
      )}
      <button onClick={onClose} className="mt-2 text-gray-400 hover:text-white text-[11px]">Cerrar ficha</button>
    </div>
  );
};
