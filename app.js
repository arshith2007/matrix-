const $ = id => document.getElementById(id);
const src = document.createElement('canvas'), sctx = src.getContext('2d', { willReadFrequently: true });
const out = $('out'), octx = out.getContext('2d', { willReadFrequently: true });
const orig = $('orig'), ictx = orig.getContext('2d');
const MAXW = 600;
let srcData = null, inv = null;

// ---------- 3x3 matrix helpers (row-major arrays of 9) ----------
const mul = (a, b) => { const r = Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i*3+j] += a[i*3+k] * b[k*3+j];
  return r; };
const inv3 = m => {
  const [a,b,c,d,e,f,g,h,i] = m, det = a*(e*i-f*h) - b*(d*i-f*g) + c*(d*h-e*g);
  if (Math.abs(det) < 1e-9) return null;
  return [(e*i-f*h)/det,(c*h-b*i)/det,(b*f-c*e)/det,(f*g-d*i)/det,(a*i-c*g)/det,(c*d-a*f)/det,(d*h-e*g)/det,(b*g-a*h)/det,(a*e-b*d)/det];
};

// ---------- build matrix and kernel inputs ----------
const mCells = [], kCells = [];
function makeGrid(host, arr, cls) {
  for (let i = 0; i < 9; i++) {
    const inp = document.createElement('input');
    inp.type = 'number'; inp.step = 'any'; inp.id = cls + i; inp.setAttribute('aria-label', `${cls} row ${Math.floor(i/3)+1} column ${i%3+1}`);
    host.appendChild(inp); arr.push(inp);
  }
}
makeGrid($('matrix'), mCells, 'm'); makeGrid($('kernel'), kCells, 'k');

const KERNELS = {
  identity: [[0,0,0,0,1,0,0,0,0],1,0], blur: [[1,1,1,1,1,1,1,1,1],9,0],
  gaussian: [[1,2,1,2,4,2,1,2,1],16,0], sharpen: [[0,-1,0,-1,5,-1,0,-1,0],1,0],
  sobelX: [[-1,0,1,-2,0,2,-1,0,1],1,0], sobelY: [[-1,-2,-1,0,0,0,1,2,1],1,0],
  edge: [[-1,-1,-1,-1,8,-1,-1,-1,-1],1,0], emboss: [[-2,-1,0,-1,1,1,0,1,2],1,128]
};
const kp = $('kpreset');
Object.keys(KERNELS).forEach(k => kp.add(new Option(k === 'sobelX' ? 'Sobel X' : k === 'sobelY' ? 'Sobel Y' : k[0].toUpperCase() + k.slice(1), k)));
function applyKernelPreset() {
  const [k, d, b] = KERNELS[kp.value];
  k.forEach((v, i) => kCells[i].value = v); $('kdiv').value = d; $('kbias').value = b;
}

const COLORS = {
  none: [1,0,0,0,1,0,0,0,1], gray: [.299,.587,.114,.299,.587,.114,.299,.587,.114],
  sepia: [.393,.769,.189,.349,.686,.168,.272,.534,.131], invert: null
};

// ---------- geometry from sliders ----------
const val = id => parseFloat($(id).value);
function setMatrixFromSliders() {
  if (!src.width) return;
  const cx = src.width / 2, cy = src.height / 2, a = val('rot') * Math.PI / 180;
  const C = [1,0,cx,0,1,cy,0,0,1], Ci = [1,0,-cx,0,1,-cy,0,0,1];
  const T = [1,0,val('tx'),0,1,val('ty'),0,0,1];
  const R = [Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a),0,0,0,1];
  const Sh = [1,val('shx'),0,val('shy'),1,0,0,0,1];
  const S = [val('sx') * ($('fx').checked ? -1 : 1),0,0,0,val('sy') * ($('fy').checked ? -1 : 1),0,0,0,1];
  const M = mul(T, mul(C, mul(R, mul(Sh, mul(S, Ci)))));
  M.forEach((v, i) => mCells[i].value = +v.toFixed(4));
  render();
}
function resetGeo() {
  ['tx','ty','rot','shx','shy'].forEach(id => $(id).value = 0);
  ['sx','sy'].forEach(id => $(id).value = 1);
  $('fx').checked = $('fy').checked = false; setMatrixFromSliders();
}

// ---------- rendering pipeline: geometry -> colour -> convolution ----------
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
function render() {
  if (!srcData) return;
  const w = src.width, h = src.height, M = mCells.map(c => parseFloat(c.value) || 0);
  inv = inv3(M); $('msg').textContent = inv ? '' : 'This matrix has no inverse (determinant is 0), so the image cannot be mapped.';
  const o = octx.createImageData(w, h), s = srcData.data, d = o.data;
  if (inv) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.round(inv[0]*x + inv[1]*y + inv[2]), sy = Math.round(inv[3]*x + inv[4]*y + inv[5]);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
    const p = (y*w + x) * 4, q = (sy*w + sx) * 4;
    d[p] = s[q]; d[p+1] = s[q+1]; d[p+2] = s[q+2]; d[p+3] = s[q+3];
  }
  colour(d); convolve(d, w, h);
  octx.putImageData(o, 0, 0);
}
function colour(d) {
  const t = $('cpreset').value, m = COLORS[t], b = val('bright'), c = val('contrast');
  const f = (259 * (c + 255)) / (255 * (259 - c));
  for (let p = 0; p < d.length; p += 4) {
    let r = d[p], g = d[p+1], bl = d[p+2];
    if (t === 'invert') { r = 255 - r; g = 255 - g; bl = 255 - bl; }
    else if (m) { const R = m[0]*r + m[1]*g + m[2]*bl, G = m[3]*r + m[4]*g + m[5]*bl, B = m[6]*r + m[7]*g + m[8]*bl; r = R; g = G; bl = B; }
    d[p] = clamp(f * (r - 128) + 128 + b); d[p+1] = clamp(f * (g - 128) + 128 + b); d[p+2] = clamp(f * (bl - 128) + 128 + b);
  }
}
function convolve(d, w, h) {
  const k = kCells.map(c => parseFloat(c.value) || 0), div = parseFloat($('kdiv').value) || 1, bias = parseFloat($('kbias').value) || 0;
  if (k.join() === '0,0,0,0,1,0,0,0,0' && div === 1 && bias === 0) return;
  const copy = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = Math.min(w-1, Math.max(0, x+i)), yy = Math.min(h-1, Math.max(0, y+j)), q = (yy*w + xx) * 4, kv = k[(j+1)*3 + i + 1];
      r += copy[q]*kv; g += copy[q+1]*kv; b += copy[q+2]*kv;
    }
    const p = (y*w + x) * 4;
    d[p] = clamp(r/div + bias); d[p+1] = clamp(g/div + bias); d[p+2] = clamp(b/div + bias);
  }
}

