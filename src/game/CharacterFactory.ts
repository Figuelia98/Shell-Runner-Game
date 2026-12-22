import * as THREE from 'three';
import type { TurtleConfig } from './types';
import type { TexturePack } from './ProceduralTextures';

export interface TurtleRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tailLeft: THREE.Mesh;
  tailRight: THREE.Mesh;
  shellShield: THREE.Mesh;
  shellRing: THREE.Mesh;
  jetpackGroup: THREE.Group;
  jetpackFlames: THREE.Mesh[];
  magnetHalo: THREE.Mesh;
  bootGlows: THREE.Mesh[];
  shadowBlob: THREE.Mesh;
  animate: (dt: number, time: number, state: {
    running: boolean;
    speedRatio: number;
    grounded: boolean;
    vy: number;
    rolling: boolean;
    shellActive: boolean;
    jetpackActive: boolean;
    magnetActive: boolean;
    sneakersActive: boolean;
    tilt: number;
    stumbleFlash: number;
  }) => void;
}

export function createTurtleRig(config: TurtleConfig, textures: TexturePack): TurtleRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.05;
  root.add(bodyPivot);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: config.skinColor,
    roughness: 0.55,
    metalness: 0.05,
    sheen: 0.35,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xdfffe6),
  });
  const maskMat = new THREE.MeshStandardMaterial({
    color: config.maskColor,
    roughness: 0.35,
    metalness: 0.1,
    emissive: config.maskColor,
    emissiveIntensity: 0.22,
  });
  const shellMat = new THREE.MeshPhysicalMaterial({
    map: textures.shell.map,
    normalMap: textures.shell.normalMap,
    roughnessMap: textures.shell.roughnessMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.08,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
  });
  const plastronMat = new THREE.MeshStandardMaterial({
    color: 0xd9b35b,
    roughness: 0.6,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2618,
    roughness: 0.7,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e6,
    roughness: 0.25,
    metalness: 0.85,
  });

  // Soft ground shadow disc (stays projected under player when jumping)
  const shadowGeo = new THREE.CircleGeometry(0.68, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
  shadowBlob.position.y = 0.03;

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.32, 6, 12), skinMat);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Yellow-gold front belly plastron
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.22), plastronMat);
  belly.position.set(0, -0.02, -0.32);
  belly.castShadow = true;
  bodyPivot.add(belly);

  // Plastron groove lines
  const grooveMat = new THREE.MeshBasicMaterial({ color: 0x806024 });
  const hLine = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.035, 0.02), grooveMat);
  hLine.position.set(0, 0.06, -0.435);
  bodyPivot.add(hLine);
  const vLine = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.6, 0.02), grooveMat);
  vLine.position.set(0, -0.02, -0.435);
  bodyPivot.add(vLine);

  // Sculpted turtle shell on back (+Z faces camera when running toward -Z)
  const shellGeo = new THREE.SphereGeometry(0.56, 16, 12);
  shellGeo.scale(0.95, 1.12, 0.64);
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.position.set(0, 0.04, 0.28);
  shell.castShadow = true;
  bodyPivot.add(shell);

  // Shell rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.075, 8, 18), plastronMat);
  rim.position.set(0, 0.02, 0.14);
  rim.scale.set(1.0, 1.16, 0.7);
  bodyPivot.add(rim);

  // Belt & initial buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.86), leatherMat);
  belt.position.set(0, -0.22, 0.02);
  bodyPivot.add(belt);
  const chestStrap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 0.88), leatherMat);
  chestStrap.position.set(0, 0.02, 0.02);
  chestStrap.rotation.z = 0.62;
  bodyPivot.add(chestStrap);
  const buckle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.06, 14),
    new THREE.MeshStandardMaterial({
      color: 0xffd24d,
      metalness: 0.7,
      roughness: 0.25,
    }),
  );
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, -0.22, -0.42);
  bodyPivot.add(buckle);

  // Signature weapons mounted on back of shell
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, 0.12, 0.64);
  bodyPivot.add(weaponGroup);

  if (config.weapon === 'katanas') {
    for (const side of [-1, 1]) {
      const sword = new THREE.Group();
      sword.rotation.z = side * 0.45;
      sword.position.x = side * 0.12;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.025), metalMat);
      blade.position.y = -0.1;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.08), new THREE.MeshStandardMaterial({ color: 0xffc83d }));
      guard.position.y = 0.42;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 8), maskMat);
      hilt.position.y = 0.6;
      sword.add(blade, guard, hilt);
      weaponGroup.add(sword);
    }
  } else if (config.weapon === 'bo') {
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 1.95, 10),
      new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.6 }),
    );
    staff.rotation.z = 0.55;
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.42, 10), maskMat);
    wrap.rotation.z = 0.55;
    weaponGroup.add(staff, wrap);
  } else if (config.weapon === 'sai') {
    for (const side of [-1, 1]) {
      const sai = new THREE.Group();
      sai.position.set(side * 0.24, -0.05, 0);
      sai.rotation.z = side * 0.35;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.04), metalMat);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), metalMat);
      cross.position.y = 0.2;
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), metalMat);
      sideL.position.set(-0.12, 0.1, 0);
      const sideR = sideL.clone();
      sideR.position.x = 0.12;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 8), maskMat);
      handle.position.y = 0.34;
      sai.add(prong, cross, sideL, sideR, handle);
      weaponGroup.add(sai);
    }
  } else {
    // Nunchucks
    for (const side of [-1, 1]) {
      const nch = new THREE.Group();
      nch.position.set(side * 0.22, 0.06, 0);
      nch.rotation.z = side * 0.25;
      const stick1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.48, 8),
        new THREE.MeshStandardMaterial({ color: 0xaa7338, roughness: 0.55 }),
      );
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.1, 8), maskMat);
      stripe.position.y = 0.16;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), metalMat);
      chain.position.y = -0.3;
      nch.add(stick1, stripe, chain);
      weaponGroup.add(nch);
    }
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.72, -0.04);
  bodyPivot.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), skinMat);
  skull.scale.set(1.06, 0.96, 1.0);
  skull.castShadow = true;
  head.add(skull);

  // Mask band around head
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.16, 18), maskMat);
  band.position.set(0, 0.05, 0);
  band.scale.set(1.06, 1, 1.01);
  head.add(band);

  // Knot at back of head
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), maskMat);
  knot.position.set(0, 0.04, 0.36);
  head.add(knot);

  // Two flowing bandana tails (animated every frame in the wind!)
  const tailGeo = new THREE.BoxGeometry(0.13, 0.04, 0.58);
  tailGeo.translate(0, 0, 0.29);
  const tailLeft = new THREE.Mesh(tailGeo, maskMat);
  tailLeft.position.set(-0.07, 0.04, 0.4);
  head.add(tailLeft);
  const tailRight = new THREE.Mesh(tailGeo, maskMat);
  tailRight.position.set(0.07, 0.04, 0.4);
  head.add(tailRight);

  // Determined white ninja eyes on front of mask (-Z side)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.04), eyeMat);
  eyeL.position.set(-0.14, 0.05, -0.36);
  eyeL.rotation.z = 0.22;
  head.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.04), eyeMat);
  eyeR.position.set(0.14, 0.05, -0.36);
  eyeR.rotation.z = -0.22;
  head.add(eyeR);

  // Limbs helper
  const makeArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.5, 0.26, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.36, 4, 8), skinMat);
    upper.position.set(0, -0.2, 0);
    upper.castShadow = true;
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 8), maskMat);
    pad.position.set(side * 0.04, -0.24, 0.03);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10), maskMat);
    wrist.position.set(0, -0.38, -0.06);
    pivot.add(upper, pad, wrist);
    return pivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  const bootGlows: THREE.Mesh[] = [];
  const bootGlowMat = new THREE.MeshBasicMaterial({
    color: 0x39e5ff,
    transparent: true,
    opacity: 0.85,
  });

  const makeLeg = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.25, -0.38, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.38, 4, 8), skinMat);
    leg.position.set(0, -0.28, 0);
    leg.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.155, 8, 8), maskMat);
    knee.position.set(0, -0.26, -0.07);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.16, 10), leatherMat);
    wrap.position.set(0, -0.5, 0);
    const bootGlow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 16), bootGlowMat);
    bootGlow.rotation.x = Math.PI / 2;
    bootGlow.position.set(0, -0.56, 0);
    bootGlow.visible = false;
    bootGlows.push(bootGlow);
    pivot.add(leg, knee, wrap, bootGlow);
    return pivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Shell Spin Energy Shield (hoverboard equivalent)
  const shieldGeo = new THREE.IcosahedronGeometry(1.18, 1);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x3dff8b,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
  });
  const shellShield = new THREE.Mesh(shieldGeo, shieldMat);
  shellShield.position.y = 0.05;
  shellShield.visible = false;
  bodyPivot.add(shellShield);

  const shellRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.065, 8, 28),
    new THREE.MeshBasicMaterial({
      color: config.maskColor,
      transparent: true,
      opacity: 0.85,
    }),
  );
  shellRing.rotation.x = Math.PI / 2;
  shellRing.position.y = -0.1;
  shellRing.visible = false;
  bodyPivot.add(shellRing);

  // Ooze Glider Jetpack
  const jetpackGroup = new THREE.Group();
  jetpackGroup.position.set(0, 0.15, 0.58);
  jetpackGroup.visible = false;
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0x2dff82,
    emissive: 0x16b855,
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.3,
  });
  const jetpackFlames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.78, 10), tankMat);
    tank.position.x = side * 0.28;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 10), metalMat);
    cap.position.set(side * 0.28, 0.38, 0);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.95, 8),
      new THREE.MeshBasicMaterial({ color: 0x7eff9a, transparent: true, opacity: 0.9 }),
    );
    flame.rotation.x = Math.PI;
    flame.position.set(side * 0.28, -0.78, 0);
    jetpackFlames.push(flame);
    jetpackGroup.add(tank, cap, flame);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.45), metalMat);
  wing.position.set(0, 0.34, 0.06);
  jetpackGroup.add(wing);
  bodyPivot.add(jetpackGroup);

  // Magnet Halo indicator
  const magnetHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.05, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xff5e7d, transparent: true, opacity: 0.75 }),
  );
  magnetHalo.rotation.x = Math.PI / 2;
  magnetHalo.position.y = 0.2;
  magnetHalo.visible = false;
  bodyPivot.add(magnetHalo);

  let runPhase = 0;

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tailLeft,
    tailRight,
    shellShield,
    shellRing,
    jetpackGroup,
    jetpackFlames,
    magnetHalo,
    bootGlows,
    shadowBlob,
    animate(dt, time, state) {
      // Stumble flash flicker
      if (state.stumbleFlash > 0) {
        bodyPivot.visible = Math.floor(time * 24) % 2 === 0;
      } else {
        bodyPivot.visible = true;
      }

      // Dynamic wind tails
      const flutterSpeed = state.running ? 14 + state.speedRatio * 10 : 5;
      tailLeft.rotation.y = Math.sin(time * flutterSpeed) * 0.32 - 0.16;
      tailLeft.rotation.x = 0.15 + Math.cos(time * flutterSpeed * 0.85) * 0.14;
      tailRight.rotation.y = Math.cos(time * flutterSpeed * 1.1) * 0.34 + 0.16;
      tailRight.rotation.x = 0.15 + Math.sin(time * flutterSpeed * 0.9) * 0.16;

      // Power-up visuals
      shellShield.visible = state.shellActive;
      shellRing.visible = state.shellActive;
      if (state.shellActive) {
        shellShield.rotation.y += dt * 5.2;
        shellShield.rotation.x += dt * 2.4;
        shellRing.rotation.z -= dt * 6.5;
        const pulse = 1 + Math.sin(time * 16) * 0.06;
        shellShield.scale.setScalar(pulse);
      }

      jetpackGroup.visible = state.jetpackActive;
      if (state.jetpackActive) {
        jetpackFlames.forEach((f, idx) => {
          f.scale.y = 0.85 + Math.sin(time * 38 + idx * 1.7) * 0.35;
        });
      }

      magnetHalo.visible = state.magnetActive;
      if (state.magnetActive) {
        magnetHalo.rotation.z += dt * 4.5;
        const s = 0.92 + Math.sin(time * 10) * 0.12;
        magnetHalo.scale.setScalar(s);
      }

      bootGlows.forEach((g) => {
        g.visible = state.sneakersActive;
        if (state.sneakersActive) {
          const s = 0.9 + Math.sin(time * 14) * 0.18;
          g.scale.setScalar(s);
        }
      });

      // Core locomotion animation
      if (!state.running) {
        // Hero idle stance on menu
        runPhase += dt * 3.0;
        bodyPivot.position.y = 1.05 + Math.sin(runPhase) * 0.04;
        bodyPivot.rotation.set(0.05, Math.sin(runPhase * 0.5) * 0.1, 0);
        bodyPivot.scale.set(1, 1, 1);
        leftArm.rotation.x = -0.35 + Math.sin(runPhase) * 0.08;
        rightArm.rotation.x = 0.35 - Math.sin(runPhase) * 0.08;
        leftLeg.rotation.x = 0.15;
        rightLeg.rotation.x = -0.15;
        head.rotation.y = Math.sin(time * 0.9) * 0.18;
        return;
      }

      head.rotation.y = 0;

      if (state.rolling) {
        // Ninja shell-tuck roll!
        bodyPivot.position.y = 0.62;
        bodyPivot.rotation.x -= dt * 16.5;
        bodyPivot.rotation.z = state.tilt * 0.4;
        bodyPivot.scale.set(0.95, 0.78, 0.95);
        leftArm.rotation.x = -1.2;
        rightArm.rotation.x = -1.2;
        leftLeg.rotation.x = 1.0;
        rightLeg.rotation.x = 1.0;
        return;
      }

      bodyPivot.scale.set(1, 1, 1);
      bodyPivot.rotation.z = state.tilt;

      if (state.jetpackActive) {
        // Flying Superman/Ninja pose
        bodyPivot.position.y = 1.05 + Math.sin(time * 6) * 0.08;
        bodyPivot.rotation.x = -0.55;
        leftArm.rotation.x = -2.4;
        rightArm.rotation.x = -2.4;
        leftLeg.rotation.x = 0.25 + Math.sin(time * 10) * 0.08;
        rightLeg.rotation.x = -0.15 - Math.sin(time * 10) * 0.08;
        return;
      }

      if (!state.grounded) {
        // Mid-air ninja leap pose
        bodyPivot.position.y = 1.05;
        bodyPivot.rotation.x = THREE.MathUtils.clamp(-state.vy * 0.025, -0.35, 0.25);
        leftArm.rotation.x = -1.35;
        rightArm.rotation.x = 0.65;
        leftLeg.rotation.x = 0.75;
        rightLeg.rotation.x = -0.55;
        return;
      }

      // Energetic sprint cycle
      const freq = 13.5 + state.speedRatio * 8.5;
      runPhase += dt * freq;
      const swing = Math.sin(runPhase);
      bodyPivot.position.y = 1.05 + Math.abs(Math.cos(runPhase)) * 0.14;
      bodyPivot.rotation.x = -0.18 - state.speedRatio * 0.1;
      leftArm.rotation.x = swing * 1.15;
      rightArm.rotation.x = -swing * 1.15;
      leftLeg.rotation.x = -swing * 1.05;
      rightLeg.rotation.x = swing * 1.05;
    },
  };
}

