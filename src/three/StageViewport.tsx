import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { buildActiveNetInstance, type ActiveNetInstance } from './netBuilder';
import { buildClassroomEnvironment } from './classroomScene';
import type { NetDefinition, XrSessionMode } from '../types/solids';

export interface StageViewportHandle {
  resetView: () => void;
  enterXR: (mode: 'immersive-vr' | 'immersive-ar') => Promise<void>;
  exitXR: () => Promise<void>;
}

interface StageViewportProps {
  net: NetDefinition;
  foldProgress: number;
  stageScale: number;
  autoRotate: boolean;
  canFold: boolean;
  diagnosticActive: boolean;
  onManualFoldChange: (nextT: number) => void;
  onXrSupportChange?: (support: { vr: boolean; ar: boolean }) => void;
  onXrModeChange?: (mode: XrSessionMode) => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(2.35, 3.35, 4.35);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0.48, 0);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Create a tactile, kid-friendly 3D draggable fold handle floating gently near the front-right of the stage.
 */
function createFoldHandleMesh(): THREE.Group {
  const handle = new THREE.Group();
  handle.name = 'fold-handle';

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.2,
      roughness: 0.3,
      metalness: 0.15,
    })
  );
  handle.add(sphere);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.025, 10, 24),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.4,
      metalness: 0.1,
    })
  );
  ring.rotation.x = Math.PI / 2;
  handle.add(ring);

  // Up and down cone arrows indicating vertical drag
  const arrowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35 });
  const upArrow = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 12), arrowMat);
  upArrow.position.y = 0.27;
  const downArrow = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 12), arrowMat);
  downArrow.rotation.x = Math.PI;
  downArrow.position.y = -0.27;
  handle.add(upArrow, downArrow);

  handle.position.set(1.95, 0.55, 0.9);
  return handle;
}

