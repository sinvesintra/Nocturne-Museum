import * as THREE from 'three';
import { CeilingRigStyle, RoomAesthetic } from '../types/museum';
import { hexToNumber, mixHex } from '../utils/theme';

export interface CeilingRigBuildResult {
  group: THREE.Group;
  pointLight: THREE.PointLight;
  baseLightIntensity: number;
  animate?: (elapsed: number) => void;
}

interface BuildCeilingRigOptions {
  style: CeilingRigStyle;
  aesthetic: RoomAesthetic;
  ceilingHeight: number;
  bayX: number;
  lightMode: boolean;
  track: <T extends { dispose: () => void }>(item: T) => T;
}

/**
 * Builds suspended 3D gallery chandeliers (Crystal, Wrought-Iron Candle, Brass Candelabra)
 * or architectural ceiling rings/halos, paired with a calibrated warm bay PointLight.
 */
export function buildCeilingRig3D({
  style,
  aesthetic,
  ceilingHeight,
  bayX,
  lightMode,
  track,
}: BuildCeilingRigOptions): CeilingRigBuildResult {
  const group = new THREE.Group();
  group.position.set(bayX, ceilingHeight, 0);

  const accentNum = hexToNumber(aesthetic.accentColor);
  const secondaryNum = hexToNumber(aesthetic.secondaryAccentColor);

  const isChandelier =
    style === 'crystal-chandelier' ||
    style === 'wrought-iron-chandelier' ||
    style === 'brass-candelabra';

  const lightColor =
    style === 'wrought-iron-chandelier'
      ? 0xffd7a1
      : isChandelier
      ? 0xfff0d6
      : lightMode
      ? 0xfff6e8
      : accentNum;

  const baseLightIntensity = lightMode ? 5.2 : isChandelier ? 20 : 18;
  const pointLight = new THREE.PointLight(lightColor, baseLightIntensity, 34, 1.32);
  pointLight.position.set(0, isChandelier ? -2.25 : -0.95, 0);
  group.add(pointLight);

  if (style === 'crystal-chandelier') {
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc9a862,
        metalness: 0.88,
        roughness: 0.24,
      })
    );
    const crystalMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xeef5ff,
        emissive: 0xffe4b8,
        emissiveIntensity: 0.22,
        metalness: 0.18,
        roughness: 0.08,
        transparent: true,
        opacity: 0.82,
      })
    );
    const bulbMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfff1d0,
      })
    );
    const flameHaloMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffd599,
        transparent: true,
        opacity: 0.35,
      })
    );

    // Ceiling medallion rosette & hanging chain
    const rosette = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.42, 0.26, 0.09, 20)),
      brassMat
    );
    rosette.position.y = -0.045;
    group.add(rosette);

    const chainRod = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.025, 0.025, 1.42, 10)),
      brassMat
    );
    chainRod.position.y = -0.75;
    group.add(chainRod);

    const centralFinial = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.14, 1)),
      crystalMat
    );
    centralFinial.scale.set(0.7, 1.5, 0.7);
    centralFinial.position.y = -2.18;
    group.add(centralFinial);

    // Shared geometries for tiers
    const armGeo = track(new THREE.BoxGeometry(0.9, 0.028, 0.028));
    const cupGeo = track(new THREE.CylinderGeometry(0.075, 0.045, 0.04, 10));
    const candleGeo = track(new THREE.CylinderGeometry(0.022, 0.024, 0.14, 8));
    const bulbGeo = track(new THREE.SphereGeometry(0.036, 10, 10));
    const prismGeo = track(new THREE.OctahedronGeometry(0.052, 0));

    // Lower tier: 8 crystal candle arms
    const lowerY = -1.78;
    const lowerRadius = 0.92;
    const lowerRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(lowerRadius, 0.018, 8, 32)),
      brassMat
    );
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = lowerY;
    group.add(lowerRing);

    const bulbs: THREE.Mesh[] = [];

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const armPivot = new THREE.Group();
      armPivot.rotation.y = ang;

      const spoke = new THREE.Mesh(armGeo, brassMat);
      spoke.position.set(lowerRadius / 2, lowerY + 0.06, 0);
      spoke.rotation.z = -0.14;
      armPivot.add(spoke);

      const cup = new THREE.Mesh(cupGeo, crystalMat);
      cup.position.set(lowerRadius, lowerY + 0.02, 0);
      armPivot.add(cup);

      const candle = new THREE.Mesh(candleGeo, crystalMat);
      candle.position.set(lowerRadius, lowerY + 0.1, 0);
      armPivot.add(candle);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lowerRadius, lowerY + 0.2, 0);
      armPivot.add(bulb);
      bulbs.push(bulb);

      const halo = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 8, 8)), flameHaloMat);
      halo.position.copy(bulb.position);
      armPivot.add(halo);

      const prism = new THREE.Mesh(prismGeo, crystalMat);
      prism.scale.set(0.65, 1.9, 0.65);
      prism.position.set(lowerRadius * 0.88, lowerY - 0.12, 0);
      armPivot.add(prism);

      group.add(armPivot);
    }

    // Upper tier: 4 inner arms
    const upperY = -1.34;
    const upperRadius = 0.48;
    const upperRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(upperRadius, 0.014, 8, 24)),
      brassMat
    );
    upperRing.rotation.x = Math.PI / 2;
    upperRing.position.y = upperY;
    group.add(upperRing);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const armPivot = new THREE.Group();
      armPivot.rotation.y = ang;

      const candle = new THREE.Mesh(candleGeo, crystalMat);
      candle.position.set(upperRadius, upperY + 0.08, 0);
      armPivot.add(candle);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(upperRadius, upperY + 0.18, 0);
      armPivot.add(bulb);

      const prism = new THREE.Mesh(prismGeo, crystalMat);
      prism.scale.set(0.6, 1.65, 0.6);
      prism.position.set(upperRadius * 0.88, upperY - 0.1, 0);
      armPivot.add(prism);

      group.add(armPivot);
    }

    return {
      group,
      pointLight,
      baseLightIntensity,
      animate: (elapsed) => {
        centralFinial.rotation.y = elapsed * 0.22;
      },
    };
  }

  if (style === 'wrought-iron-chandelier') {
    const ironMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1b1d22,
        metalness: 0.72,
        roughness: 0.48,
      })
    );
    const waxMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xeae2cf,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    const flameMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffc670,
      })
    );

    const boss = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.24, 0.08, 12)),
      ironMat
    );
    boss.position.y = -0.04;
    group.add(boss);

    const wheelY = -1.78;
    const wheelRadius = 1.02;
    const wheel = new THREE.Mesh(
      track(new THREE.TorusGeometry(wheelRadius, 0.042, 10, 32)),
      ironMat
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.position.y = wheelY;
    group.add(wheel);

    // 4 diagonal suspension chains
    const chainGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 1.98, 6));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const chain = new THREE.Mesh(chainGeo, ironMat);
      const midX = Math.cos(ang) * (wheelRadius * 0.48);
      const midZ = Math.sin(ang) * (wheelRadius * 0.48);
      chain.position.set(midX, wheelY / 2, midZ);
      chain.lookAt(
        new THREE.Vector3(
          bayX + Math.cos(ang) * wheelRadius,
          ceilingHeight + wheelY,
          Math.sin(ang) * wheelRadius
        )
      );
      chain.rotateX(Math.PI / 2);
      group.add(chain);
    }

    const plateGeo = track(new THREE.CylinderGeometry(0.08, 0.055, 0.025, 10));
    const taperGeo = track(new THREE.CylinderGeometry(0.026, 0.03, 0.2, 8));
    const flameGeo = track(new THREE.ConeGeometry(0.026, 0.085, 8));
    const flames: THREE.Mesh[] = [];

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const px = Math.cos(ang) * wheelRadius;
      const pz = Math.sin(ang) * wheelRadius;

      const plate = new THREE.Mesh(plateGeo, ironMat);
      plate.position.set(px, wheelY + 0.045, pz);
      group.add(plate);

      const taper = new THREE.Mesh(taperGeo, waxMat);
      taper.position.set(px, wheelY + 0.155, pz);
      group.add(taper);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(px, wheelY + 0.295, pz);
      group.add(flame);
      flames.push(flame);
    }

    return {
      group,
      pointLight,
      baseLightIntensity,
      animate: (elapsed) => {
        flames.forEach((f, idx) => {
          const s = 0.92 + Math.sin(elapsed * 4.5 + idx * 1.3) * 0.1;
          f.scale.set(1, s, 1);
        });
      },
    };
  }

  if (style === 'brass-candelabra') {
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xb89352,
        metalness: 0.86,
        roughness: 0.25,
      })
    );
    const globeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfff8eb,
        emissive: 0xffe8c2,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.05,
      })
    );

    const canopy = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20)),
      brassMat
    );
    canopy.position.y = -0.03;
    group.add(canopy);

    const stem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.024, 0.024, 1.85, 10)),
      brassMat
    );
    stem.position.y = -0.95;
    group.add(stem);

    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.88, 0.02, 10, 36)),
      brassMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.62;
    group.add(ring);

    const globeGeo = track(new THREE.SphereGeometry(0.095, 14, 14));
    const spokeGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 1.76, 8));

    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(spokeGeo, brassMat);
      spoke.position.y = -1.62;
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.y = (i / 3) * Math.PI;
      group.add(spoke);
    }

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const globe = new THREE.Mesh(globeGeo, globeMat);
      globe.position.set(Math.cos(ang) * 0.88, -1.52, Math.sin(ang) * 0.88);
      group.add(globe);
    }

    return { group, pointLight, baseLightIntensity };
  }

  if (style === 'oculus-ring' || style === 'suspended-halos') {
    const ringRadius = style === 'suspended-halos' ? 2.2 : 1.9;
    const ringY = style === 'suspended-halos' ? -1.15 : -0.06;
    const haloRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(ringRadius, 0.032, 12, 48)),
      track(
        new THREE.MeshBasicMaterial({
          color: lightMode ? 0xbcb7ad : accentNum,
        })
      )
    );
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = ringY;
    group.add(haloRing);
    return { group, pointLight, baseLightIntensity };
  }

  // Fallback 'track-beams'
  const beamBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(6.8, 0.06, 0.16)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0x2c2e33 : secondaryNum,
        emissive: lightMode ? 0x000000 : accentNum,
        emissiveIntensity: lightMode ? 0 : 0.72,
        roughness: 0.6,
      })
    )
  );
  beamBar.position.y = -0.12;
  group.add(beamBar);

  return { group, pointLight, baseLightIntensity };
}

export function getChandelierAmbientTint(aesthetic: RoomAesthetic): number {
  return hexToNumber(mixHex(aesthetic.accentColor, '#FFF1D8', 0.45));
}
