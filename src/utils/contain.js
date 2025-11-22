export function containRect(containerW, containerH, contentW, contentH) {
    const scale = Math.min(containerW / contentW, containerH / contentH);
    const dw = Math.round(contentW * scale);
    const dh = Math.round(contentH * scale);
    const dx = Math.round((containerW - dw) / 2);
    const dy = Math.round((containerH - dh) / 2);
    return { dx, dy, dw, dh, scale };
  }