export const StageViewport = forwardRef<StageViewportHandle, StageViewportProps>(
  function StageViewport(
    {
      net,
      foldProgress,
      stageScale,
      autoRotate,
      canFold,
      diagnosticActive,
      onManualFoldChange,
      onXrSupportChange,
      onXrModeChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    // Mutable refs so React prop updates NEVER tear down WebGLRenderer
    const foldProgressRef = useRef(foldProgress);
    const stageScaleRef = useRef(stageScale);
    const autoRotateRef = useRef(autoRotate);
    const canFoldRef = useRef(canFold);
    const diagnosticActiveRef = useRef(diagnosticActive);
    const onManualFoldRef = useRef(onManualFoldChange);
    const onXrSupportRef = useRef(onXrSupportChange);
    const onXrModeRef = useRef(onXrModeChange);

    foldProgressRef.current = foldProgress;
    stageScaleRef.current = stageScale;
    autoRotateRef.current = autoRotate;
    canFoldRef.current = canFold;
    diagnosticActiveRef.current = diagnosticActive;
    onManualFoldRef.current = onManualFoldChange;
    onXrSupportRef.current = onXrSupportChange;
    onXrModeRef.current = onXrModeChange;

    // Scene handles stored in ref for imperative net swaps & XR actions
    const engineRef = useRef<{
      swapNet: (nextNet: NetDefinition) => void;
      requestRender: () => void;
      resetView: () => void;
      enterXR: (mode: 'immersive-vr' | 'immersive-ar') => Promise<void>;
      exitXR: () => Promise<void>;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      resetView: () => engineRef.current?.resetView(),
      enterXR: async (mode) => {
        if (engineRef.current) {
          await engineRef.current.enterXR(mode);
        }
      },
      exitXR: async () => {
        if (engineRef.current) {
          await engineRef.current.exitXR();
        }
      },
    }));

    // Mount WebGLRenderer + Scene ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        44,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.05,
        100
      );
      camera.position.copy(DEFAULT_CAM_POS);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      // Prompt explicitly forbids expensive real-time shadow maps for solid 60 FPS across Desktop & Quest 3
      renderer.shadowMap.enabled = false;
      renderer.xr.enabled = true;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      // Studio environment reflections via RoomEnvironment (zero external HDR files)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.28;
      pmremGenerator.dispose();

      // Balanced vivid warm/cool studio lighting (rich saturated colors in Desktop, VR & AR)
      const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0xfff7ed, 0.88);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
      keyLight.position.set(5, 9, 6);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.42);
      fillLight.position.set(-6, 5, -4);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffffff, 0.25);
      rimLight.position.set(0, 6, -8);
      scene.add(rimLight);

      // Anchor root that repositions cleanly in XR tabletop space vs Desktop
      const worldAnchor = new THREE.Group();
      worldAnchor.name = 'world-anchor';
      scene.add(worldAnchor);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const classroom = buildClassroomEnvironment(maxAniso);
      worldAnchor.add(classroom.deskGroup);
      worldAnchor.add(classroom.roomGroup);
      worldAnchor.add(classroom.arTabletopMat);
      classroom.applyMode('desktop', scene);

      // Central 3D stage group — ONLY this group scales on Zoom (+)/(-)
      const netStageGroup = new THREE.Group();
      netStageGroup.name = 'net-stage-group';
      netStageGroup.position.set(0, 0.015, 0);
      worldAnchor.add(netStageGroup);

      // 3D draggable fold handle
      const foldHandle = createFoldHandleMesh();
      worldAnchor.add(foldHandle);

      // OrbitControls for Desktop/Tablet
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(DEFAULT_CAM_TARGET);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 2.0;
      controls.maxDistance = 12.5;
      controls.maxPolarAngle = Math.PI * 0.495; // Keep above desk surface
      controls.enablePan = true;
      controls.update();

      // Active net instance (only 1 active solid/net instantiated at a time!)
      let activeNet: ActiveNetInstance | null = null;
      let activeNetId = '';
      let activeNetIsValid = net.isValid;
      let currentScale = stageScaleRef.current;
      let currentRotationY = 0;
      let activeSession: XRSession | null = null;
      let currentXrMode: XrSessionMode = 'desktop';

      const startTimeMs = performance.now();
      let lastFrameMs = startTimeMs;
      const getElapsedSec = () => (performance.now() - startTimeMs) / 1000;
      const getDeltaSec = () => {
        const now = performance.now();
        const dt = Math.min((now - lastFrameMs) / 1000, 0.05);
        lastFrameMs = now;
        return dt;
      };

      function swapNet(nextNet: NetDefinition) {
        if (activeNet && activeNetId === nextNet.id) {
          requestRender();
          return;
        }
        if (activeNet) {
          netStageGroup.remove(activeNet.group);
          activeNet.dispose();
          activeNet = null;
        }
        activeNetId = nextNet.id;
        activeNetIsValid = nextNet.isValid;
        activeNet = buildActiveNetInstance(nextNet);
        activeNet.setFoldProgress(foldProgressRef.current);
        activeNet.setDiagnosticState(diagnosticActiveRef.current, getElapsedSec());
        netStageGroup.add(activeNet.group);
        requestRender();
      }

      // ============================================================
      // WEBXR CONTROLLERS & HAND TRACKING (QUEST 3 VR & MR)
      // ============================================================
      const controllerModelFactory = new XRControllerModelFactory();
      const handModelFactory = new XRHandModelFactory();

      interface XrGrabState {
        grabbing: boolean;
        startY: number;
        startFold: number;
      }
      const xrGrabs: XrGrabState[] = [
        { grabbing: false, startY: 0, startFold: 0 },
        { grabbing: false, startY: 0, startFold: 0 },
      ];
      const controllers: THREE.XRTargetRaySpace[] = [];
      const hands: THREE.XRHandSpace[] = [];
      const rayLineGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -2.5),
      ]);
      const rayLineMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });

      for (let i = 0; i < 2; i++) {
        const controller = renderer.xr.getController(i);
        const line = new THREE.Line(rayLineGeom, rayLineMat);
        line.name = `xr-ray-${i}`;
        controller.add(line);

        controller.addEventListener('selectstart', () => {
          if (!canFoldRef.current) return;
          xrGrabs[i].grabbing = true;
          xrGrabs[i].startY = controller.position.y;
          xrGrabs[i].startFold = foldProgressRef.current;
        });
        controller.addEventListener('selectend', () => {
          xrGrabs[i].grabbing = false;
        });
        scene.add(controller);
        controllers.push(controller);

        const grip = renderer.xr.getControllerGrip(i);
        grip.add(controllerModelFactory.createControllerModel(grip));
        scene.add(grip);

        const hand = renderer.xr.getHand(i);
        hand.add(handModelFactory.createHandModel(hand, 'mesh'));
        scene.add(hand);
        hands.push(hand);
      }

      // Check WebXR capabilities
      if (typeof navigator !== 'undefined' && navigator.xr) {
        Promise.all([
          navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
          navigator.xr.isSessionSupported('immersive-ar').catch(() => false),
        ]).then(([vr, ar]) => {
          onXrSupportRef.current?.({ vr, ar });
        });
      } else {
        onXrSupportRef.current?.({ vr: false, ar: false });
      }

      // ============================================================
      // POINTER INTERACTION: FOLD HANDLE + DIRECT VERTICAL NET DRAG
      // ============================================================
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let draggingFold = false;
      let pendingFlapDrag = false;
      let dragStartClientX = 0;
      let dragStartClientY = 0;
      let dragStartFold = 0;

      function updatePointerNdc(e: PointerEvent) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }

      function onPointerDown(e: PointerEvent) {
        if (e.button !== 0 || !canFoldRef.current || !activeNet) return;
        updatePointerNdc(e);
        raycaster.setFromCamera(pointerNdc, camera);

        // First check the dedicated 3D fold handle
        const handleHits = raycaster.intersectObject(foldHandle, true);
        if (handleHits.length > 0) {
          draggingFold = true;
          pendingFlapDrag = false;
          dragStartClientX = e.clientX;
          dragStartClientY = e.clientY;
          dragStartFold = foldProgressRef.current;
          controls.enabled = false;
          renderer.domElement.style.cursor = 'ns-resize';
          return;
        }

        // Direct vertical drag on movable net flaps (without blocking horizontal orbiting)
        const flapHits = raycaster.intersectObjects(activeNet.draggableMeshes, false);
        if (flapHits.length > 0) {
          pendingFlapDrag = true;
          dragStartClientX = e.clientX;
          dragStartClientY = e.clientY;
          dragStartFold = foldProgressRef.current;
        }
      }

      function onPointerMove(e: PointerEvent) {
        if (pendingFlapDrag && !draggingFold) {
          const dx = Math.abs(e.clientX - dragStartClientX);
          const dy = Math.abs(e.clientY - dragStartClientY);
          if (dx > 6 || dy > 6) {
            if (dy >= dx * 1.25) {
              draggingFold = true;
              pendingFlapDrag = false;
              controls.enabled = false;
              renderer.domElement.style.cursor = 'ns-resize';
            } else {
              pendingFlapDrag = false;
            }
          }
        }

        if (draggingFold) {
          const dy = dragStartClientY - e.clientY; // Drag up -> fold toward 1
          const nextT = Math.max(0, Math.min(1, dragStartFold + dy / 220));
          onManualFoldRef.current(nextT);
          return;
        }

        // Light hover cursor affordance on fold handle
        if (canFoldRef.current && !isSoftwareGl) {
          updatePointerNdc(e);
          raycaster.setFromCamera(pointerNdc, camera);
          const hit = raycaster.intersectObject(foldHandle, true).length > 0;
          renderer.domElement.style.cursor = hit ? 'ns-resize' : 'grab';
        }
      }

      function onPointerUp() {
        pendingFlapDrag = false;
        if (draggingFold) {
          draggingFold = false;
          controls.enabled = true;
          renderer.domElement.style.cursor = 'grab';
        }
      }

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      // Context loss safety
      const onContextLost = (ev: Event) => {
        ev.preventDefault();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      // ============================================================
      // RENDER LOOP (ON-DEMAND + SOFTWARE WEBGL SAFE + XR LOOP)
      // ============================================================
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const _thumbPos = new THREE.Vector3();
      const _indexPos = new THREE.Vector3();

      function updateSceneFrame(dt: number, elapsed: number): boolean {
        let keepAnimating = false;

        // Smooth scale damping ONLY on netStageGroup (HUD never scales!)
        const targetScale = stageScaleRef.current;
        if (Math.abs(currentScale - targetScale) > 0.002) {
          currentScale = isSoftwareGl
            ? targetScale
            : THREE.MathUtils.damp(currentScale, targetScale, 10, dt);
          netStageGroup.scale.setScalar(currentScale);
          keepAnimating = true;
        } else if (netStageGroup.scale.x !== targetScale) {
          currentScale = targetScale;
          netStageGroup.scale.setScalar(currentScale);
        }

        // Optional gentle turntable rotation
        if (autoRotateRef.current) {
          currentRotationY += dt * 0.55;
          netStageGroup.rotation.y = currentRotationY;
          keepAnimating = true;
        }

        // Position fold handle cleanly according to current fold progress & visibility
        foldHandle.visible = canFoldRef.current;
        if (foldHandle.visible) {
          foldHandle.position.y = 0.28 + foldProgressRef.current * 1.15;
        }

        // Update active net fold & diagnostic highlight state
        if (activeNet) {
          activeNet.setFoldProgress(foldProgressRef.current);
          activeNet.setDiagnosticState(diagnosticActiveRef.current, elapsed);
          if (diagnosticActiveRef.current && !activeNetIsValid && !isSoftwareGl) {
            keepAnimating = true;
          }
        }

        // WebXR controller & hand pinch drag updates
        if (renderer.xr.isPresenting && canFoldRef.current) {
          for (let i = 0; i < 2; i++) {
            if (xrGrabs[i].grabbing) {
              const deltaY = controllers[i].position.y - xrGrabs[i].startY;
              const nextT = Math.max(0, Math.min(1, xrGrabs[i].startFold + deltaY * 2.8));
              onManualFoldRef.current(nextT);
            }

            // Hand tracking pinch gesture check
            const hand = hands[i] as unknown as {
              joints?: Record<string, THREE.Object3D | undefined>;
            };
            const thumbTip = hand.joints?.['thumb-tip'];
            const indexTip = hand.joints?.['index-finger-tip'];
            if (thumbTip && indexTip && thumbTip.visible && indexTip.visible) {
              thumbTip.getWorldPosition(_thumbPos);
              indexTip.getWorldPosition(_indexPos);
              const pinchDist = _thumbPos.distanceTo(_indexPos);
              if (pinchDist < 0.026) {
                if (!xrGrabs[i].grabbing) {
                  xrGrabs[i].grabbing = true;
                  xrGrabs[i].startY = _indexPos.y;
                  xrGrabs[i].startFold = foldProgressRef.current;
                } else {
                  const deltaY = _indexPos.y - xrGrabs[i].startY;
                  const nextT = Math.max(0, Math.min(1, xrGrabs[i].startFold + deltaY * 3.0));
                  onManualFoldRef.current(nextT);
                }
              }
            }
          }
        }

        if (!renderer.xr.isPresenting && controls.enableDamping) {
          const moved = controls.update();
          if (moved) keepAnimating = true;
        }

        return keepAnimating;
      }

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      }

      function requestRender() {
        if (disposed || renderer.xr.isPresenting) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const dt = getDeltaSec();
          const elapsed = getElapsedSec();
          const keepAnimating = updateSceneFrame(dt, elapsed);
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (!disposed && (renderDirty || keepAnimating)) {
              requestRender();
            }
          };

          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('change', requestRender);

      function resetView() {
        currentRotationY = 0;
        netStageGroup.rotation.y = 0;
        camera.position.copy(DEFAULT_CAM_POS);
        controls.target.copy(DEFAULT_CAM_TARGET);
        controls.update();
        requestRender();
      }

      async function enterXR(mode: 'immersive-vr' | 'immersive-ar') {
        if (!navigator.xr) return;
        if (activeSession) {
          await activeSession.end();
        }
        const sessionInit: XRSessionInit = {
          optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'dom-overlay'],
          domOverlay: { root: document.body },
        } as XRSessionInit;

        const session = await navigator.xr.requestSession(mode, sessionInit);
        activeSession = session;
        currentXrMode = mode;

        // Position tabletop cleanly in front of user in Quest 3 MR / VR
        worldAnchor.position.set(0, 0.82, -0.68);
        worldAnchor.scale.setScalar(0.22);
        classroom.applyMode(mode, scene);
        onXrModeRef.current?.(mode);

        session.addEventListener('end', () => {
          activeSession = null;
          currentXrMode = 'desktop';
          renderer.setAnimationLoop(null);
          worldAnchor.position.set(0, 0, 0);
          worldAnchor.scale.setScalar(1);
          classroom.applyMode('desktop', scene);
          onXrModeRef.current?.('desktop');
          requestRender();
        });

        await renderer.xr.setSession(session);
        renderer.setAnimationLoop(() => {
          const dt = getDeltaSec();
          const elapsed = getElapsedSec();
          updateSceneFrame(dt, elapsed);
          renderer.render(scene, camera);
        });
      }

      async function exitXR() {
        if (activeSession) {
          await activeSession.end();
        }
      }

      const handleResize = () => {
        if (!container || renderer.xr.isPresenting) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      engineRef.current = {
        swapNet,
        requestRender,
        resetView,
        enterXR,
        exitXR,
      };

      // Instantiate initial net
      swapNet(net);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();

      void currentXrMode;

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        renderer.setAnimationLoop(null);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        controls.dispose();
        if (activeNet) {
          activeNet.dispose();
        }
        classroom.dispose();
        envTarget.dispose();
        rayLineGeom.dispose();
        rayLineMat.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Swap active net cleanly whenever net.id changes
    useEffect(() => {
      engineRef.current?.swapNet(net);
    }, [net]);

    // Trigger on-demand render whenever fold, scale, autoRotate, canFold, or diagnosticActive updates
    useEffect(() => {
      engineRef.current?.requestRender();
    }, [foldProgress, stageScale, autoRotate, canFold, diagnosticActive]);

    return (
      <div
        ref={mountRef}
        data-testid="stage-viewport"
        data-net-id={net.id}
        data-fold-progress={Math.round(foldProgress * 100)}
        data-stage-scale={stageScale.toFixed(2)}
        className="w-full h-full relative overflow-hidden select-none"
      />
    );
  }
);
