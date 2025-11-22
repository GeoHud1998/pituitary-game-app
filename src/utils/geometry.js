// Remove near-duplicate consecutive vertices
export const dedupeConsecutive = (coords, eps = 0.5) => {
    if (coords.length === 0) return [];
    const out = [coords[0]];
    for (let i = 1; i < coords.length; i++) {
      const [x1, y1] = out[out.length - 1];
      const [x2, y2] = coords[i];
      if (Math.hypot(x2 - x1) + Math.hypot(y2 - y1) > eps) out.push(coords[i]);
    }
    return out;
  };
  
  // Shoelace area for a ring (absolute)
  export const ringArea = (ring) => {
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[j];
      const [x2, y2] = ring[i];
      sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) / 2;
  };
  
  // Accepts polygon-clipping outputs: null | [] | Polygon | MultiPolygon
  export const geomArea = (geom) => {
    if (!geom) return 0;
    if (!Array.isArray(geom) || geom.length === 0) return 0;
    // Determine if it's a Polygon ([[ring], [hole]...]) or MultiPolygon ([Polygon, ...])
    const looksLikePolygon =
      Array.isArray(geom[0]) && Array.isArray(geom[0][0]) && !Array.isArray(geom[0][0][0]);
    const multi = looksLikePolygon ? [geom] : geom;
  
    let total = 0;
    for (const poly of multi) {
      if (!Array.isArray(poly) || poly.length === 0) continue;
      const outer = poly[0];
      if (!Array.isArray(outer) || outer.length < 3) continue;
      let a = ringArea(outer);
      for (let i = 1; i < poly.length; i++) {
        const hole = poly[i];
        if (Array.isArray(hole) && hole.length >= 3) a -= ringArea(hole);
      }
      total += Math.max(0, a);
    }
    return total;
  };
  
  // flat [x,y,x,y,...] -> [[x,y], ...] and ensure last === first
  export const flatToClosedRing = (flat) => {
    const ring = [];
    for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
    if (ring.length >= 1) {
      const f = ring[0], l = ring[ring.length - 1];
      if (f[0] !== l[0] || f[1] !== l[1]) ring.push([f[0], f[1]]);
    }
    return ring;
  };
  