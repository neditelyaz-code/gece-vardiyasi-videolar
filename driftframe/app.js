/* Driftframe: camera moves + free AI video (Wan 2.2 on Hugging Face). */
/* ---------------- Presets ---------------- */
const ease = {
  inOut: t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2,
  out: t => 1 - Math.pow(1 - t, 3),
  inExpo: t => t === 0 ? 0 : Math.pow(2, 10*t - 10),
};
// Each move returns a camera: s (zoom), x/y (shift as a fraction of frame), r (roll, radians),
// v (vertigo amount: far layers grow, near layers shrink).
const PRESETS = [
  { id: 'dolly-in', phrase: 'the camera slowly dollies in toward the subject',  name: 'Dolly In',   icon: '⊕', desc: 'Push slowly toward the subject',
    cam: (t, k) => ({ s: 1 + .35*k*ease.inOut(t) }) },
  { id: 'dolly-out', phrase: 'the camera slowly pulls back to reveal the wider scene', name: 'Dolly Out',  icon: '⊖', desc: 'Pull back to reveal',
    cam: (t, k) => ({ s: 1 + .35*k*(1 - ease.inOut(t)) }) },
  { id: 'crash', phrase: 'a sudden fast crash zoom into the subject',     name: 'Crash Zoom', icon: '✸', desc: 'Sudden fast punch-in',
    cam: (t, k) => ({ s: 1 + .9*k*ease.inExpo(t) }) },
  { id: 'pan-left', phrase: 'the camera pans smoothly to the left',  name: 'Pan Left',   icon: '←', desc: 'Sideways track to the left',
    cam: (t, k) => ({ s: 1.05, x: .09*k*(ease.inOut(t) - .5) }) },
  { id: 'pan-right', phrase: 'the camera pans smoothly to the right', name: 'Pan Right',  icon: '→', desc: 'Sideways track to the right',
    cam: (t, k) => ({ s: 1.05, x: -.09*k*(ease.inOut(t) - .5) }) },
  { id: 'crane-up', phrase: 'the camera cranes upward, rising above the scene',  name: 'Crane Up',   icon: '↑', desc: 'Rise up and over the scene',
    cam: (t, k) => ({ s: 1.05 + .08*k*ease.inOut(t), y: .08*k*(ease.inOut(t) - .5) }) },
  { id: 'orbit', phrase: 'the camera orbits around the subject in a smooth arc',     name: 'Orbit',      icon: '↻', desc: 'Arc around with a slight lean',
    cam: (t, k) => { const a = ease.inOut(t)*Math.PI; return { s: 1.08, x: -.08*k*Math.cos(a), r: .035*k*Math.sin(a) }; } },
  { id: 'handheld', phrase: 'handheld camera with subtle natural shake',  name: 'Handheld',   icon: '≋', desc: 'Organic, documentary shake',
    cam: (t, k, sec) => ({ s: 1.06,
      x: .006*k*(Math.sin(sec*2.1) + .6*Math.sin(sec*5.3 + 1) + .3*Math.sin(sec*11.7)),
      y: .006*k*(Math.sin(sec*1.7 + 2) + .5*Math.sin(sec*6.1) + .3*Math.sin(sec*13.3 + 3)),
      r: .006*k*Math.sin(sec*1.3 + .5) }) },
  { id: 'dutch', phrase: 'the camera rolls into a tilted dutch angle',     name: 'Dutch Roll', icon: '⟲', desc: 'Tilt the horizon for unease',
    cam: (t, k) => ({ s: 1.04 + .06*k*ease.inOut(t), r: .14*k*ease.inOut(t) }) },
  { id: 'vertigo', phrase: 'dolly zoom vertigo effect, the background stretches while the subject stays the same size',   name: 'Vertigo',    icon: '◎', desc: 'Dolly zoom: background swells',
    cam: (t, k) => ({ s: 1.02, v: .5*k*ease.inOut(t) }) },
];

