const UHD_WIDTH = 3840;
const UHD_HEIGHT = 2160;

export function resolutionRatio(container, fourK) {
  if (!fourK) return Math.min(3, Math.max(2, window.devicePixelRatio));
  // MapLibre floors the product of the CSS dimension and the pixel ratio.
  return (UHD_WIDTH + 0.01) / Math.max(container.clientWidth, container.clientHeight);
}

// Capture during a rendered frame. WebGL can discard the canvas after paint.
function captureFrame(map) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(cancel, 20000);
    function cleanup() {
      clearTimeout(timeout);
      map.off("idle", ready);
      map.off("render", copy);
      map.off("remove", cancel);
    }
    function cancel() {
      cleanup();
      reject(new Error("Map export interrupted"));
    }
    function copy() {
      cleanup();
      try {
        const source = map.getCanvas();
        const canvas = document.createElement("canvas");
        canvas.width = UHD_WIDTH;
        canvas.height = UHD_HEIGHT;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(source, 0, 0, UHD_WIDTH, UHD_HEIGHT);

        // The HTML attribution control is outside the WebGL image.
        const credits = map.getContainer().querySelector(".maplibregl-ctrl-attrib-inner")?.textContent
          || "Terrain: Mapzen, USGS, NOAA · OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors";
        const size = Math.max(14, Math.round(Math.min(canvas.width, canvas.height) / 90));
        ctx.font = `${size}px sans-serif`;
        const width = Math.min(canvas.width, Math.ceil(ctx.measureText(credits).width) + size * 2);
        ctx.fillStyle = "rgba(255,255,255,.92)";
        ctx.fillRect(canvas.width - width, canvas.height - size * 2, width, size * 2);
        ctx.fillStyle = "#18352c";
        ctx.fillText(credits, canvas.width - width + size, canvas.height - size * 0.65, width - size * 2);
        resolve(canvas);
      } catch (error) {
        reject(error);
      }
    }
    function ready() {
      map.once("render", copy);
      map.triggerRepaint();
    }
    map.once("remove", cancel);
    map.once("idle", ready);
    map.triggerRepaint();
  });
}

export async function downloadMap(map) {
  const container = map.getContainer();
  const { width, height } = container.style;
  const previous = map.getPixelRatio();
  // Extend the shorter dimension to a 16:9 frame while preserving the
  // current center, tilt, zoom and the full visible region.
  const scale = Math.ceil(Math.max(container.clientWidth / 16, container.clientHeight / 9));
  let canvas;
  try {
    map.stop();
    container.style.width = 16 * scale + "px";
    container.style.height = 9 * scale + "px";
    map.setPixelRatio(resolutionRatio(container, true));
    canvas = await captureFrame(map);
  } finally {
    container.style.width = width;
    container.style.height = height;
    if (container.isConnected) map.setPixelRatio(previous);
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Unable to encode the map");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `panay-city-${canvas.width}x${canvas.height}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
