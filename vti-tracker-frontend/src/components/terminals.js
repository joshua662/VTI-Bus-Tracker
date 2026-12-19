import { MercatorCoordinate } from "maplibre-gl";
import { cityMesh } from "./cityMesh.js";
import { bench } from "./waitingSheds.js";

// OSM way/node IDs correspond to the labels in panay.json. Each hall is
// [east, north, angle from east, length, width, eaves, roof spans] in metres
// and degrees, relative to a mapped corner or platform. Roof profiles,
// finish and bay layouts are illustrative. IDs n3429731475 and n3739779425
// have point locations only, so show a small platform shelter at each.
export const terminalSites = {
  w551200994: {
    origin: [122.572176, 10.7548433], zoom: 18, bearing: -3,
    // Building 710747458, inside the larger northbound station parcel.
    loadingBays: true,
    halls: [[0, 0, -124.5, 64.3, 39, 9, 2], [-26.2, -60, -124.5, 34.5, 24, 7, 1],
      [19.2, -40.8, -124.5, 30.6, 17.2, 7, 1]],
  },
  w1131915349: {
    origin: [122.3668619, 11.6897911], zoom: 19, bearing: -32,
    halls: [[-4.4, -15.8, -15.5, 12.7, 16.4, 7, 1]],
  },
  w1169221497: {
    origin: [122.5022062, 10.692371], zoom: 19, bearing: -38,
    halls: [[0, 0, -20.2, 20.2, 20.2, 7, 1]],
  },
  n7129697104: {
    origin: [123.0928101, 11.4688555], zoom: 18.8, bearing: 31,
    // Balasan platform and station building 223282946.
    halls: [[2.3, 6.2, 92, 34.5, 17, 7, 1]],
  },
  w385363043: {
    origin: [123.1078716, 11.2149862], zoom: 18.8, bearing: -36,
    halls: [[-3, -6.9, -16.7, 45, 6.5, 5.8, 1]],
  },
  n3429731475: {
    origin: [122.0549013, 11.4222127], zoom: 19, bearing: 18,
    halls: [[-2, -4, 78, 9, 3, 3.5, 1]],
  },
  n3739779425: {
    origin: [123.1600455, 11.5573617], zoom: 19, bearing: -20,
    halls: [[-5, -1.5, 0, 10, 3, 3.5, 1]],
  },
  // Shared stations keep the public terminal names and neutral trim.
  w326235191: {
    origin: [122.7500189, 11.5597361], zoom: 18, bearing: -16, shared: true,
    halls: [[35.8, -20.2, -35.3, 93.2, 8, 7, 1], [90.4, -31.4, 55, 61, 17.6, 8, 1],
      [102.4, -40.9, 54.6, 48, 5, 6, 1]],
  },
  w300751390: {
    origin: [121.934371, 10.7552167], zoom: 18.3, bearing: -27, shared: true,
    halls: [[-11.8, -61.8, -11, 53, 63, 8.2, 3]],
  },
  w492705204: {
    origin: [122.6422546, 11.100859], zoom: 18.3, bearing: 12, shared: true,
    halls: [[4.4, 49.3, 37.9, 61, 6.1, 6, 1]],
  },
};

// Illustrative glass canopy for the wider station halls. Each bay is
// subdivided along the curve with steel ribs spanning the platforms.
function glassVault(point, face, length, mid, span, height, bays) {
  const rise = Math.min(5, span * .23);
  const sections = 12;
  const arch = (u, index, lift = 0) => {
    const angle = Math.PI * (index / sections - .5);
    return point(u, mid + span * .5 * Math.sin(angle), height + rise * Math.cos(angle) + lift);
  };
  const start = -.5, end = length + .5;
  for (let i = 0; i < sections; i++) {
    const reflection = .69 - .28 * Math.abs(i - 4) / 6 + (i === 3 ? .2 : 0);
    face(arch(start, i), arch(end, i), arch(end, i + 1), arch(start, i + 1), 16 + reflection);
    face(arch(start, i, .04), arch(end, i, .04), arch(end, i + .065, .04), arch(start, i + .065, .04), .48);
    for (let bay = 0; bay <= bays; bay++) {
      const u = start + (end - start - .24) * bay / bays;
      face(arch(u, i, .08), arch(u + .24, i, .08), arch(u + .24, i + 1, .08), arch(u, i + 1, .08), .36);
      face(arch(u, i, .10), arch(u + .09, i, .10), arch(u + .09, i + 1, .10), arch(u, i + 1, .10), .76);
    }
    for (const u of [start, end]) {
      const a = arch(u, i), b = arch(u, i + 1);
      face([a[0], a[1], height], [b[0], b[1], height], b, a, 16.28);
      const edge = u === start ? u - .05 : u + .05;
      const left = arch(edge, i), right = arch(edge, i + .1);
      face([left[0], left[1], height], [right[0], right[1], height], right, left, .35);
    }
  }
}