/* ---------------- Seeded helpers ---------------- */
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise1D(rand) {
  const pts = Array.from({ length: 256 }, rand);
  return x => { const i = Math.floor(x), f = x - i, a = pts[((i % 256) + 256) % 256], b = pts[(((i + 1) % 256) + 256) % 256];
    const u = f*f*(3 - 2*f); return a + (b - a)*u; };
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

/* ---------------- Procedural scene from prompt ---------------- */
function buildScene(prompt) {
  const p = prompt.toLowerCase();
  const has = (...w) => w.some(x => p.includes(x));
  const rand = rng(hashStr(p || 'default'));
  const n = noise1D(rand);
  const theme = {
    night: has('night', 'star', 'moon', 'midnight', 'galaxy'),
    sunset: has('sunset', 'dusk', 'golden', 'sunrise', 'dawn'),
    ocean: has('ocean', 'sea', 'lake', 'beach', 'water', 'coast'),
    city: has('city', 'skyline', 'urban', 'neon', 'tower', 'street'),
    forest: has('forest', 'tree', 'woods', 'pine', 'jungle'),
    snow: has('snow', 'winter', 'ice', 'frozen', 'arctic'),
    desert: has('desert', 'dune', 'sand', 'sahara'),
    mist: has('mist', 'fog', 'haze', 'misty', 'foggy'),
  };
  let hue = Math.floor(rand()*360);
  if (theme.sunset) hue = 18 + rand()*20;
  if (theme.night) hue = 225 + rand()*30;
  if (theme.desert) hue = 30 + rand()*12;
  if (theme.snow) hue = 200 + rand()*20;

  const sky = theme.night
    ? [hsl(hue, 55, 6), hsl(hue + 20, 45, 18)]
    : theme.sunset ? [hsl(hue + 230, 45, 28), hsl(hue, 90, 62)]
    : theme.snow ? [hsl(hue, 40, 70), hsl(hue, 30, 92)]
    : [hsl(hue, 55, 45), hsl(hue + 25, 60, 78)];

  const sun = theme.night
    ? { x: .72, y: .22, r: .045, color: '#f4f1e6', glow: '#f4f1e655' }
    : { x: .3 + rand()*.4, y: theme.sunset ? .55 : .25, r: .07, color: theme.sunset ? '#ffd27a' : '#fff6d8', glow: theme.sunset ? '#ff8a4c66' : '#ffffff44' };

  const stars = theme.night ? Array.from({ length: 160 }, () => ({ x: rand(), y: rand()*.7, r: rand()*1.4 + .3, ph: rand()*6.28 })) : [];
  const layers = [];
  const count = 4;
  for (let i = 0; i < count; i++) {
    const depth = i / (count - 1); // 0 far .. 1 near
    const base = .48 + depth*.2 + (theme.ocean ? -.06 : 0);
    const light = theme.night ? 10 + (1 - depth)*14 : theme.snow ? 78 - depth*35 : 62 - depth*42;
    const lh = theme.desert ? 32 : theme.forest ? 140 + depth*10 : theme.snow ? 210 : hue + 10 + depth*15;
    const sat = theme.desert ? 55 : theme.snow ? 18 : 35;
    layers.push({ depth, kind: theme.desert ? 'dune' : 'ridge', base, amp: theme.desert ? .05 : .16 - depth*.06,
      freq: 2 + depth*3, off: rand()*100, color: hsl(lh, sat, light), snowcap: theme.snow && depth < .5,
      trees: theme.forest && depth > .3, fog: (theme.mist || theme.snow) && depth < 1 });
    if (theme.ocean && i === 1) layers.push({ depth: .55, kind: 'water', base: .66, color: theme.night ? hsl(hue, 45, 14) : hsl(hue + 180*(!theme.sunset) + (theme.sunset ? 0 : 0), 50, theme.sunset ? 40 : 38) });
    if (theme.city && i === 1) layers.push({ depth: .5, kind: 'city', base: .7, off: rand()*1000, color: theme.night ? '#0b0b14' : hsl(hue, 15, 22), seed: hashStr(p) });
  }
  layers.sort((a, b) => a.depth - b.depth);
  return { sky, sun, stars, layers, noise: n, theme, flakes: theme.snow ? Array.from({ length: 120 }, () => ({ x: rand(), y: rand(), s: rand()*.6 + .4 })) : [] };
}

function layerTransform(ctx, W, H, cam, depth) {
  const d = depth;
  let s = 1 + (cam.s - 1)*(.35 + .65*d);
  if (cam.v) s *= 1 + cam.v*(.5 - d)*1.4;
  ctx.translate(W/2 + (cam.x || 0)*W*(.25 + .75*d), H/2 + (cam.y || 0)*H*(.25 + .75*d));
  ctx.rotate(cam.r || 0);
  ctx.scale(s, s);
  ctx.translate(-W/2, -H/2);
}

function drawScene(ctx, W, H, scene, cam, sec) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, scene.sky[0]); g.addColorStop(1, scene.sky[1]);
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();

  ctx.save(); layerTransform(ctx, W, H, cam, 0);
  for (const st of scene.stars) {
    ctx.globalAlpha = .45 + .55*Math.abs(Math.sin(sec*1.3 + st.ph));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(st.x*W*1.4 - W*.2, st.y*H, st.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sn = scene.sun, R = sn.r*Math.min(W, H)*1.6;
  const glow = ctx.createRadialGradient(sn.x*W, sn.y*H, R*.2, sn.x*W, sn.y*H, R*4);
  glow.addColorStop(0, sn.glow); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.fillRect(-W, -H, W*3, H*3);
  ctx.fillStyle = sn.color; ctx.beginPath(); ctx.arc(sn.x*W, sn.y*H, R, 0, 6.29); ctx.fill();
  ctx.restore();

  for (const L of scene.layers) {
    ctx.save(); layerTransform(ctx, W, H, cam, L.depth);
    const x0 = -W*.8, x1 = W*1.8;
    if (L.kind === 'ridge' || L.kind === 'dune') {
      const pts = [];
      for (let x = x0; x <= x1; x += W/120) {
        const u = x/W*L.freq + L.off;
        let y = L.kind === 'dune'
          ? Math.sin(u*1.3) *.5 + .5*scene.noise(u*.7)
          : scene.noise(u) + .5*scene.noise(u*2.1 + 9) + .25*scene.noise(u*4.3 + 3);
        pts.push([x, H*(L.base - L.amp*y)]);
      }
      ctx.beginPath(); ctx.moveTo(x0, H*2);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(x1, H*2); ctx.closePath(); ctx.fillStyle = L.color; ctx.fill();
      if (L.snowcap) {
        ctx.save(); ctx.clip();
        ctx.fillStyle = '#ffffffcc';
        const lim = H*(L.base - L.amp*1.05);
        ctx.fillRect(x0, -H, x1 - x0, lim + H);
        ctx.restore();
      }
      if (L.trees) {
        ctx.fillStyle = hsl(140, 30, 8 + (1 - L.depth)*10);
        for (let i = 0; i < pts.length; i += 2) {
          const [x, y] = pts[i]; const h = H*(.03 + .05*L.depth)*(.7 + .6*scene.noise(i*.7));
          ctx.beginPath(); ctx.moveTo(x - h*.28, y + 4); ctx.lineTo(x, y - h); ctx.lineTo(x + h*.28, y + 4); ctx.fill();
        }
      }
      if (L.fog) {
        const fg = ctx.createLinearGradient(0, H*(L.base - .05), 0, H*(L.base + .12));
        fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, scene.theme.night ? 'rgba(120,130,170,.18)' : 'rgba(255,255,255,.28)');
        ctx.fillStyle = fg; ctx.fillRect(x0, H*(L.base - .05), x1 - x0, H*.3);
      }
    } else if (L.kind === 'water') {
      ctx.fillStyle = L.color; ctx.fillRect(x0, H*L.base, x1 - x0, H*1.5);
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 26; i++) {
        const y = H*(L.base + .015 + i*.013), ph = sec*1.6 + i;
        const xs = (scene.sun.x*W) + Math.sin(ph)*W*.04, w = W*(.05 + .12*(1 - i/26));
        ctx.globalAlpha = .6*(1 - i/30); ctx.beginPath(); ctx.moveTo(xs - w, y); ctx.lineTo(xs + w, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (L.kind === 'city') {
      const r = rng(L.seed);
      let x = x0;
      while (x < x1) {
        const bw = W*(.025 + r()*.05), bh = H*(.08 + r()*.28);
        ctx.fillStyle = L.color; ctx.fillRect(x, H*L.base - bh, bw, bh + H);
        ctx.fillStyle = scene.theme.night ? '#ffd88a' : 'rgba(255,255,255,.25)';
        for (let wy = H*L.base - bh + 6; wy < H*L.base - 4; wy += 9)
          for (let wx = x + 4; wx < x + bw - 4; wx += 7)
            if (r() < (scene.theme.night ? .35 : .15)) ctx.fillRect(wx, wy, 3, 4);
        x += bw + W*.004;
      }
    }
    ctx.restore();
  }

  if (scene.flakes.length) {
    ctx.fillStyle = '#fff';
    for (const f of scene.flakes) {
      const y = ((f.y + sec*.06*f.s) % 1)*H, x = (f.x*W + Math.sin(sec + f.y*10)*12);
      ctx.globalAlpha = .8*f.s; ctx.beginPath(); ctx.arc(x, y, 1.6*f.s + .4, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawImage(ctx, W, H, img, cam) {
  const ratio = Math.max(W/H, H/W), r = Math.abs(cam.r || 0);
  const need = Math.cos(r) + ratio*Math.sin(r) + 2*Math.max(Math.abs(cam.x || 0), Math.abs(cam.y || 0));
  let s = Math.max(cam.s*(1 + (cam.v || 0)*.6), need);
  const cover = Math.max(W/img.width, H/img.height);
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.translate(W/2 + (cam.x || 0)*W, H/2 + (cam.y || 0)*H);
  ctx.rotate(cam.r || 0); ctx.scale(s*cover, s*cover);
  ctx.drawImage(img, -img.width/2, -img.height/2);
  ctx.restore();
}

function vignette(ctx, W, H) {
  const g = ctx.createRadialGradient(W/2, H/2, Math.min(W, H)*.35, W/2, H/2, Math.max(W, H)*.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}


/* ---------------- App state ---------------- */
const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const SIZES = { '16:9': [960, 540], '9:16': [540, 960], '1:1': [720, 720] };
// FLUX sizes must be multiples of 32; Wan resizes inside the Space.
const FLUX_SIZES = { '16:9': [1024, 576], '9:16': [576, 1024], '1:1': [768, 768] };
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} },
};
const state = { preset: PRESETS[0], aspect: '16:9', duration: 5, intensity: .6, image: null, imageURL: null,
  scene: null, rendering: false, busy: false, engine: store.get('df_engine') || 'ai' };

const setStatus = s => { $('status').textContent = s; };
const setBar = p => { $('bar').style.width = Math.max(0, Math.min(100, p)) + '%'; };
function setSize() { const [w, h] = SIZES[state.aspect]; canvas.width = w; canvas.height = h; }
function refreshScene() { state.scene = buildScene($('prompt').value); }

function renderFrame(t, sec) {
  const W = canvas.width, H = canvas.height;
  const cam = Object.assign({ s: 1, x: 0, y: 0, r: 0, v: 0 }, state.preset.cam(t, state.intensity, sec));
  if (state.image) drawImage(ctx, W, H, state.image, cam);
  else drawScene(ctx, W, H, state.scene, cam, sec);
  vignette(ctx, W, H);
}
let start = performance.now();
function loop(now) {
  if (!state.rendering && !canvas.hidden) {
    const sec = (now - start) / 1000, cycle = state.duration + .8;
    renderFrame(Math.min(1, (sec % cycle) / state.duration), sec);
  }
  requestAnimationFrame(loop);
}

/* ---------------- Viewer ---------------- */
function showPreview() {
  $('result').pause(); $('result').hidden = true; $('frame').hidden = true; canvas.hidden = false;
  $('backToPreview').hidden = true;
  $('tag').textContent = state.image ? 'Preview · your photo' : (state.engine === 'ai' ? 'Preview · camera move' : 'Preview');
}
function showFrame(url) {
  canvas.hidden = true; $('result').hidden = true; $('frame').src = url; $('frame').hidden = false;
  $('tag').textContent = 'First frame by AI'; $('backToPreview').hidden = true;
}
function showResult(url) {
  canvas.hidden = true; $('frame').hidden = true;
  const v = $('result'); v.src = url; v.hidden = false; v.muted = true; v.play().catch(() => {});
  $('tag').textContent = 'Your video'; $('backToPreview').hidden = false;
}
$('backToPreview').onclick = showPreview;

/* ---------------- Controls ---------------- */
$('moves').innerHTML = PRESETS.map((p, i) =>
  `<button class="move${i ? '' : ' on'}" data-i="${i}"><b><span>${p.icon}</span>${p.name}</b><small>${p.desc}</small></button>`).join('');
$('moves').onclick = e => {
  const b = e.target.closest('.move'); if (!b || state.busy) return;
  state.preset = PRESETS[+b.dataset.i];
  document.querySelectorAll('.move').forEach(x => x.classList.toggle('on', x === b));
  start = performance.now(); showPreview();
};

function segment(id, apply) {
  const el = $(id);
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b || state.busy) return;
    [...el.children].forEach(c => c.classList.toggle('on', c === b));
    apply(b.dataset.v); start = performance.now();
  };
}
segment('aspect', v => { state.aspect = v; setSize(); showPreview(); });
segment('duration', v => { state.duration = +v; });
segment('engine', v => { state.engine = v; store.set('df_engine', v); updateEngine(); showPreview(); });
function updateEngine() {
  [...$('engine').children].forEach(c => c.classList.toggle('on', c.dataset.v === state.engine));
  const ai = state.engine === 'ai';
  $('engineHint').innerHTML = ai
    ? 'Real AI video, made on free Hugging Face servers. About 1–2 minutes per video. ' +
      (store.get('df_hf_token') ? 'Your free key is saved.' : 'Tip: add a <a href="#" id="hintKey">free key</a> for more videos per day.')
    : 'Moves the camera over your photo or a drawn scene, right on your phone. Instant, unlimited, no AI.';
  const hk = $('hintKey'); if (hk) hk.onclick = e => { e.preventDefault(); openSettings(); };
  $('generate').textContent = ai ? 'Generate AI video' : 'Make quick video';
}

const IDEAS = ['A lighthouse on a cliff at sunset, waves crashing below', 'Neon city street at night in the rain',
  'A red fox running through a snowy forest', 'Astronaut walking on a glowing alien desert', 'Hot air balloons over misty mountains at dawn',
  'A cozy cabin by a lake under the stars'];
$('ideas').innerHTML = IDEAS.map((s, i) => `<button class="chip" data-i="${i}">${s}</button>`).join('');
$('ideas').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; $('prompt').value = IDEAS[+c.dataset.i]; refreshScene(); };
let promptTimer;
$('prompt').oninput = () => { store.set('df_prompt', $('prompt').value); clearTimeout(promptTimer); promptTimer = setTimeout(refreshScene, 200); };
if (store.get('df_prompt')) $('prompt').value = store.get('df_prompt');

// Photo
$('pick').onclick = () => $('file').click();
$('file').onchange = () => { const f = $('file').files[0]; $('file').value = ''; if (f) loadImage(f); };
function loadImage(f) {
  if (!f.type.startsWith('image/')) return setStatus('That file is not a photo.');
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    if (state.imageURL) URL.revokeObjectURL(state.imageURL);
    state.image = img; state.imageURL = url;
    $('thumb').style.backgroundImage = `url("${url}")`; $('unpick').hidden = false; $('pick').textContent = 'Change photo';
    showPreview();
  };
  img.onerror = () => setStatus('Could not open that photo.');
  img.src = url;
}
$('unpick').onclick = () => {
  if (state.imageURL) URL.revokeObjectURL(state.imageURL);
  state.image = null; state.imageURL = null;
  $('thumb').style.backgroundImage = ''; $('unpick').hidden = true; $('pick').textContent = 'Choose photo';
  showPreview();
};

