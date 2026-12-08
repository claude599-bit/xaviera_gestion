import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, Grid, Layers, Plus, RotateCcw, SlidersHorizontal, ArrowRightLeft } from 'lucide-react';
import { apiFetch, HK_STATUS_LABELS } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface StructureData {
  buildings: Array<{
    id: number;
    code: string;
    name: string;
    description: string;
    managerName: string;
    status: string;
    isActive: boolean;
    conceptualLayout: {
      x: number;
      z: number;
      width: number;
      depth: number;
      height: number;
      accentOrder: number;
    };
  }>;
  floors: Array<{ id: number; buildingId: number; code: string; name: string; sortOrder: number }>;
  zones: Array<{ id: number; buildingId: number; floorId: number | null; code: string; name: string; zoneType: string }>;
  spaces: Array<{
    id: number;
    stableCode: string;
    name: string;
    buildingId: number;
    floorId: number | null;
    zoneId: number | null;
    spaceKind: string;
    roomTypeId: number | null;
    hkStatus: string;
    occupancyStatus: string;
    capacity: number;
    isActive: boolean;
  }>;
  roomTypes: Array<{ id: number; code: string; name: string; baseRateXaf: number }>;
}

interface Campus3DViewProps {
  effectiveRole: UserRole;
  selectedBuildingId: number | null;
  onSelectBuildingId: (id: number | null) => void;
}

const HK_COLOR_HEX: Record<string, string> = {
  inspected: '#15803D',
  clean: '#0F766E',
  occupied: '#870B0B',
  dirty: '#B45309',
  in_progress: '#DE9433',
  to_check: '#6D28D9',
  dnd: '#475569',
  out_of_service: '#DC2626',
};