export interface ChaserRig {
  root: THREE.Group;
  animate: (dt: number, time: number, dangerRatio: number) => void;
}

export function createChaserRig(): ChaserRig {
  const root = new THREE.Group();

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x3b4054,
    metalness: 0.75,
    roughness: 0.28,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0x991b3a,
    roughness: 0.65,
  });
  const visorMat = new THREE.MeshBasicMaterial({
    color: 0xff2b4a,
  });

  // Armored Foot-Hunter / Cyber-Shredder bot riding a hover-sled
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.68), armorMat);
  torso.position.y = 1.55;
  torso.castShadow = true;
  root.add(torso);

  // Spiked shoulder pauldrons
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.65), armorMat);
    shoulder.position.set(side * 0.72, 2.02, 0);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 6), new THREE.MeshStandardMaterial({ color: 0xd9e1f2, metalness: 0.9, roughness: 0.2 }));
    spike.position.set(side * 0.78, 2.34, 0);
    spike.rotation.z = side * -0.4;
    root.add(shoulder, spike);
  }

  // Helmet & glowing red visor
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.56, 8), armorMat);
  head.position.set(0, 2.42, 0);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), new THREE.MeshStandardMaterial({ color: 0xe6edff, metalness: 0.85, roughness: 0.2 }));
  crest.position.set(0, 2.8, -0.15);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.08), visorMat);
  visor.position.set(0, 2.42, -0.34);
  root.add(head, crest, visor);

  // Cape fluttering behind
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.08), capeMat);
  cape.position.set(0, 1.4, 0.45);
  cape.rotation.x = 0.28;
  root.add(cape);

  // Hover-blade base with red thruster glow
  const sled = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 1.5), armorMat);
  sled.position.y = 0.55;
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.55, 16),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
  );
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.38;
  root.add(sled, glow);

  const sirenLight = new THREE.PointLight(0xff2b4a, 2.2, 8);
  sirenLight.position.set(0, 2.8, -0.6);
  root.add(sirenLight);

  return {
    root,
    animate(_dt, time, dangerRatio) {
      const bob = Math.sin(time * 9) * 0.14;
      torso.position.y = 1.55 + bob;
      head.position.y = 2.42 + bob;
      visor.position.y = 2.42 + bob;
      crest.position.y = 2.8 + bob;
      cape.rotation.x = 0.32 + Math.sin(time * 16) * 0.12;
      sirenLight.intensity = (1.5 + dangerRatio * 2.5) * (0.7 + Math.sin(time * 18) * 0.3);
      glow.scale.setScalar(0.9 + Math.sin(time * 22) * 0.12);
    },
  };
}