// Settings / key
function openSettings() { $('token').value = store.get('df_hf_token') || ''; try { $('settings').showModal(); } catch { $('settings').setAttribute('open', ''); } }
$('openSettings').onclick = openSettings;
$('closeSettings').onclick = () => $('settings').close();
$('saveToken').onclick = () => {
  const v = $('token').value.trim();
  if (v && !/^hf_[A-Za-z0-9]{10,}$/.test(v)) { alertBox('That does not look like a Hugging Face key. It should start with hf_.'); return; }
  store.set('df_hf_token', v); $('settings').close(); updateEngine(); hideAlert();
  setStatus(v ? 'Key saved. You can generate more AI videos each day now.' : 'Key removed.');
};

// Views
document.querySelector('header').addEventListener('click', e => {
  const b = e.target.closest('.tab[data-view]'); if (!b) return;
  document.querySelectorAll('.tab[data-view]').forEach(x => x.classList.toggle('on', x === b));
  $('view-create').hidden = b.dataset.view !== 'create';
  $('view-library').hidden = b.dataset.view !== 'library';
  document.querySelector('.go').hidden = b.dataset.view !== 'create';
  if (b.dataset.view === 'library') window.scrollTo(0, 0);
});

/* ---------------- Alerts ---------------- */
function hideAlert() { $('alert').hidden = true; $('alert').innerHTML = ''; }
function alertBox(text, actions = []) {
  const a = $('alert'); a.hidden = false; a.innerHTML = '';
  const p = document.createElement('p'); p.textContent = text; a.appendChild(p);
  if (actions.length) {
    const row = document.createElement('div'); row.className = 'row2';
    for (const [label, fn] of actions) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = label; b.onclick = fn; row.appendChild(b); }
    a.appendChild(row);
  }
}

