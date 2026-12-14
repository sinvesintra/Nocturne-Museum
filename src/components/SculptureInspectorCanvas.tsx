import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Artwork, RoomAesthetic } from '../types/museum';
import { createProceduralSculptureGroup } from '../three/sculpture3D';
import { hexToNumber, isLightAesthetic, mixHex } from '../utils/theme';

interface SculptureInspectorCanvasProps {
  artwork: Artwork;
  aesthetic: RoomAesthetic;
  autoRotate: boolean;
}

export const SculptureInspectorCanvas: React.FC<SculptureInspectorCanvasProps> = ({
  artwork,
  aesthetic,
  autoRotate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const w = container.clientWidth || 560;
    const h = container.clientHeight || 460;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setSize(w, h);
    const isMobile = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const isLight = isLightAesthetic(aesthetic);
    renderer.toneMappingExposure = isLight ? 0.96 : 1.12;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 50);
    camera.position.set(1.5, 1.15, 1.85);

    // Lightweight procedural studio reflections without RoomEnvironment scene overhead
    const envScene = new THREE.Scene();
    const envGeo = new THREE.BoxGeometry(8, 8, 8);
    const envMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0xd9d5cc : 0x111a33,
      side: THREE.BackSide,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    const envPanelGeo = new THREE.PlaneGeometry(5, 5);
    const envPanelMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0xf5f2eb : 0x6c88cc,
    });
    const envTop = new THREE.Mesh(envPanelGeo, envPanelMat);
    envTop.position.y = 3.9;
    envTop.rotation.x = Math.PI / 2;
    envScene.add(envTop);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(envScene, 0.04).texture;
    scene.environment = envTex;
    envGeo.dispose();
    envMat.dispose();
    envPanelGeo.dispose();
    envPanelMat.dispose();
    pmrem.dispose();

    const accentColor = artwork.accentColor || aesthetic.accentColor;
    const secondaryColor = aesthetic.secondaryAccentColor;

    const keyLight = new THREE.SpotLight(
      isLight ? 0xfff8ed : 0xf2f7ff,
      isLight ? 7.5 : 18,
      12,
      Math.PI / 4,
      0.55
    );
    keyLight.position.set(2.4, 3.2, 2.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(
      isLight ? 0xf5f2eb : hexToNumber(accentColor),
      isLight ? 2.4 : 10,
      8
    );
    rimLight.position.set(-2.2, 1.5, -1.8);
    scene.add(rimLight);

    const hemi = new THREE.HemisphereLight(
      isLight ? 0xfaf8f2 : 0xcbe0ff,
      isLight ? 0xb5b0a5 : 0x050712,
      isLight ? 0.72 : 0.7
    );
    scene.add(hemi);

    const disposables: { dispose: () => void }[] = [envTex];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Minimal museum plinth disc under the 3D artwork
    const disc = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.66, 0.72, 0.1, 36)),
      track(
        new THREE.MeshStandardMaterial({
          color: isLight
            ? 0xeeece6
            : hexToNumber(mixHex('#020308', aesthetic.floorColor, 0.65)),
          roughness: isLight ? 0.92 : 0.75,
          metalness: isLight ? 0.0 : 0.12,
          envMapIntensity: isLight ? 0.06 : 0.28,
        })
      )
    );
    disc.position.y = -0.05;
    scene.add(disc);

    const trimRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.68, 0.008, 10, 48)),
      track(
        new THREE.MeshBasicMaterial({
          color: isLight ? 0xc2beb3 : hexToNumber(secondaryColor),
          transparent: true,
          opacity: isLight ? 0.85 : 0.55,
        })
      )
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = 0.002;
    scene.add(trimRing);

    const stageRoot = new THREE.Group();
    scene.add(stageRoot);

    let animateFn: (dt: number, elapsed: number) => void = () => {};
    let cancelled = false;

    if (artwork.modelUrl) {
      const loader = new GLTFLoader();
      loader.load(
        artwork.modelUrl,
        (gltf) => {
          if (cancelled) return;
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const scale = 1.05 / maxDim;
          model.scale.setScalar(scale);
          model.position.set(
            -center.x * scale,
            -box.min.y * scale + 0.02,
            -center.z * scale
          );

          model.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              if (mesh.geometry) disposables.push(mesh.geometry);
              if (Array.isArray(mesh.material)) {
                mesh.material.forEach((m) => disposables.push(m));
              } else if (mesh.material) {
                disposables.push(mesh.material);
              }
            }
          });
          stageRoot.add(model);
        },
        undefined,
        () => {
          const proc = createProceduralSculptureGroup(
            artwork.sculpturePreset ?? 'vesica-totem',
            accentColor,
            secondaryColor,
            track
          );
          stageRoot.add(proc.root);
          animateFn = proc.animate;
        }
      );
    } else {
      const proc = createProceduralSculptureGroup(
        artwork.sculpturePreset ??
          (artwork.kind === 'installation' ? 'monolith-prism' : 'vesica-totem'),
        accentColor,
        secondaryColor,
        track
      );
      stageRoot.add(proc.root);
      animateFn = proc.animate;
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.5, 0);
    controls.minDistance = 0.9;
    controls.maxDistance = 4.2;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 560;
      const nh = container.clientHeight || 460;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;

    function tick() {
      if (cancelled) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 1.2;
      controls.update();
      animateFn(dt, clock.elapsedTime);
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(tick);
    }
    frameId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [artwork, aesthetic]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[300px] touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label={`Interactive 360° 3D inspection of ${artwork.title}`}
    />
  );
};