export function Campus3DView({ effectiveRole, selectedBuildingId, onSelectBuildingId }: Campus3DViewProps) {
  const [data, setData] = useState<StructureData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'3d' | '2d' | 'config'>('3d');
  const [selectedSpaceId, setSelectedSpaceId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dockOpen, setDockOpen] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Config forms
  const [newSpace, setNewSpace] = useState({
    stableCode: '',
    name: '',
    buildingId: '',
    floorId: '',
    spaceKind: 'room',
    roomTypeId: '',
    capacity: '2',
  });
  const [moveTarget, setMoveTarget] = useState({ spaceId: '', buildingId: '', floorId: '', reason: '' });
  const [newFloor, setNewFloor] = useState({ buildingId: '', code: '', name: '', sortOrder: '3' });
  const [editBuilding, setEditBuilding] = useState<{ id: number; name: string; managerName: string; status: string } | null>(null);

  const canManage = hasActionPerm(effectiveRole, 'manage_structure');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const cameraTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await apiFetch<StructureData>('/api/structure');
      setData(res);
      if (res.buildings.length > 0 && !newSpace.buildingId) {
        setNewSpace((s) => ({ ...s, buildingId: String(res.buildings[0].id) }));
        setNewFloor((f) => ({ ...f, buildingId: String(res.buildings[0].id) }));
      }
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const buildingStats = useMemo(() => {
    if (!data) return new Map<number, { rooms: number; occ: number; ready: number; dirty: number; oos: number }>();
    const map = new Map<number, { rooms: number; occ: number; ready: number; dirty: number; oos: number }>();
    for (const b of data.buildings) {
      const bRooms = data.spaces.filter((s) => s.buildingId === b.id && s.spaceKind === 'room' && s.isActive);
      map.set(b.id, {
        rooms: bRooms.length,
        occ: bRooms.filter((r) => r.occupancyStatus === 'occupied').length,
        ready: bRooms.filter((r) => r.hkStatus === 'inspected' || r.hkStatus === 'clean').length,
        dirty: bRooms.filter((r) => r.hkStatus === 'dirty' || r.hkStatus === 'in_progress').length,
        oos: bRooms.filter((r) => r.hkStatus === 'out_of_service').length,
      });
    }
    return map;
  }, [data]);

  // Three.js Conceptual 3-Building Campus Scene
  useEffect(() => {
    if (viewMode !== '3d' || !data || !mountRef.current) return;
    const container = mountRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#F3EFE9');
    scene.fog = new THREE.Fog('#F3EFE9', 26, 56);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 120);
    camera.position.set(14, 13, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 7;
    controls.maxDistance = 36;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.target.set(0, 1.5, 0);

    // Lighting
    const hemi = new THREE.HemisphereLight('#FFFDF8', '#D6CFC4', 0.85);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight('#FFF5E6', 1.45);
    dirLight.position.set(15, 22, 12);
    dirLight.castShadow = !isSoftwareGl;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 55;
    dirLight.shadow.camera.left = -16;
    dirLight.shadow.camera.right = 16;
    dirLight.shadow.camera.top = 16;
    dirLight.shadow.camera.bottom = -16;
    scene.add(dirLight);

    // Campus architectural plinth & courtyard
    const groundGeo = new THREE.BoxGeometry(30, 0.4, 22);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#E8E2D9', roughness: 0.9, metalness: 0.05 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.2, 0);
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    const courtyardMat = new THREE.MeshStandardMaterial({ color: '#D7CFC2', roughness: 0.85 });
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(18, 0.08, 10), courtyardMat);
    courtyard.position.set(0, 0.04, 0.2);
    courtyard.receiveShadow = !isSoftwareGl;
    scene.add(courtyard);

    // Subtle courtyard landscape strips
    const planterMat = new THREE.MeshStandardMaterial({ color: '#3F6212', roughness: 0.9 });
    for (const px of [-3.4, 3.4]) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 3.6), planterMat);
      planter.position.set(px, 0.16, 1.8);
      scene.add(planter);
    }

    const clickableMeshes: THREE.Object3D[] = [];
    const buildingGroups = new Map<number, THREE.Group>();

    const bordeauxMat = new THREE.MeshStandardMaterial({ color: '#870B0B', roughness: 0.45, metalness: 0.15 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#DE9433', roughness: 0.3, metalness: 0.65 });
    const ivoryMat = new THREE.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.72, metalness: 0.05 });
    const selectedMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.5,
      metalness: 0.15,
      emissive: '#870B0B',
      emissiveIntensity: 0.12,
    });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.2, metalness: 0.75 });

    for (const b of data.buildings) {
      const layout = b.conceptualLayout || { x: 0, z: 0, width: 4.8, depth: 3.6, height: 4.5, accentOrder: 1 };
      const bGroup = new THREE.Group();
      bGroup.position.set(layout.x, 0, layout.z);
      bGroup.userData = { buildingId: b.id };

      // Base plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(layout.width + 0.5, 0.4, layout.depth + 0.5),
        bordeauxMat
      );
      plinth.position.y = 0.2;
      plinth.castShadow = !isSoftwareGl;
      plinth.receiveShadow = !isSoftwareGl;
      plinth.userData = { buildingId: b.id };
      bGroup.add(plinth);
      clickableMeshes.push(plinth);

      // Main volume
      const isSelected = selectedBuildingId === b.id;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(layout.width, layout.height, layout.depth),
        isSelected ? selectedMat : ivoryMat
      );
      body.position.y = 0.4 + layout.height / 2;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      body.userData = { buildingId: b.id };
      bGroup.add(body);
      clickableMeshes.push(body);

      // Architectural floor bands & recessed window bays
      const bFloors = data.floors.filter((f) => f.buildingId === b.id);
      const levelCount = Math.max(2, bFloors.length);
      for (let i = 1; i < levelCount; i++) {
        const y = 0.4 + (layout.height / levelCount) * i;
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(layout.width + 0.08, 0.1, layout.depth + 0.08),
          bordeauxMat
        );
        band.position.y = y;
        bGroup.add(band);
      }

      // Window grid facade
      for (let row = 0; row < levelCount; row++) {
        const y = 0.4 + (layout.height / levelCount) * (row + 0.5);
        for (let col = -1; col <= 1; col++) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.08), glassMat);
          win.position.set(col * (layout.width * 0.28), y, layout.depth / 2 + 0.02);
          bGroup.add(win);
        }
      }

      // Roof cornice with gold trim
      const cornice = new THREE.Mesh(
        new THREE.BoxGeometry(layout.width + 0.24, 0.22, layout.depth + 0.24),
        bordeauxMat
      );
      cornice.position.y = 0.4 + layout.height + 0.11;
      bGroup.add(cornice);

      const goldBar = new THREE.Mesh(
        new THREE.BoxGeometry(layout.width * 0.65, 0.12, 0.28),
        goldMat
      );
      goldBar.position.set(0, 0.4 + layout.height + 0.28, layout.depth / 2 - 0.2);
      bGroup.add(goldBar);

      scene.add(bGroup);
      buildingGroups.set(b.id, bGroup);
    }

    // Raycast click to select building
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData?.buildingId;
        if (bId) {
          onSelectBuildingId(bId === selectedBuildingId ? null : bId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let renderScheduled = false;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      renderScheduled = false;
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      let needsMore = controls.update();
      if (cameraTargetRef.current && !prefersReducedMotion) {
        const { pos, target } = cameraTargetRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, pos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, pos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, pos.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, target.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, target.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, target.z, 6, dt);
        if (camera.position.distanceTo(pos) < 0.08) {
          cameraTargetRef.current = null;
        } else {
          needsMore = true;
        }
      } else if (cameraTargetRef.current && prefersReducedMotion) {
        camera.position.copy(cameraTargetRef.current.pos);
        controls.target.copy(cameraTargetRef.current.target);
        cameraTargetRef.current = null;
      }

      renderer.render(scene, camera);
      if (needsMore) requestRender();
    };

    const requestRender = () => {
      if (!renderScheduled) {
        renderScheduled = true;
        rafId = requestAnimationFrame(renderFrame);
      }
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    // Focus camera if a building is selected
    if (selectedBuildingId) {
      const targetB = data.buildings.find((b) => b.id === selectedBuildingId);
      if (targetB?.conceptualLayout) {
        cameraTargetRef.current = {
          pos: new THREE.Vector3(targetB.conceptualLayout.x + 8, 9, targetB.conceptualLayout.z + 11),
          target: new THREE.Vector3(targetB.conceptualLayout.x, 2, targetB.conceptualLayout.z),
        };
      }
    }
    requestRender();

    const onResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth || 800;
      const h = mountRef.current.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [viewMode, data, selectedBuildingId]);

  const handleResetCamera = () => {
    onSelectBuildingId(null);
    cameraTargetRef.current = {
      pos: new THREE.Vector3(14, 13, 18),
      target: new THREE.Vector3(0, 1.5, 0),
    };
    requestRenderRef.current?.();
  };

  const handleCreateFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/structure/floors', {
        method: 'POST',
        body: JSON.stringify(newFloor),
      });
      setActionMsg('Niveau ajouté avec succès.');
      setNewFloor((f) => ({ ...f, code: '', name: '' }));
      loadData();
    } catch (err: any) {
      setActionMsg(err.message);
    }
  };

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/structure/spaces', {
        method: 'POST',
        body: JSON.stringify(newSpace),
      });
      setActionMsg('Unité / espace créé.');
      setNewSpace((s) => ({ ...s, stableCode: '', name: '' }));
      loadData();
    } catch (err: any) {
      setActionMsg(err.message);
    }
  };

  const handleMoveSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget.spaceId) return;
    try {
      await apiFetch(`/api/structure/spaces/${moveTarget.spaceId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          buildingId: moveTarget.buildingId ? Number(moveTarget.buildingId) : undefined,
          floorId: moveTarget.floorId ? Number(moveTarget.floorId) : undefined,
          reason: moveTarget.reason || 'Réorganisation structurelle',
        }),
      });
      setActionMsg('Espace déplacé avec historisation.');
      setMoveTarget({ spaceId: '', buildingId: '', floorId: '', reason: '' });
      loadData();
    } catch (err: any) {
      setActionMsg(err.message);
    }
  };

  const handleSaveBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBuilding) return;
    try {
      await apiFetch(`/api/structure/buildings/${editBuilding.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editBuilding.name,
          managerName: editBuilding.managerName,
          status: editBuilding.status,
        }),
      });
      setActionMsg('Bâtiment mis à jour.');
      setEditBuilding(null);
      loadData();
    } catch (err: any) {
      setActionMsg(err.message);
    }
  };

  if (loading && !data) {
    return <div className="p-8 text-sm text-stone-600">Chargement du campus des 3 bâtiments...</div>;
  }

  if (error && !data) {
    return <div className="p-6 bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>;
  }

  if (!data) return null;

  const activeBuilding = selectedBuildingId
    ? data.buildings.find((b) => b.id === selectedBuildingId) || null
    : null;

  const displayedSpaces = data.spaces.filter((s) => {
    if (selectedBuildingId && s.buildingId !== selectedBuildingId) return false;
    if (statusFilter !== 'all' && s.hkStatus !== statusFilter) return false;
    return true;
  });

  const selectedSpace = selectedSpaceId ? data.spaces.find((s) => s.id === selectedSpaceId) : null;

  return (
    <div className="space-y-4">
      {/* Top Mode & Filter Bar */}
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewMode === '3d' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>Campus 3D</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewMode === '2d' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Vue 2D Accessible</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setViewMode('config')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'config'
                  ? 'bg-[#870B0B] text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Structure & Éditeur</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectBuildingId(null)}
            className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
              selectedBuildingId === null
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-white text-stone-700 border-stone-300'
            }`}
          >
            Tous (3)
          </button>
          {data.buildings.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelectBuildingId(b.id)}
              className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                selectedBuildingId === b.id
                  ? 'bg-[#870B0B] text-white border-[#870B0B]'
                  : 'bg-white text-stone-700 border-stone-300'
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>

      {actionMsg && (
        <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-xs text-amber-900 flex items-center justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* 3D VIEW */}
      {viewMode === '3d' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 relative bg-white border border-stone-200 overflow-hidden">
            <div ref={mountRef} className="w-full h-[460px] sm:h-[540px]" />

            {/* Thin translucent corner HUD */}
            <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm border border-stone-200 px-3 py-2 max-w-xs">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#870B0B]">
                Représentation conceptuelle des 3 bâtiments
              </p>
              <p className="text-xs text-stone-700 mt-0.5">
                {activeBuilding
                  ? `${activeBuilding.name} (${activeBuilding.code}) — ${activeBuilding.description}`
                  : 'Cliquez sur un bâtiment en 3D pour isoler ses niveaux et unités.'}
              </p>
            </div>

            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetCamera}
                className="bg-white/90 backdrop-blur-sm border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser</span>
              </button>
            </div>

            {/* Collapsible bottom dock */}
            <div className="absolute bottom-3 left-3 right-3 flex justify-center pointer-events-none">
              <div className="bg-white/92 backdrop-blur-sm border border-stone-200 px-3 py-2 pointer-events-auto max-w-2xl w-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
                    Synthèse campus ({data.buildings.length} bâtiments)
                  </span>
                  <button
                    type="button"
                    onClick={() => setDockOpen((v) => !v)}
                    className="text-[11px] font-semibold text-[#870B0B] cursor-pointer"
                  >
                    {dockOpen ? 'Réduire' : 'Déplier'}
                  </button>
                </div>
                {dockOpen && (
                  <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-stone-200">
                    {data.buildings.map((b) => {
                      const st = buildingStats.get(b.id) || { rooms: 0, occ: 0, ready: 0, dirty: 0, oos: 0 };
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onSelectBuildingId(b.id)}
                          className={`text-left p-2 border transition-colors cursor-pointer ${
                            selectedBuildingId === b.id
                              ? 'border-[#870B0B] bg-[#FAF8F5]'
                              : 'border-stone-200 bg-white hover:bg-stone-50'
                          }`}
                        >
                          <div className="text-xs font-bold text-stone-900">{b.name}</div>
                          <div className="text-[11px] text-stone-600 tabular-nums mt-0.5">
                            {st.occ}/{st.rooms} occ. · {st.ready} prêtes
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Building Inspector */}
          <div className="xl:col-span-4 bg-white border border-stone-200 p-4 flex flex-col max-h-[540px]">
            <div className="pb-3 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-stone-900">
                  {activeBuilding ? activeBuilding.name : 'Unités & espaces (ensemble)'}
                </h2>
                <p className="text-xs text-stone-500 tabular-nums">
                  {displayedSpaces.length} unité(s) affichée(s)
                </p>
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs border border-stone-300 px-2 py-1 bg-[#FAF8F5]"
              >
                <option value="all">Tous statuts</option>
                {Object.entries(HK_STATUS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-stone-100 mt-2">
              {displayedSpaces.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSpaceId(s.id)}
                  className={`w-full py-2.5 px-2 flex items-center justify-between text-left hover:bg-stone-50 cursor-pointer ${
                    selectedSpaceId === s.id ? 'bg-[#FAF8F5]' : ''
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-stone-900 font-mono-tabular">
                      {s.stableCode} · {s.name}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {data.buildings.find((b) => b.id === s.buildingId)?.name} ·{' '}
                      {data.floors.find((f) => f.id === s.floorId)?.name || 'Niveau n/d'}
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className="inline-block text-[11px] font-semibold px-2 py-0.5 text-white"
                      style={{ backgroundColor: HK_COLOR_HEX[s.hkStatus] || '#57534E' }}
                    >
                      {HK_STATUS_LABELS[s.hkStatus] || s.hkStatus}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {selectedSpace && (
              <div className="mt-3 pt-3 border-t border-stone-200 bg-[#FAF8F5] p-3 text-xs space-y-1">
                <div className="font-bold text-stone-900">
                  {selectedSpace.name} ({selectedSpace.stableCode})
                </div>
                <div className="text-stone-600">
                  Type : {selectedSpace.spaceKind} · Capacité : {selectedSpace.capacity} pers.
                </div>
                <div className="text-stone-600">
                  Occupation : <strong className="text-stone-900">{selectedSpace.occupancyStatus}</strong> · État :{' '}
                  <strong className="text-stone-900">{HK_STATUS_LABELS[selectedSpace.hkStatus]}</strong>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2D ACCESSIBLE VIEW */}
      {viewMode === '2d' && (
        <div className="space-y-4">
          {data.buildings
            .filter((b) => !selectedBuildingId || b.id === selectedBuildingId)
            .map((b) => {
              const bFloors = data.floors.filter((f) => f.buildingId === b.id);
              const bSpaces = data.spaces.filter((s) => s.buildingId === b.id);
              return (
                <div key={b.id} className="bg-white border border-stone-200 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">
                        {b.name} ({b.code})
                      </h3>
                      <p className="text-xs text-stone-600">
                        {b.description} · Responsable : {b.managerName || 'À désigner'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#870B0B] tabular-nums">
                      {bSpaces.length} espace(s) configuré(s)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {bFloors.map((fl) => {
                      const flSpaces = bSpaces.filter((s) => s.floorId === fl.id);
                      return (
                        <div key={fl.id} className="bg-[#FAF8F5] border border-stone-200 p-3">
                          <div className="flex items-center gap-2 mb-2">
                            <Layers className="w-3.5 h-3.5 text-[#870B0B]" />
                            <span className="text-xs font-bold text-stone-800">
                              {fl.name} ({fl.code})
                            </span>
                          </div>
                          {flSpaces.length === 0 ? (
                            <p className="text-xs text-stone-500">Aucun espace rattaché à ce niveau.</p>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                              {flSpaces.map((sp) => (
                                <div
                                  key={sp.id}
                                  className="bg-white border border-stone-200 p-2.5 flex flex-col justify-between gap-1"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-bold font-mono-tabular text-stone-900">
                                      {sp.stableCode}
                                    </span>
                                    <span
                                      className="w-2.5 h-2.5 shrink-0"
                                      style={{ backgroundColor: HK_COLOR_HEX[sp.hkStatus] || '#57534E' }}
                                      title={HK_STATUS_LABELS[sp.hkStatus]}
                                    />
                                  </div>
                                  <div className="text-[11px] font-medium text-stone-700 truncate">{sp.name}</div>
                                  <div className="text-[10px] text-stone-500">
                                    {HK_STATUS_LABELS[sp.hkStatus] || sp.hkStatus}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* STRUCTURE CONFIGURATOR */}
      {viewMode === 'config' && canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Edit Building */}
          <div className="bg-white border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">1. Bâtiments (paramétrage libre)</h3>
            <div className="divide-y divide-stone-100">
              {data.buildings.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-stone-900">
                      {b.name} ({b.code})
                    </div>
                    <div className="text-[11px] text-stone-500">
                      Resp. {b.managerName || 'À désigner'} · Statut : {b.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditBuilding({ id: b.id, name: b.name, managerName: b.managerName, status: b.status })
                    }
                    className="px-2.5 py-1 text-xs font-semibold border border-stone-300 hover:bg-stone-50 cursor-pointer"
                  >
                    Modifier
                  </button>
                </div>
              ))}
            </div>
            {editBuilding && (
              <form onSubmit={handleSaveBuilding} className="p-3 bg-[#FAF8F5] border border-stone-200 space-y-2">
                <p className="text-xs font-bold text-stone-900">Modifier le bâtiment</p>
                <input
                  value={editBuilding.name}
                  onChange={(e) => setEditBuilding({ ...editBuilding, name: e.target.value })}
                  placeholder="Nom"
                  className="w-full text-xs border border-stone-300 bg-white px-2.5 py-1.5"
                />
                <input
                  value={editBuilding.managerName}
                  onChange={(e) => setEditBuilding({ ...editBuilding, managerName: e.target.value })}
                  placeholder="Responsable"
                  className="w-full text-xs border border-stone-300 bg-white px-2.5 py-1.5"
                />
                <select
                  value={editBuilding.status}
                  onChange={(e) => setEditBuilding({ ...editBuilding, status: e.target.value })}
                  className="w-full text-xs border border-stone-300 bg-white px-2.5 py-1.5"
                >
                  <option value="active">Actif</option>
                  <option value="partial">Exploitation partielle</option>
                  <option value="maintenance">En travaux / maintenance</option>
                  <option value="closed">Fermé</option>
                </select>
                <div className="flex gap-2">
                  <button type="submit" className="px-3 py-1.5 text-xs font-semibold bg-[#870B0B] text-white cursor-pointer">
                    Enregistrer
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditBuilding(null)}
                    className="px-3 py-1.5 text-xs border border-stone-300 bg-white cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Add Floor */}
          <div className="bg-white border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">2. Ajouter un niveau / étage</h3>
            <form onSubmit={handleCreateFloor} className="grid grid-cols-2 gap-2">
              <select
                value={newFloor.buildingId}
                onChange={(e) => setNewFloor({ ...newFloor, buildingId: e.target.value })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                {data.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                value={newFloor.code}
                onChange={(e) => setNewFloor({ ...newFloor, code: e.target.value })}
                placeholder="Code ex. R+3"
                className="text-xs border border-stone-300 px-2.5 py-1.5"
                required
              />
              <input
                value={newFloor.name}
                onChange={(e) => setNewFloor({ ...newFloor, name: e.target.value })}
                placeholder="Libellé ex. 3e Étage"
                className="text-xs border border-stone-300 px-2.5 py-1.5"
                required
              />
              <input
                type="number"
                value={newFloor.sortOrder}
                onChange={(e) => setNewFloor({ ...newFloor, sortOrder: e.target.value })}
                placeholder="Ordre"
                className="text-xs border border-stone-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="col-span-2 py-2 text-xs font-semibold bg-[#870B0B] text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Créer le niveau</span>
              </button>
            </form>
          </div>

          {/* Add Space */}
          <div className="bg-white border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">3. Ajouter une chambre ou un espace</h3>
            <form onSubmit={handleCreateSpace} className="grid grid-cols-2 gap-2">
              <input
                value={newSpace.stableCode}
                onChange={(e) => setNewSpace({ ...newSpace, stableCode: e.target.value })}
                placeholder="Code stable ex. B1-205"
                className="text-xs border border-stone-300 px-2.5 py-1.5"
                required
              />
              <input
                value={newSpace.name}
                onChange={(e) => setNewSpace({ ...newSpace, name: e.target.value })}
                placeholder="Nom ex. Chambre 205"
                className="text-xs border border-stone-300 px-2.5 py-1.5"
                required
              />
              <select
                value={newSpace.buildingId}
                onChange={(e) => setNewSpace({ ...newSpace, buildingId: e.target.value, floorId: '' })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                {data.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={newSpace.floorId}
                onChange={(e) => setNewSpace({ ...newSpace, floorId: e.target.value })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                <option value="">Niveau (optionnel)</option>
                {data.floors
                  .filter((f) => f.buildingId === Number(newSpace.buildingId))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
              <select
                value={newSpace.spaceKind}
                onChange={(e) => setNewSpace({ ...newSpace, spaceKind: e.target.value })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                <option value="room">Chambre / Suite</option>
                <option value="meeting_room">Salle de réunion / conférence</option>
                <option value="outlet">Point de vente</option>
                <option value="storage">Dépôt / Stockage</option>
                <option value="technical">Local technique</option>
              </select>
              <select
                value={newSpace.roomTypeId}
                onChange={(e) => setNewSpace({ ...newSpace, roomTypeId: e.target.value })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                <option value="">Catégorie (si chambre)</option>
                {data.roomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="col-span-2 py-2 text-xs font-semibold bg-[#870B0B] text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter l'unité</span>
              </button>
            </form>
          </div>

          {/* Move Space (with historization) */}
          <div className="bg-white border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">4. Déplacer une unité entre bâtiments (historisé)</h3>
            <form onSubmit={handleMoveSpace} className="grid grid-cols-2 gap-2">
              <select
                value={moveTarget.spaceId}
                onChange={(e) => setMoveTarget({ ...moveTarget, spaceId: e.target.value })}
                className="col-span-2 text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
                required
              >
                <option value="">Sélectionner une unité...</option>
                {data.spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.stableCode} — {s.name}
                  </option>
                ))}
              </select>
              <select
                value={moveTarget.buildingId}
                onChange={(e) => setMoveTarget({ ...moveTarget, buildingId: e.target.value, floorId: '' })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
                required
              >
                <option value="">Bâtiment cible...</option>
                {data.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={moveTarget.floorId}
                onChange={(e) => setMoveTarget({ ...moveTarget, floorId: e.target.value })}
                className="text-xs border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                <option value="">Niveau cible...</option>
                {data.floors
                  .filter((f) => f.buildingId === Number(moveTarget.buildingId))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
              <input
                value={moveTarget.reason}
                onChange={(e) => setMoveTarget({ ...moveTarget, reason: e.target.value })}
                placeholder="Motif de réaffectation"
                className="col-span-2 text-xs border border-stone-300 px-2.5 py-1.5"
                required
              />
              <button
                type="submit"
                className="col-span-2 py-2 text-xs font-semibold bg-stone-900 text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Déplacer et tracer au journal</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