/* ---------------- Generate ---------------- */
function lockUI(on) { state.busy = on; $('generate').disabled = on; }
$('generate').onclick = async () => {
  if (state.busy) return;
  hideAlert(); lockUI(true);
  try {
    if (state.engine === 'ai') await generateAI(); else await renderQuick();
  } catch (err) {
    handleError(err);
  } finally {
    state.rendering = false; lockUI(false); setBar(0);
  }
};

function handleError(err) {
  const msg = String((err && err.message) || err || 'Unknown error');
  showPreview();
  if (err && err.quota) {
    setStatus('The free AI limit for now is used up.');
    alertBox(store.get('df_hf_token')
      ? 'Your free daily AI allowance is used up. It refills about 24 hours after you first used it today. Meanwhile you can make a quick video on your phone.'
      : 'The free AI servers only allow a few videos per internet connection without a key. Add a free key (takes about a minute) to get more each day, or make a quick video on your phone now.',
      [...(store.get('df_hf_token') ? [] : [['Add free key', openSettings]]), ['Make quick video instead', quickInstead]]);
  } else if (state.engine === 'ai') {
    setStatus('The AI video could not be made.');
    alertBox(msg, [['Try again', () => $('generate').click()], ['Make quick video instead', quickInstead]]);
  } else {
    setStatus('The video could not be made: ' + msg);
  }
}
function quickInstead() {
  state.engine = 'camera'; store.set('df_engine', 'camera'); updateEngine(); hideAlert(); $('generate').click();
}

