/**
 * 演示封面：用 SVG 生成，不依赖任何外部图片与版权素材。
 * 真正的产品会读取音频内嵌封面，这里只是为了「海报墙」有东西可看、可截图。
 */

export interface CoverSpec {
  title: string;
  artist: string;
  c1: string;
  c2: string;
  c3: string;
  /** 构图：wave 波纹 / sun 圆日 / grid 网格 / ridge 山脊 */
  motif?: 'wave' | 'sun' | 'grid' | 'ridge';
  seed?: number;
}

export function coverSvg(spec: CoverSpec): string {
  const { title, artist, c1, c2, c3, motif = 'wave', seed = 1 } = spec;
  const w = 800;
  const h = 800;
  const rand = mulberry(seed);
  const cx = 240 + rand() * 320;
  const cy = 250 + rand() * 180;

  const motifs: Record<string, string> = {
    wave: `<g opacity=".5" stroke="${c3}" fill="none" stroke-width="1.2">
      ${Array.from({ length: 9 }, (_, i) => {
        const y = 430 + i * 34;
        return `<path d="M-40 ${y} C 160 ${y - 40 - i * 6}, 320 ${y + 30}, 480 ${y - 10} S 760 ${y + 20}, 860 ${y - 6}" opacity="${0.5 - i * 0.04}"/>`;
      }).join('')}
    </g>`,
    sun: `<circle cx="${cx}" cy="${cy}" r="150" fill="url(#halo)" opacity=".9"/>
      <circle cx="${cx}" cy="${cy}" r="86" fill="${c3}" opacity=".55"/>`,
    grid: `<g opacity=".35" stroke="${c3}" stroke-width=".8">
      ${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 74}" y1="0" x2="${i * 74}" y2="800"/>`).join('')}
      ${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="${i * 74}" x2="800" y2="${i * 74}"/>`).join('')}
    </g>
    <rect x="0" y="0" width="800" height="800" fill="url(#fade)"/>`,
    ridge: `<path d="M-20 620 L 180 420 L 320 540 L 470 330 L 640 520 L 820 400 L 820 820 L -20 820 Z" fill="${c2}" opacity=".55"/>
      <path d="M-20 700 L 200 510 L 380 640 L 560 470 L 820 610 L 820 820 L -20 820 Z" fill="${c1}" opacity=".7"/>`,
  };

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset=".62" stop-color="${c2}"/>
      <stop offset="1" stop-color="${c1}"/>
    </linearGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${c3}" stop-opacity=".55"/>
      <stop offset="1" stop-color="${c3}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="halo" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${c3}" stop-opacity=".5"/>
      <stop offset="1" stop-color="${c3}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity=".15"/>
      <stop offset="1" stop-color="#000" stop-opacity=".55"/>
    </linearGradient>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/>
    </filter>
    <filter id="soft"><feGaussianBlur stdDeviation="26"/></filter>
  </defs>
  <rect width="800" height="800" fill="url(#bg)"/>
  <ellipse cx="${cx}" cy="${cy}" rx="330" ry="300" fill="url(#glow)"/>
  <ellipse cx="${800 - cx}" cy="${760 - cy / 2}" rx="260" ry="220" fill="url(#glow)" opacity=".7" filter="url(#soft)"/>
  ${motifs[motif]}
  <rect x="0" y="0" width="800" height="800" fill="#07080a" opacity=".18"/>
  <rect width="800" height="800" filter="url(#grain)" opacity=".07"/>
  <rect x="46" y="46" width="708" height="708" fill="none" stroke="#ffffff" stroke-opacity=".14"/>
  <text x="70" y="650" font-family="Georgia, 'Songti SC', serif" font-size="58" fill="#f5f2ea" fill-opacity=".94" letter-spacing="1">${escapeXml(title)}</text>
  <text x="72" y="694" font-family="Helvetica, Arial, sans-serif" font-size="20" fill="#f5f2ea" fill-opacity=".55" letter-spacing="6">${escapeXml(artist.toUpperCase())}</text>
  <text x="70" y="122" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#ffffff" fill-opacity=".45" letter-spacing="5">LYRAFLOW SESSIONS</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
