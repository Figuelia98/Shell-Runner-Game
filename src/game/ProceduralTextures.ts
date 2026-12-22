import * as THREE from 'three';
import type { TrainSkin } from './maps/MapDefs';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  return [c, ctx];
}

function tex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

/** A colour map plus the normal and roughness maps derived from it. */
export interface PbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Builds a normal map (Sobel on the luminance) and a roughness map from a
 * colour canvas, so the painted textures react to light like real surfaces.
 */
function pbr(c: HTMLCanvasElement, rx: number, ry: number, rough = 0.6, strength = 2.2): PbrSet {
  const w = c.width;
  const h = c.height;
  const px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
  }
  const at = (x: number, y: number) =>
    lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];

  const [nc, nctx] = makeCanvas(w, h);
  const nimg = nctx.createImageData(w, h);
  const [rc, rctx] = makeCanvas(w, h);
  const rimg = rctx.createImageData(w, h);
  const nd = nimg.data;
  const rd = rimg.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * inv;
      const ny = dy * inv;
      const nz = inv;
      const o = (y * w + x) * 4;
      nd[o] = (nx * 0.5 + 0.5) * 255;
      nd[o + 1] = (ny * 0.5 + 0.5) * 255;
      nd[o + 2] = (nz * 0.5 + 0.5) * 255;
      nd[o + 3] = 255;

      const r = Math.min(1, Math.max(0.05, rough - (lum[y * w + x] - 0.5) * 0.3 + (Math.random() - 0.5) * 0.14));
      rd[o] = rd[o + 1] = rd[o + 2] = r * 255;
      rd[o + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  return {
    map: tex(c, rx, ry, true),
    normalMap: tex(nc, rx, ry, false),
    roughnessMap: tex(rc, rx, ry, false),
  };
}

export interface TexturePack {
  rail: PbrSet; // subway/rail track bed
  tile: PbrSet; // subway tile wall with graffiti
  deck: PbrSet; // bridge deck
  steel: PbrSet; // painted steel truss
  wet: PbrSet; // wet harbor concrete
  water: PbrSet; // dark water
  facade: PbrSet; // skyscraper windows
  asphalt: PbrSet; // road with lane dashes
  stone: PbrSet; // park stone walls
  path: PbrSet; // park paving
  concrete: PbrSet; // construction floor
  scaffold: PbrSet; // orange scaffold
  brick: PbrSet; // brick stacks
  hazard: PbrSet; // yellow/black hazard stripes
  wood: PbrSet; // planks
  shell: PbrSet; // turtle shell scutes
  trains: Record<TrainSkin, PbrSet>;
  dispose(): void;
}