/* ---------------- Quick engine (on the phone) ---------------- */
function pickMime() {
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return window.MediaRecorder && types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
}
async function renderQuick() {
  const mime = pickMime();
  if (!mime || !canvas.captureStream) throw new Error('This browser cannot record video. Try Chrome or an up-to-date Safari.');
  showPreview(); state.rendering = true; $('tag').textContent = 'Recording…';
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(r => rec.onstop = r);
  const dur = state.duration * 1000;
  renderFrame(0, 0); rec.start(250);
  const t0 = performance.now();
  await new Promise(resolve => {
    (function step(now) {
      const el = now - t0, t = Math.min(1, el / dur);
      renderFrame(t, el / 1000); setBar(t * 100); setStatus(`Recording… ${Math.ceil((dur - el) / 1000)} s`);
      t < 1 ? requestAnimationFrame(step) : resolve();
    })(t0);
  });
  await new Promise(r => setTimeout(r, 150));
  rec.stop(); await done; stream.getTracks().forEach(tr => tr.stop());
  const type = mime.split(';')[0], blob = new Blob(chunks, { type });
  await saveClip({ engine: 'Quick', blob, type, prompt: state.image ? 'Your photo' : $('prompt').value, thumb: canvas.toDataURL('image/jpeg', .6) });
  state.rendering = false; start = performance.now();
  showResult(URL.createObjectURL(blob));
  setStatus(`Done · ${state.duration} s video saved to your Library.`);
}

