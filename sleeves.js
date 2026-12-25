import { projects } from './projects.js?v=card-2';

const size = 768;
const masters = new Map();

// Uneven pulp density at several scales plus short, randomly oriented fibres.
// Cache the signed variations so all six inserts share the same stock.
let grain;
function paperGrain() {
  if (grain) return grain;
  let seed = 73;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const layer = document.createElement('canvas');
  layer.width = layer.height = size;
  const ctx = layer.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const patch = document.createElement('canvas');
  for (const [scale, alpha] of [[24, .016], [8, .027], [3, .052], [1, .092]]) {
    const n = size / scale;
    patch.width = patch.height = n;
    const brush = patch.getContext('2d');
    const noise = brush.createImageData(n, n);
    for (let i = 0; i < noise.data.length; i += 4) {
      const value = random() * 255;
      noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = value;
      noise.data[i + 3] = 255;
    }
    brush.putImageData(noise, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(patch, 0, 0, size, size);
  }
  ctx.globalAlpha = .115;
  ctx.lineCap = 'round';
  for (let i = 0; i < 16500; i++) {
    const x = random() * size, y = random() * size;
    const angle = random() * Math.PI, length = 1 + 7 * random();
    ctx.strokeStyle = random() > .5 ? 'white' : 'black';
    ctx.lineWidth = .45 + random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, size, size).data;
  grain = new Int8Array(size * size);
  for (let i = 0; i < grain.length; i++) grain[i] = pixels[4 * i] - 128;
  return grain;
}

// Moulded edges and booklet clips sit outside the printed face.
function drawCase(ctx) {
  const hinge = ctx.createLinearGradient(0, 0, 52, 0);
  for (const [at, color] of [[0,'#2b343b58'],[.09,'#ffffff80'],[.2,'#ffffff20'],
    [.74,'#43505816'],[.81,'#28323850'],[.85,'#ffffffb3'],[.9,'#3033322b'],[1,'#30333200']]) {
    hinge.addColorStop(at, color);
  }
  ctx.fillStyle = hinge;
  ctx.fillRect(0, 0, 52, size);
  for (let x = 9; x < 39; x += 4) {
    ctx.fillStyle = '#ffffff70';
    ctx.fillRect(x, 4, 1.5, size - 8);
    ctx.fillStyle = '#2c363935';
    ctx.fillRect(x + 1.5, 4, 1, size - 8);
  }
  for (const side of [0, 1]) {
    ctx.save();
    if (side) { ctx.translate(0, size); ctx.scale(1, -1); }
    ctx.fillStyle = '#36434d38';
    ctx.fillRect(0, 0, size, 7);
    ctx.fillStyle = '#ffffffba';
    ctx.fillRect(0, 2, size, 2);
    for (const x of [196, 613]) {
      ctx.beginPath();
      ctx.moveTo(x - 23, 6);
      ctx.quadraticCurveTo(x, 32, x + 23, 6);
      ctx.fillStyle = '#ffffff35';
      ctx.fill();
      ctx.strokeStyle = '#45536047';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.translate(0, -2);
      ctx.strokeStyle = '#ffffff9c';
      ctx.stroke();
      ctx.translate(0, 2);
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#48505a4a';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.strokeStyle = '#ffffff9c';
  ctx.lineWidth = 2;
  ctx.strokeRect(5, 5, size - 10, size - 10);
}

export function sleeveArt(id) {
  if (masters.has(id)) return masters.get(id);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = projects[id].color;
  ctx.fillRect(0, 0, size, size);
  const card = ctx.getImageData(0, 0, size, size);
  const variations = paperGrain();
  for (let i = 0; i < variations.length; i++) {
    const fibre = variations[i];
    card.data[4*i] += fibre;
    card.data[4*i+1] += fibre;
    card.data[4*i+2] += fibre;
  }
  ctx.putImageData(card, 0, 0);
  drawCase(ctx);
  masters.set(id, canvas);
  return canvas;
}
