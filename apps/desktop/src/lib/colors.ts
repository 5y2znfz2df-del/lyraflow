/** 封面取色：降采样后取「有饱和度、不太暗」像素的加权平均。纯本地，不上传图片。 */

import { rgbToHex } from '@lyraflow/theme-kit';

export async function extractDominantColor(url: string): Promise<string | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let weight = 0;
        for (let i = 0; i < data.length; i += 4) {
          const rr = data[i] ?? 0;
          const gg = data[i + 1] ?? 0;
          const bb = data[i + 2] ?? 0;
          const max = Math.max(rr, gg, bb);
          const min = Math.min(rr, gg, bb);
          const sat = max === 0 ? 0 : (max - min) / max;
          const luma = (rr * 0.2126 + gg * 0.7152 + bb * 0.0722) / 255;
          // 太暗/太亮/太灰的像素不参与，避免取到黑边或白字
          const w = sat * (luma > 0.12 && luma < 0.92 ? 1 : 0.15);
          r += rr * w;
          g += gg * w;
          b += bb * w;
          weight += w;
        }
        if (weight < 1) {
          resolve(null);
          return;
        }
        resolve(rgbToHex({ r: r / weight, g: g / weight, b: b / weight }));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** 导出主题 JSON（下载到本地，不上传）。 */
export function downloadThemeJson(theme: unknown): void {
  const blob = new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lyraflow-theme.json';
  a.click();
  URL.revokeObjectURL(url);
}