/* ---------------- AI engine (free Hugging Face Spaces) ---------------- */
const GRADIO_CLIENT = 'https://cdn.jsdelivr.net/npm/@gradio/client@2.9.0/dist/index.min.js';
const NEGATIVE = 'blurry, low quality, distorted, deformed, static, frozen frame, subtitles, watermark, text, jpeg artifacts';
const IMAGE_SPACE = 'black-forest-labs/FLUX.1-schnell';
// Image-to-video Spaces running Alibaba's open Wan 2.2 model. The second is a backup if the first is down.
const VIDEO_SPACES = [
  { id: 'zerogpu-aoti/wan2-2-fp8da-aoti-faster',
    args: (img, prompt, sec) => ({ input_image: img, prompt, steps: 4, negative_prompt: NEGATIVE, duration_seconds: sec,
      guidance_scale: 1, guidance_scale_2: 1, seed: 42, randomize_seed: true }) },
  { id: 'r3gm/wan2-2-fp8da-aoti-preview',
    args: (img, prompt, sec) => ({ input_image: img, last_image: null, prompt, steps: 4, negative_prompt: NEGATIVE,
      duration_seconds: sec, randomize_seed: true }) },
];
let gradio = null;

class QuotaError extends Error { constructor(m) { super(m); this.quota = true; } }
const isQuota = m => /quota|runs limit|exceeded|limit reached|rate limit/i.test(m || '');
const fileUrl = out => {
  for (const o of out || []) { const u = o && ((o.video && o.video.url) || o.url); if (u) return u; }
  return null;
};

