import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
  active: boolean;
}

export class ParticleSystem {
  private group = new THREE.Group();
  private particles: Particle[] = [];
  private poolSize = 140;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (let i = 0; i < this.poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        gravity: 16,
        scale0: 1,
        active: false,
      });
    }
  }

  burst(
    origin: THREE.Vector3,
    count: number,
    color: number,
    options?: {
      speed?: number;
      upBias?: number;
      life?: number;
      scale?: number;
      gravity?: number;
      spread?: number;
    },
  ): void {
    const speed = options?.speed ?? 6;
    const upBias = options?.upBias ?? 3.5;
    const life = options?.life ?? 0.45;
    const scale = options?.scale ?? 1.0;
    const gravity = options?.gravity ?? 15;
    const spread = options?.spread ?? 1.0;

    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = life * (0.7 + Math.random() * 0.5);
      p.gravity = gravity;
      p.scale0 = scale * (0.7 + Math.random() * 0.65);

      p.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.5 * spread,
        origin.y + (Math.random() - 0.5) * 0.4 * spread,
        origin.z + (Math.random() - 0.5) * 0.5 * spread,
      );
      p.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.mesh.scale.setScalar(p.scale0);
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(color);
      mat.opacity = 1;
      p.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(angle) * spd;
      p.vz = Math.sin(angle) * spd;
      p.vy = upBias + Math.random() * speed * 0.7;

      spawned++;
      if (spawned >= count) break;
    }
  }

  update(dt: number, worldSpeed: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += (p.vz + worldSpeed * 0.25) * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;

      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale0 * t);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
    }
  }

  clear(): void {
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }
}