export function addTerminals(vertices, bounds, origin, unit) {
  const mesh = cityMesh(vertices);
  for (const site of Object.values(terminalSites)) {
    if (!bounds.contains(site.origin)) continue;
    const ref = MercatorCoordinate.fromLngLat(site.origin);
    const x = (ref.x - origin.x) / unit, y = (ref.y - origin.y) / unit;
    for (const [east, north, angle, length, width, height, spans] of site.halls) {
      const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180);
      const point = (u, v, z) => [x + east + u * c - v * s, y - north - u * s - v * c, z];
      function face(a, b, c, d, shade) {
        for (const p of [a, b, c, a, c, d]) vertices.push(...p, shade);
      }
      function box(u, v, w, d, z, top, shade) {
        const ring = (h) => [point(u, v, h), point(u + w, v, h),
          point(u + w, v + d, h), point(u, v + d, h)];
        const low = ring(z), high = ring(top);
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          face(low[i], low[j], high[j], high[i], shade * (i % 2 ? 0.86 : 1));
        }
        face(...high, shade);
      }
      // Use only the open yard along the west side of the northbound
      // concourse. Painted bays are fixed scenery, independent of tracking.
      if (site.loadingBays && east === 0) {
        box(0, -19, length, 16, 0, 0.05, 0.72);
        for (let i = 0; i <= 12; i++) {
          const u = 2 + i * 5;
          box(u, -18, 0.16, 14, 0.05, 0.09, 1);
          if (i < 12) box(u + 0.8, -5, 3.4, 0.28, 0.06, 0.24, 2.6);
        }
      }
      const apron = width > 5 ? 2.8 : 0.4;
      // The mapped footprint can be smaller than the projecting canopy.
      const shadow = (u, v) => {
        const [px, py] = point(u, v, 0);
        return [px + height * .6, py + height * .6, .03];
      };
      face(shadow(0, -apron), shadow(length, -apron),
        shadow(length, width + apron), shadow(0, width + apron), 18.63);
      const trim = site.shared ? 0.54 : 2.6;
      const bays = Math.max(2, Math.round(length / 5.8));
      const step = length / bays;
      for (const side of [-1, 1]) {
        const edge = side < 0 ? 0 : width;
        const line = edge + side * apron;
        box(0, Math.min(edge, line), length, apron, 0, 0.18, 0.73);
        box(0, line - 0.22, length, 0.44, height - 0.74, height, .94);
        box(0, line - 0.24, length, 0.48, height - 0.88, height - 0.74, trim);
        for (let i = 0; i <= bays; i++) {
          const u = 0.24 + i * (length - 0.48) / bays;
          box(u - 0.24, line - 0.24, 0.48, 0.48, 0.18, height, 0.92);
          box(u - .38, line - .38, .76, .76, .18, .85, .66);
          box(u - .38, line - .38, .76, .76, height - 1.35, height - .92, .86);
          if (i === bays) continue;
          const center = (i + .5) * step;
          if (width > 5 || side === -1) {
            const seat = width > 5 ? edge + side * 1.05 : width / 2;
            bench(mesh.box, (a, b, z) => point(center + a, seat - b * side, z + .18), Math.min(3.5, step - 1));
            mesh.box(point, center - 1.2, line - side * .62 - .13, 2.4, .26, height - 1.15, height - 1, 13);
            mesh.glow(point, center, line + side * .75, .23, 3.3);
          }
          if (width <= 5) continue;
          box(i * step + .48, line - .08, 1.35, .16, height - 2, height - 1.16, 2.6);
          box(center - 1.5, line + side * .25 - .1, 3, .2, .18, .215, 2.55);
          // Glazed waiting room behind the loading colonnade.
          mesh.box(point, i * step + 0.25, edge - 0.26, step - 0.5, 0.52, 1, height - 1.3, 30.32);
          box(i * step + 0.18, edge - 0.32, 0.2, 0.64, 0.18, height, 0.86);
        }
      }

      if (width > 8) {
        // Recessed glass panels at the two ends of the hall.
        const panels = Math.ceil(width / 3.2);
        for (const u of [-0.45, length + 0.3]) {
          box(u, 0, 0.18, width, 0.2, height - 0.75, 0.38);
          for (let i = 0; i <= panels; i++) {
            box(u - 0.1, i * width / panels - 0.12, 0.39, 0.24, 0.18, height, 0.91);
          }
          box(u - 0.1, 0, 0.38, width, height - 2, height - 1.8, 0.9);
        }
      }
      const span = (width + 2 * apron) / spans;
      const rise = Math.min(3, span * 0.16);
      for (let i = 0; i < spans; i++) {
        const mid = -apron + span * (i + 0.5);
        for (const u of [-0.5, length + 0.5]) {
          box(u - 0.09, mid - span / 2, 0.18, span, height - 0.7, height, .91);
        }
        if (width > 14) {
          glassVault(point, face, length, mid, span, height, bays);
          continue;
        }
        for (const side of [-1, 1]) {
          const edge = mid + side * span / 2;
          function panel(u, end, lift, shade) {
            face(point(u, edge, height + lift), point(end, edge, height + lift),
              point(end, mid, height + rise + lift), point(u, mid, height + rise + lift), shade);
          }
          panel(-0.5, length + 0.5, 0, side < 0 ? 0.86 : 0.68);
          for (let u = 0; u < length; u += 1.35) panel(u, u + 0.08, 0.045, 0.47);
        }
        for (const u of [-0.5, length + 0.5]) {
          const peak = point(u, mid, height + rise);
          face(point(u, mid - span / 2, height), point(u, mid + span / 2, height), peak, peak, 0.88);
        }
        box(-0.5, mid - 0.12, length + 1, 0.24, height + rise - 0.12, height + rise + 0.06, 0.48);
      }
    }
  }
}