// Runs one job on a Space. Retries when the Space loses the session (it runs several servers).
async function runSpace(spaceId, endpoint, args, label, barFrom, barTo) {
  const token = store.get('df_hf_token');
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let app;
    try { app = await gradio.Client.connect(spaceId, token ? { token, events: ['data', 'status'] } : { events: ['data', 'status'] }); }
    catch (e) { lastErr = new Error(`Could not reach the ${label} server (${(e && e.message) || e}).`); continue; }
    const job = app.submit(endpoint, args);
    let lost = false;
    for await (const msg of job) {
      if (msg.type === 'status') {
        if (isQuota(msg.title) && msg.message) throw new QuotaError(msg.message);
        if (msg.stage === 'error') {
          if (msg.session_not_found) { lost = true; break; }
          const m = msg.message || '';
          if (isQuota(m)) throw new QuotaError(m);
          throw new Error(m || `The ${label} server stopped without saying why. This usually means the free limit is used up.`);
        }
        if (msg.stage === 'pending' && msg.position != null && msg.position > 0) {
          setStatus(`${label}: waiting in line, ${msg.position} ahead of you` + (msg.eta ? ` (about ${Math.round(msg.eta)} s)` : ''));
        } else {
          const p = msg.progress_data && msg.progress_data[0];
          if (p && p.length) setBar(barFrom + (barTo - barFrom) * p.index / p.length);
          setStatus(`${label}…` + (p && p.length ? ` step ${p.index} of ${p.length}` : ''));
        }
      } else if (msg.type === 'data') {
        return msg.data;
      }
    }
    lastErr = new Error(lost ? `The ${label} server lost track of the job.` : `The ${label} server returned nothing.`);
    if (lost && attempt < 3) setStatus(`${label}: reconnecting (${attempt + 1}/3)…`);
  }
  throw lastErr;
}