// ---------- image loading ----------
function loadImage(img) {
  const sc = Math.min(1, MAXW / img.width);
  src.width = orig.width = out.width = Math.round(img.width * sc);
  src.height = orig.height = out.height = Math.round(img.height * sc);
  sctx.drawImage(img, 0, 0, src.width, src.height); ictx.drawImage(src, 0, 0);
  srcData = sctx.getImageData(0, 0, src.width, src.height);
  setMatrixFromSliders();
}

function sample() {
  const c = document.createElement('canvas'); c.width = 480; c.height = 320;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 480, 320);
  gr.addColorStop(0, '#2b4bff'); gr.addColorStop(.5, '#ffb703'); gr.addColorStop(1, '#e63946');
  g.fillStyle = gr; g.fillRect(0, 0, 480, 320);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(150, 160, 80, 0, 7); g.fill();
  g.fillStyle = '#14202b'; g.fillRect(260, 70, 150, 150);
  g.fillStyle = '#fff'; g.font = 'bold 40px Georgia'; g.fillText('MATRIX', 150, 280);
  loadImage(c);
}
$('file').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image(); img.onload = () => { loadImage(img); URL.revokeObjectURL(img.src); };
  img.onerror = () => $('msg').textContent = 'That file could not be read as an image.';
  img.src = URL.createObjectURL(f);
});
$('sample').onclick = sample;
$('resetGeo').onclick = resetGeo;
['tx','ty','rot','sx','sy','shx','shy','fx','fy'].forEach(id => $(id).addEventListener('input', setMatrixFromSliders));
mCells.forEach(c => c.addEventListener('input', render));
['cpreset','bright','contrast','kdiv','kbias'].forEach(id => $(id).addEventListener('input', render));
kCells.forEach(c => c.addEventListener('input', render));
kp.addEventListener('change', () => { applyKernelPreset(); render(); });
$('download').onclick = () => { const a = document.createElement('a'); a.download = 'result.png'; a.href = out.toDataURL('image/png'); a.click(); };

// ---------- pixel inspector ----------
out.addEventListener('mousemove', e => {
  if (!srcData) return;
  const r = out.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) * out.width / r.width), y = Math.floor((e.clientY - r.top) * out.height / r.height);
  const p = octx.getImageData(x, y, 1, 1).data;
  let from = 'n/a';
  if (inv) from = `(${Math.round(inv[0]*x + inv[1]*y + inv[2])}, ${Math.round(inv[3]*x + inv[4]*y + inv[5])})`;
  $('inspect').textContent = `Result pixel (${x}, ${y}) = RGB(${p[0]}, ${p[1]}, ${p[2]}), taken from original pixel ${from}`;
});

// ---------- saved presets (IndexedDB) ----------
const IDS = ['tx','ty','rot','sx','sy','shx','shy','cpreset','bright','contrast','kpreset','kdiv','kbias',
  ...Array.from({length: 9}, (_, i) => 'm' + i), ...Array.from({length: 9}, (_, i) => 'k' + i)];
async function listPresets() {
  const ul = $('presets'); ul.textContent = '';
  try {
    const all = await DB.all();
    if (!all.length) { ul.innerHTML = '<li>No presets yet. Set up a transform and save it.</li>'; return; }
    all.forEach(p => {
      const li = document.createElement('li'), name = document.createElement('span');
      name.textContent = p.name;
      const load = document.createElement('button'), del = document.createElement('button');
      load.textContent = 'Load'; del.textContent = 'Delete'; load.className = del.className = 'ghost';
      load.onclick = () => {
        IDS.forEach(id => { if (p.state[id] !== undefined) $(id).value = p.state[id]; });
        $('fx').checked = p.state.fx; $('fy').checked = p.state.fy; render();
      };
      del.onclick = async () => { await DB.remove(p.id); listPresets(); };
      li.append(name, load, del); ul.appendChild(li);
    });
  } catch (e) { ul.innerHTML = '<li>Saved presets are unavailable in this browser.</li>'; }
}
$('save').onclick = async () => {
  const name = $('pname').value.trim(); if (!name) { $('msg').textContent = 'Enter a name for the preset.'; return; }
  const state = {}; IDS.forEach(id => state[id] = $(id).value); state.fx = $('fx').checked; state.fy = $('fy').checked;
  await DB.add({ name, state, time: Date.now() }); $('pname').value = ''; $('msg').textContent = ''; listPresets();
};

applyKernelPreset(); listPresets(); sample();