export function createTexturePack(): TexturePack {
  const all: PbrSet[] = [];
  const keep = (s: PbrSet) => {
    all.push(s);
    return s;
  };

  // Rail track bed
  const [stC, stCtx] = makeCanvas(512, 512);
  stCtx.fillStyle = '#252936';
  stCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const v = 28 + Math.floor(Math.random() * 28);
    stCtx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
    stCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const laneCenters = [88, 256, 424];
  for (let y = 0; y < 512; y += 36) {
    for (const cx of laneCenters) {
      stCtx.fillStyle = '#3b2c22';
      stCtx.fillRect(cx - 58, y + 6, 116, 16);
      stCtx.fillStyle = '#2a1f18';
      stCtx.fillRect(cx - 58, y + 20, 116, 4);
    }
  }
  for (const cx of laneCenters) {
    for (const offset of [-38, 38]) {
      stCtx.fillStyle = '#181b24';
      stCtx.fillRect(cx + offset - 5, 0, 12, 512);
      stCtx.fillStyle = '#9aa6bf';
      stCtx.fillRect(cx + offset - 2, 0, 5, 512);
      stCtx.fillStyle = '#dce6ff';
      stCtx.fillRect(cx + offset - 1, 0, 2, 512);
    }
  }
  stCtx.fillStyle = '#f2b824';
  stCtx.fillRect(0, 0, 12, 512);
  stCtx.fillRect(500, 0, 12, 512);
  const rail = keep(pbr(stC, 1, 2, 0.8));

  // Subway tile wall with graffiti
  const [wallC, wallCtx] = makeCanvas(512, 256);
  wallCtx.fillStyle = '#2a2f3d';
  wallCtx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 24) {
    const off = (y / 24) % 2 === 0 ? 0 : 24;
    for (let x = -24; x < 512; x += 48) {
      wallCtx.fillStyle = y > 170 ? '#3a342e' : '#353c4f';
      wallCtx.fillRect(x + off + 1, y + 1, 46, 22);
    }
  }
  wallCtx.fillStyle = '#e8a225';
  wallCtx.fillRect(0, 44, 512, 16);
  wallCtx.fillStyle = '#1b1f29';
  wallCtx.fillRect(0, 60, 512, 5);
  const tags = ['#ff4f81', '#38e8ff', '#5cff78', '#ffd43b'];
  for (let i = 0; i < 4; i++) {
    wallCtx.save();
    wallCtx.translate(72 + i * 124, 138 + (i % 2) * 14);
    wallCtx.rotate(((i % 2) * 2 - 1) * 0.14);
    wallCtx.fillStyle = tags[i];
    wallCtx.globalAlpha = 0.7;
    wallCtx.beginPath();
    wallCtx.ellipse(0, 0, 38, 19, 0, 0, Math.PI * 2);
    wallCtx.fill();
    wallCtx.strokeStyle = '#111420';
    wallCtx.lineWidth = 4;
    wallCtx.stroke();
    wallCtx.globalAlpha = 1;
    wallCtx.fillStyle = '#ffffff';
    wallCtx.font = 'bold 20px sans-serif';
    wallCtx.textAlign = 'center';
    wallCtx.fillText(['NYC', 'POW', 'OOZE', 'GO!'][i], 0, 7);
    wallCtx.restore();
  }
  const tile = keep(pbr(wallC, 2, 1, 0.6));

  // Bridge deck: asphalt with expansion joints and lane dashes
  const [dkC, dkCtx] = makeCanvas(512, 512);
  dkCtx.fillStyle = '#2b2e38';
  dkCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    const v = 36 + Math.floor(Math.random() * 26);
    dkCtx.fillStyle = `rgb(${v},${v},${v + 6})`;
    dkCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  dkCtx.fillStyle = '#1a1c24';
  for (let y = 0; y < 512; y += 128) dkCtx.fillRect(0, y, 512, 5);
  dkCtx.fillStyle = 'rgba(230, 236, 255, 0.55)';
  for (let y = 0; y < 512; y += 64) {
    dkCtx.fillRect(168, y + 8, 4, 34);
    dkCtx.fillRect(340, y + 8, 4, 34);
  }
  const deck = keep(pbr(dkC, 1, 2, 0.7));

  // Painted steel truss
  const [stlC, stlCtx] = makeCanvas(256, 256);
  stlCtx.fillStyle = '#3c4656';
  stlCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    stlCtx.fillStyle = '#2c3441';
    stlCtx.fillRect(0, y, 256, 6);
  }
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      stlCtx.fillStyle = '#8d98a8';
      stlCtx.beginPath();
      stlCtx.arc(x, y, 2.2, 0, Math.PI * 2);
      stlCtx.fill();
    }
  }
  const steel = keep(pbr(stlC, 2, 1, 0.45));

  // Wet harbor concrete
  const [wtC, wtCtx] = makeCanvas(512, 512);
  wtCtx.fillStyle = '#343a40';
  wtCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    wtCtx.fillStyle = i % 2 ? 'rgba(20,24,28,0.45)' : 'rgba(120,140,150,0.18)';
    wtCtx.beginPath();
    wtCtx.arc(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 60, 0, Math.PI * 2);
    wtCtx.fill();
  }
  for (let y = 0; y < 512; y += 64) {
    wtCtx.fillStyle = '#23282d';
    wtCtx.fillRect(0, y, 512, 3);
  }
  const wet = keep(pbr(wtC, 1, 2, 0.28));

  // Dark water with wave streaks
  const [wvC, wvCtx] = makeCanvas(256, 256);
  wvCtx.fillStyle = '#0c2436';
  wvCtx.fillRect(0, 0, 256, 256);
  wvCtx.strokeStyle = 'rgba(47, 122, 160, 0.45)';
  wvCtx.lineWidth = 3;
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    wvCtx.beginPath();
    wvCtx.moveTo(x, y);
    wvCtx.quadraticCurveTo(x + 14, y - 4, x + 28, y);
    wvCtx.stroke();
  }
  const water = keep(pbr(wvC, 1, 3, 0.12, 1.2));

  // Skyscraper window grid
  const [bfC, bfCtx] = makeCanvas(256, 512);
  bfCtx.fillStyle = '#13102b';
  bfCtx.fillRect(0, 0, 256, 512);
  for (let y = 14; y < 500; y += 28) {
    for (let x = 14; x < 246; x += 32) {
      const r = Math.random();
      if (r < 0.42) {
        bfCtx.fillStyle = r < 0.12 ? '#ff61e6' : r < 0.25 ? '#48e5ff' : '#ffd87a';
      } else {
        bfCtx.fillStyle = '#201b42';
      }
      bfCtx.fillRect(x, y, 20, 16);
    }
  }
  const facade = keep(pbr(bfC, 1, 1, 0.5));

  // Asphalt road with dashed lane lines
  const [asC, asCtx] = makeCanvas(512, 512);
  asCtx.fillStyle = '#2a2a30';
  asCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2000; i++) {
    const v = 30 + Math.floor(Math.random() * 24);
    asCtx.fillStyle = `rgb(${v},${v},${v + 2})`;
    asCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  asCtx.fillStyle = 'rgba(255, 220, 90, 0.75)';
  for (let y = 0; y < 512; y += 128) asCtx.fillRect(252, y, 8, 64);
  asCtx.fillStyle = 'rgba(255,255,255,0.6)';
  asCtx.fillRect(40, 0, 6, 512);
  asCtx.fillRect(466, 0, 6, 512);
  const asphalt = keep(pbr(asC, 1, 2, 0.75));

  // Park stone walls
  const [stoC, stoCtx] = makeCanvas(256, 256);
  stoCtx.fillStyle = '#2d3733';
  stoCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const g = 60 + Math.floor(Math.random() * 26);
      stoCtx.fillStyle = `rgb(${g - 8},${g},${g - 6})`;
      stoCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const stone = keep(pbr(stoC, 2, 1, 0.85));

  // Park paving
  const [paC, paCtx] = makeCanvas(256, 256);
  paCtx.fillStyle = '#3a433e';
  paCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const g = 84 + Math.floor(Math.random() * 18);
      paCtx.fillStyle = `rgb(${g - 6},${g},${g - 4})`;
      paCtx.fillRect(x + 2, y + 2, 28, 28);
    }
  }
  const path = keep(pbr(paC, 1, 2, 0.8));

  // Construction concrete with tire marks
  const [coC, coCtx] = makeCanvas(512, 512);
  coCtx.fillStyle = '#6e6c68';
  coCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 90 + Math.floor(Math.random() * 40);
    coCtx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    coCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  coCtx.strokeStyle = 'rgba(30,30,30,0.35)';
  coCtx.lineWidth = 14;
  for (const x of [150, 362]) {
    coCtx.beginPath();
    coCtx.moveTo(x, 0);
    coCtx.lineTo(x + 6, 512);
    coCtx.stroke();
  }
  const concrete = keep(pbr(coC, 1, 2, 0.9));

  // Orange scaffold
  const [scC, scCtx] = makeCanvas(256, 256);
  scCtx.fillStyle = '#c4731c';
  scCtx.fillRect(0, 0, 256, 256);
  scCtx.fillStyle = '#2b2f36';
  for (let i = 0; i < 256; i += 64) {
    scCtx.fillRect(i, 0, 6, 256);
    scCtx.fillRect(0, i, 256, 6);
  }
  const scaffold = keep(pbr(scC, 2, 1, 0.4));

  // Brick
  const [brC, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#c9bfb0';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      const r = 110 + Math.floor(Math.random() * 40);
      brCtx.fillStyle = `rgb(${r},${Math.floor(r * 0.42)},${Math.floor(r * 0.32)})`;
      brCtx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  const brick = keep(pbr(brC, 2, 1, 0.7));

  // Hazard stripes
  const [hzC, hzCtx] = makeCanvas(256, 128);
  hzCtx.fillStyle = '#ffd12e';
  hzCtx.fillRect(0, 0, 256, 128);
  hzCtx.fillStyle = '#1c1f24';
  for (let x = -128; x < 384; x += 48) {
    hzCtx.beginPath();
    hzCtx.moveTo(x, 0);
    hzCtx.lineTo(x + 24, 0);
    hzCtx.lineTo(x - 24, 128);
    hzCtx.lineTo(x - 48, 128);
    hzCtx.closePath();
    hzCtx.fill();
  }
  const hazard = keep(pbr(hzC, 1, 1, 0.45));

  // Planks
  const [wdC, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#7a5530';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 42) {
    wdCtx.fillStyle = '#4a2f1a';
    wdCtx.fillRect(x, 0, 4, 256);
    wdCtx.fillStyle = 'rgba(40,20,8,0.35)';
    for (let k = 0; k < 4; k++) wdCtx.fillRect(x + 8 + k * 7, Math.random() * 256, 2, 90);
  }
  const wood = keep(pbr(wdC, 1, 1, 0.65));

  // Turtle shell scutes
  const [shC, shCtx] = makeCanvas(256, 256);
  shCtx.fillStyle = '#4c3219';
  shCtx.fillRect(0, 0, 256, 256);
  shCtx.strokeStyle = '#261709';
  shCtx.lineWidth = 8;
  const drawHex = (cx: number, cy: number, r: number, fill: string) => {
    shCtx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) shCtx.moveTo(x, y);
      else shCtx.lineTo(x, y);
    }
    shCtx.closePath();
    shCtx.fillStyle = fill;
    shCtx.fill();
    shCtx.stroke();
  };
  drawHex(128, 70, 42, '#694726');
  drawHex(128, 146, 44, '#5e3e20');
  drawHex(128, 222, 40, '#55371c');
  drawHex(54, 108, 38, '#55371c');
  drawHex(202, 108, 38, '#55371c');
  drawHex(54, 184, 38, '#4e3218');
  drawHex(202, 184, 38, '#4e3218');
  const shell = keep(pbr(shC, 1, 1, 0.45, 2.6));

  // Train side colourways
  const makeTrain = (
    body: string,
    stripe: string,
    glass: string,
    opts: { windows?: boolean; ribs?: boolean; diagonal?: boolean },
  ): PbrSet => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 12; y < 256; y += 22) ctx.fillRect(0, y, 512, 4);
    if (opts.ribs) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let x = 8; x < 512; x += 24) ctx.fillRect(x, 0, 6, 206);
    }
    if (opts.diagonal) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 14;
      for (let x = -256; x < 512; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 256);
        ctx.lineTo(x + 200, 0);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#1c202a';
    ctx.fillRect(0, 206, 512, 50);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 146, 512, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 172, 512, 5);
    if (opts.windows) {
      for (let x = 22; x < 490; x += 82) {
        ctx.fillStyle = '#181c26';
        ctx.fillRect(x - 4, 48, 64, 78);
        const wg = ctx.createLinearGradient(x, 48, x + 56, 126);
        wg.addColorStop(0, glass);
        wg.addColorStop(1, '#26344a');
        ctx.fillStyle = wg;
        ctx.fillRect(x, 52, 56, 70);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.moveTo(x + 8, 52);
        ctx.lineTo(x + 26, 52);
        ctx.lineTo(x + 8, 122);
        ctx.lineTo(x, 122);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(172, 24, 62, 184);
    ctx.strokeRect(336, 24, 62, 184);
    return keep(pbr(c, 1, 1, 0.38));
  };

  const trains: Record<TrainSkin, PbrSet> = {
    blue: makeTrain('#aeb8cc', '#1f7aff', '#8be4ff', { windows: true }),
    red: makeTrain('#b9c0cc', '#e83d46', '#ffd28b', { windows: true }),
    gold: makeTrain('#a3b8ae', '#2ce07a', '#9dffcc', { windows: true }),
    taxi: makeTrain('#e8b82a', '#141414', '#fff2c0', { windows: true }),
    bus: makeTrain('#2e6b4f', '#f0f0f0', '#cdeeff', { windows: true }),
    container: makeTrain('#2f5f7a', '#d8dde4', '#000000', { ribs: true }),
    steel: makeTrain('#8c97a8', '#2c3340', '#7fd6ff', { windows: true }),
    mixer: makeTrain('#d1902a', '#222222', '#000000', { diagonal: true }),
  };

  return {
    rail,
    tile,
    deck,
    steel,
    wet,
    water,
    facade,
    asphalt,
    stone,
    path,
    concrete,
    scaffold,
    brick,
    hazard,
    wood,
    shell,
    trains,
    dispose() {
      all.forEach((s) => {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
      });
    },
  };
}
