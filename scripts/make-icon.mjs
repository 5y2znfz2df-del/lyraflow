/**
 * 生成应用图标（零依赖：手写 PNG / ICO 编码）。
 * 用法：node scripts/make-icon.mjs
 * 输出：
 *   apps/desktop/src-tauri/icons/icon.png       512×512（源图）
 *   apps/desktop/src-tauri/icons/32x32.png      托盘/窗口
 *   apps/desktop/src-tauri/icons/128x128.png
 *   apps/desktop/src-tauri/icons/128x128@2x.png
 *   apps/desktop/src-tauri/icons/icon.ico       16/32/48/64/128/256（Windows 资源必需）
 *
 * 图形：深蓝紫渐变圆角方块 + 右上柔光 + 白色 L 字标。
 * 全部为程序生成，仓库不含第三方图标素材。
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'apps/desktop/src-tauri/icons');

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

/** 画一张 size×size 的 RGBA 图。所有几何按 512 基准等比缩放。 */
function render(size) {
  const px = Buffer.alloc(size * size * 4);
  const S = size / 512;
  const radius = 112 * S;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      // 圆角矩形遮罩
      const dx = Math.max(radius - x, x - (size - radius), 0);
      const dy = Math.max(radius - y, y - (size - radius), 0);
      const outside = Math.hypot(dx, dy) > radius;

      const t = (x / size) * 0.55 + (y / size) * 0.45;
      let r = 18 + t * 120;
      let g = 22 + t * 118;
      let b = 34 + t * 190;

      // 右上柔光
      const glow = Math.max(0, 1 - Math.hypot(x - size * 0.78, y - size * 0.2) / (size * 0.6));
      r += glow * 70;
      g += glow * 90;
      b += glow * 70;

      // L 字标（按 512 基准缩放）
      const inStem = x > 150 * S && x < 208 * S && y > 128 * S && y < 372 * S;
      const inFoot = x > 150 * S && x < 366 * S && y > 318 * S && y < 372 * S;
      if (inStem || inFoot) {
        r = 246;
        g = 247;
        b = 250;
      }

      px[i] = Math.min(255, Math.round(r));
      px[i + 1] = Math.min(255, Math.round(g));
      px[i + 2] = Math.min(255, Math.round(b));
      px[i + 3] = outside ? 0 : 255;
    }
  }
  return px;
}

function encodePng(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** ICO 容器：每一项直接内嵌 PNG（Vista+ 支持）。 */
function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + images.length * 16;
  const entries = [];
  for (const { size, png } of images) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e[2] = 0;
    e[3] = 0;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

mkdirSync(outDir, { recursive: true });

const master = render(512);
writeFileSync(resolve(outDir, 'icon.png'), encodePng(512, master));

for (const size of [32, 128, 256]) {
  writeFileSync(resolve(outDir, `${size}x${size}.png`), encodePng(size, render(size)));
}
writeFileSync(resolve(outDir, '128x128@2x.png'), encodePng(256, render(256)));

const icoSizes = [16, 32, 48, 64, 128, 256];
const ico = encodeIco(icoSizes.map((size) => ({ size, png: encodePng(size, render(size)) })));
writeFileSync(resolve(outDir, 'icon.ico'), ico);

console.log(`icons written to ${outDir}`);
console.log(`  icon.png, 32x32.png, 128x128.png, 128x128@2x.png, icon.ico (${ico.length} bytes)`);