function drawnSceneBlob() {
  const c = document.createElement('canvas'); [c.width, c.height] = SIZES[state.aspect];
  drawScene(c.getContext('2d'), c.width, c.height, state.scene, { s: 1, x: 0, y: 0, r: 0, v: 0 }, 0);
  return new Promise(res => c.toBlob(res, 'image/jpeg', .92));
}
function photoBlob() {
  const c = document.createElement('canvas'), k = Math.min(1, 1280 / Math.max(state.image.width, state.image.height));
  c.width = Math.round(state.image.width * k); c.height = Math.round(state.image.height * k);
  c.getContext('2d').drawImage(state.image, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', .92));
}

async function generateAI() {
  const words = $('prompt').value.trim();
  if (!words && !state.image) { $('prompt').focus(); throw new Error('Type a few words about your video first.'); }
  const motion = `${words || 'the scene comes to life'}, ${state.preset.phrase}, cinematic, smooth natural motion`;
  const seconds = Math.min(state.duration, 5);
  setBar(3); setStatus('Starting…');
  gradio = gradio || await import(GRADIO_CLIENT).catch(() => { throw new Error('Could not load the AI connector. Check your internet connection.'); });

  // Step 1: the first frame. Your photo, or a picture drawn by FLUX from your words.
  let firstFrame, thumb;
  if (state.image) {
    firstFrame = gradio.handle_file(await photoBlob());
    thumb = canvas.toDataURL('image/jpeg', .6);
  } else {
    const [w, h] = FLUX_SIZES[state.aspect];
    try {
      const out = await runSpace(IMAGE_SPACE, '/infer',
        { prompt: `${words}, cinematic film still, highly detailed`, seed: 0, randomize_seed: true, width: w, height: h, num_inference_steps: 4 },
        'Step 1 of 2 · Drawing the first frame', 3, 25);
      const url = fileUrl(out);
      if (!url) throw new Error('No picture came back.');
      showFrame(url); thumb = url;
      firstFrame = gradio.handle_file(url);
    } catch (e) {
      if (e.quota) throw e;
      // The picture server failed: fall back to the drawn scene so the video can still be made.
      firstFrame = gradio.handle_file(await drawnSceneBlob());
      thumb = canvas.toDataURL('image/jpeg', .6);
    }
  }

  // Step 2: animate it with Wan 2.2.
  let out = null, lastErr = null;
  for (const sp of VIDEO_SPACES) {
    try {
      out = await runSpace(sp.id, '/generate_video', sp.args(firstFrame, motion, seconds), 'Step 2 of 2 · Making the video', 28, 96);
      if (fileUrl(out)) break;
    } catch (e) { if (e.quota) throw e; lastErr = e; out = null; }
  }
  const url = fileUrl(out);
  if (!url) throw lastErr || new Error('The video server returned nothing.');

  setStatus('Saving your video…'); setBar(98);
  let blob = null;
  try { const r = await fetch(url); if (r.ok) blob = await r.blob(); } catch {}
  await saveClip({ engine: 'AI', blob, type: 'video/mp4', remoteUrl: blob ? null : url, prompt: motion, thumb, seconds });
  showResult(blob ? URL.createObjectURL(blob) : url);
  setStatus(`Done · ${seconds} s AI video saved to your Library.`);
}

/* ---------------- Library (IndexedDB) ---------------- */
const db = (() => {
  let open;
  const get = () => open || (open = new Promise((res, rej) => {
    const r = indexedDB.open('driftframe', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const d = await get(); return new Promise((res, rej) => {
    const t = d.transaction('clips', mode), req = fn(t.objectStore('clips'));
    t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); }); };
  return { put: c => tx('readwrite', s => s.put(c)), del: id => tx('readwrite', s => s.delete(id)), all: () => tx('readonly', s => s.getAll()) };
})();

async function saveClip({ engine, blob, type, remoteUrl, prompt, thumb, seconds }) {
  const clip = { id: Date.now(), created: new Date().toISOString(), engine, preset: state.preset.name, aspect: state.aspect,
    duration: seconds || state.duration, prompt, thumb, blob: blob || undefined, remoteUrl: remoteUrl || undefined,
    ext: (type || '').includes('mp4') ? 'mp4' : 'webm' };
  try { await db.put(clip); } catch { setStatus('Could not save to the Library on this phone.'); }
  refreshLibrary();
}

const liveURLs = [];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function refreshLibrary() {
  liveURLs.splice(0).forEach(u => URL.revokeObjectURL(u));
  let clips = [];
  try { clips = (await db.all()).sort((a, b) => b.id - a.id); } catch {}
  $('count').textContent = clips.length ? ` (${clips.length})` : '';
  const el = $('library');
  if (!clips.length) { el.innerHTML = '<div class="empty">Your videos will appear here.</div>'; return; }
  el.innerHTML = clips.map(c => {
    const url = c.blob ? URL.createObjectURL(c.blob) : c.remoteUrl;
    if (c.blob) liveURLs.push(url);
    const thumb = c.thumb && c.thumb.startsWith('data:') ? c.thumb : '';
    return `<div class="clip" data-id="${c.id}">
      <video src="${esc(url)}" ${thumb ? `poster="${thumb}"` : ''} muted loop playsinline controls preload="metadata"></video>
      <div class="meta"><div class="t">${esc((c.engine === 'AI' ? 'AI · ' : 'Quick · ') + c.preset + ' · ' + c.duration + 's')}</div>
      <div class="s">${esc(c.prompt || '')}</div>
      <div class="acts"><button class="btn small" data-act="save">Save</button><button class="btn small ghost" data-act="del">Delete</button></div></div></div>`;
  }).join('');
}
$('library').onclick = async e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const id = +b.closest('.clip').dataset.id;
  const clip = (await db.all()).find(c => c.id === id); if (!clip) return;
  if (b.dataset.act === 'del') { await db.del(id); refreshLibrary(); return; }
  saveToPhone(clip);
};
async function saveToPhone(c) {
  const name = `driftframe-${c.id}.${c.ext || 'mp4'}`;
  let blob = c.blob;
  if (!blob && c.remoteUrl) { try { blob = await (await fetch(c.remoteUrl)).blob(); } catch {} }
  if (blob) {
    const file = new File([blob], name, { type: blob.type || 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } else if (c.remoteUrl) {
    window.open(c.remoteUrl, '_blank', 'noopener');
  }
}

/* ---------------- Install as an app ---------------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let deferredInstall = null;
if (!standalone) {
  if (isIOS) {
    $('installCard').hidden = false;
    $('installText').innerHTML = 'In Safari, tap the <b>Share</b> button, then <b>Add to Home Screen</b>. Driftframe then opens full screen like any other app.';
  }
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferredInstall = e;
    $('installCard').hidden = false; $('installBtn').hidden = false;
    $('installText').textContent = 'Install Driftframe to open it from your home screen like any other app.';
  });
  $('installBtn').onclick = async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => {}); deferredInstall = null; $('installCard').hidden = true;
  };
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ---------------- Start ---------------- */
setSize(); refreshScene(); updateEngine(); showPreview(); refreshLibrary(); requestAnimationFrame(loop);
