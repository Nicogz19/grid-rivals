import Phaser from 'phaser';

interface SkidSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const SKID_CAPACITY = 1400;
const SKID_WIDTH = 4;

/**
 * Tyre marks on the asphalt. Segments are appended incrementally to one
 * Graphics object; when the buffer is full the oldest half is dropped and the
 * rest is redrawn once, so cost stays bounded for any race length.
 */
export class SkidMarks {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private segments: SkidSegment[] = [];

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
  }

  setDepth(depth: number): this {
    this.graphics.setDepth(depth);
    return this;
  }

  add(x1: number, y1: number, x2: number, y2: number): void {
    const seg = { x1, y1, x2, y2 };
    this.segments.push(seg);
    if (this.segments.length > SKID_CAPACITY) {
      this.segments = this.segments.slice(this.segments.length - SKID_CAPACITY / 2);
      this.graphics.clear();
      for (const s of this.segments) this.drawSegment(s);
    } else {
      this.drawSegment(seg);
    }
  }

  private drawSegment(s: SkidSegment): void {
    this.graphics.lineStyle(SKID_WIDTH, 0x101114, 0.32).lineBetween(s.x1, s.y1, s.x2, s.y2);
  }

  destroy(): void {
    this.graphics.destroy();
  }
}

type ParticleKind = 'smoke' | 'spark' | 'dust';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const MAX_PARTICLES = 420;

/** Lightweight particle pool (tyre smoke, collision sparks, grass dust) drawn into one Graphics. */
export class Particles {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly particles: Particle[] = [];

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
  }

  setDepth(depth: number): this {
    this.graphics.setDepth(depth);
    return this;
  }

  private spawn(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  smoke(x: number, y: number, vx: number, vy: number): void {
    this.spawn({
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: vx * 0.15 + (Math.random() - 0.5) * 20,
      vy: vy * 0.15 + (Math.random() - 0.5) * 20,
      life: 0,
      maxLife: 0.7 + Math.random() * 0.4,
      size: 6 + Math.random() * 4,
    });
  }

  dust(x: number, y: number, vx: number, vy: number): void {
    this.spawn({
      kind: 'dust',
      x,
      y,
      vx: vx * 0.1 + (Math.random() - 0.5) * 30,
      vy: vy * 0.1 + (Math.random() - 0.5) * 30,
      life: 0,
      maxLife: 0.5 + Math.random() * 0.3,
      size: 5 + Math.random() * 3,
    });
  }

  sparks(x: number, y: number, strength: number): void {
    const count = Math.min(18, 4 + Math.floor(strength / 40));
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * Math.min(500, strength * 1.2);
      this.spawn({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.18 + Math.random() * 0.22,
        size: 2 + Math.random() * 1.5,
      });
    }
  }

  update(dt: number): void {
    const g = this.graphics;
    g.clear();
    let write = 0;
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damping = p.kind === 'spark' ? 0.9 : 0.96;
      p.vx *= damping;
      p.vy *= damping;
      const t = p.life / p.maxLife;
      if (p.kind === 'smoke') {
        g.fillStyle(0xd9dbe0, 0.3 * (1 - t)).fillCircle(p.x, p.y, p.size * (1 + t * 2.2));
      } else if (p.kind === 'dust') {
        g.fillStyle(0x9a8a5c, 0.35 * (1 - t)).fillCircle(p.x, p.y, p.size * (1 + t * 1.5));
      } else {
        g.lineStyle(p.size, t < 0.4 ? 0xfff2b0 : 0xffa23a, 1 - t).lineBetween(
          p.x,
          p.y,
          p.x - p.vx * 0.03,
          p.y - p.vy * 0.03,
        );
      }
      this.particles[write++] = p;
    }
    this.particles.length = write;
  }

  destroy(): void {
    this.graphics.destroy();
  }
}
