/**
 * 生成应用图标（零依赖 PNGu 编码）。
 * 用法：node scripts/make-icon.mjs
 * 输出：apps/desktop/src-tauri/icons/icon.png（512×512）
 * 正式上架前建议用 `npx tauri icon <svg>` 生成全尺寸 ico/icns。
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SIZE = 512;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'apps/desktop/src-tauri/icons/icon.png');

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(buf) {
  let c = -1;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const px = Buffer.alloc(SIZE * SIZE * 4);
const radius = 112;

for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    const i = (y * SIZE + x) * 4;
    // 圆角矩形遮罩
    const dx = Math.max(radius - x, x - (SIZE - radius), 0);
    const dy = Math.max(radius - y, y - (SIZE - radius), 0);
    const outside = Math.hypot(dx, dy) > radius;

    const t = (x / SIZE) * 0.55 + (y / SIZE) * 0.45;
    const r = Math.round(18 + t * 120);
    const g = Math.round(22 + t * 118);
    const b = Math.round(34 + t * 190);

    // 右上角的柔光
    const glow = Math.max(0, 1 - Math.hypot(x - SIZE * 0.78, y - SIZE * 0.2) / (SIZE * 0.6));
    let rr = r + glow * 70;
    let gg = g + glow * 90;
    let bb = b + glow * 70;

    // 字母 L：竖条 + 横条
    const inStem = x > 150 && x < 208 && y > 128 && y < 372;
    const inFoot = x > 150 && x < 366 && y > 318 && y < 372;
    if (inStem || inFoot) {
      rr = 246;
      gg = 247;
      bb = 250;
    }

    px[i] = Math.min(255, rr);
    px[i + 1] = Math.min(255, gg);
    px[i + 2] = Math.min(255, bb);
    px[i + 3] = outside ? 0 : 255;
  }
}

// 每行前加 filter byte 0
const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y += 1) {
  raw[y * (SIZE * 4 + 1)] = 0;
  px.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`icon written: ${out} (${png.length} bytes)`);
