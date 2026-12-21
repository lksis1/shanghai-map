// Draws the current map view again at print size, with pins, and returns a JPEG.
// The largest try stays just under iOS's 16.7-megapixel canvas limit; smaller ones follow if memory is short.
const SIZES = [16.6e6, 11e6, 7e6];
const CREDIT = '© OpenStreetMap contributors · OpenMapTiles';
const FONT = 'system-ui,-apple-system,"PingFang SC",sans-serif';

async function drawMap(map, w, h, scale) {
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;opacity:0;pointer-events:none;z-index:-1`;
  document.body.append(box);
  let m;
  try {
    m = new maplibregl.Map({ container: box, style: map.getStyle(), center: map.getCenter(), zoom: map.getZoom(), interactive: false, attributionControl: false,
      pixelRatio: scale, maxCanvasSize: [16384, 16384], preserveDrawingBuffer: true, fadeDuration: 0, trackResize: false, localIdeographFontFamily: '"PingFang SC","Noto Sans CJK SC",sans-serif' });
    await new Promise((ok, no) => { m.once('idle', ok); m.once('webglcontextlost', () => no(Error('memory'))); setTimeout(() => no(Error('timeout')), 60000); });
    const src = m.getCanvas(), out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const c = out.getContext('2d'); if (!c) throw Error('memory');
    c.drawImage(src, 0, 0);
    // Out of memory shows up as an empty canvas, not an error.
    if (!c.getImageData(out.width >> 1, out.height >> 1, 1, 1).data[3]) throw Error('memory');
    return out;
  } finally { m?.remove(); box.remove(); }
}

const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
function shadow(c, k, y, blur, alpha) { c.shadowColor = `rgba(53,48,42,${alpha})`; c.shadowOffsetY = y * k; c.shadowBlur = blur * k; }

// Same shape and sizes as .pin and .tag in style.css.
async function drawPins(c, k, map, w, h, pins, names) {
  for (const p of pins) {
    const { x, y } = map.project([p.lng, p.lat]);
    if (x < -180 || x > w + 180 || y < -40 || y > h + 60) continue;
    const photo = p.photos[0] && await load(p.photos[0].full);
    c.save(); shadow(c, k, 2, 8, .33); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x, y - 36, 36, 36, [18, 18, 18, 4]); c.fill(); c.restore();
    c.save(); c.beginPath(); c.roundRect(x + 3, y - 33, 30, 30, [15, 15, 15, 1.5]); c.clip(); c.fillStyle = '#6b6053'; c.fillRect(x + 3, y - 33, 30, 30);
    if (photo) { const s = Math.min(photo.width, photo.height); c.drawImage(photo, (photo.width - s) / 2, (photo.height - s) / 2, s, s, x + 3, y - 33, 30, 30); }
    c.restore();
    if (!names || !p.name) continue;
    c.font = `600 13px ${FONT}`; let t = p.name;
    while (t.length > 1 && c.measureText(t === p.name ? t : t + '…').width > 134) t = t.slice(0, -1);
    if (t !== p.name) t = t.trimEnd() + '…';
    const tw = c.measureText(t).width + 16, left = x + 18 - tw / 2;
    c.save(); shadow(c, k, 1, 5, .2); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(left, y + 2, tw, 22, 8); c.fill(); c.restore();
    c.fillStyle = '#35302a'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, left + 8, y + 13.5);
  }
}

export async function makePicture({ map, pins, names }) {
  const box = map.getContainer(), w = box.clientWidth, h = box.clientHeight;
  let out, error;
  for (const size of SIZES) try { out = await drawMap(map, w, h, Math.sqrt(size / (w * h))); break; } catch (e) { error = e; if (e.message === 'timeout') break; }
  if (!out) throw error;
  const c = out.getContext('2d'), k = out.width / w; c.scale(k, k);
  await drawPins(c, k, map, w, h, pins, names);
  c.font = `9px ${FONT}`; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.lineWidth = 2.5; c.lineJoin = 'round'; c.strokeStyle = '#f6f3edcc'; c.fillStyle = '#8c8478';
  c.strokeText(CREDIT, w - 8, h - 7); c.fillText(CREDIT, w - 8, h - 7);
  const blob = await new Promise(ok => out.toBlob(ok, 'image/jpeg', .95)), size = { width: out.width, height: out.height };
  out.width = out.height = 1; // hand the memory back at once
  if (!blob) throw Error('memory');
  return { blob, ...size };
}
