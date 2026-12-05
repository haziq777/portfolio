import * as THREE from 'three';

const INK = 0x4ee0b5, GOLD = 0x4ee0b5, STEEL = 0x6ea8ff;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

/* email assembled at runtime so scrapers don't harvest it from the HTML */
const mail = document.getElementById('mail');
mail.addEventListener('click', e => {
  const a = mail.dataset.u + '@' + mail.dataset.d;
  if (mail.dataset.on) return;               // second click follows the mailto link
  e.preventDefault(); mail.dataset.on = 1; mail.href = 'mailto:' + a; mail.textContent = a;
});
document.getElementById('yr').textContent = new Date().getFullYear();

/* ---------- reveal on scroll ---------- */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: .08 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

/* ---------- nav: highlight current section ---------- */
const links = [...document.querySelectorAll('#nav a')];
const spy = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
}), { rootMargin: '-40% 0px -55% 0px' });
links.forEach(a => { const s = document.querySelector(a.getAttribute('href')); if (s) spy.observe(s); });

/* ---------- scroll progress, cursor spotlight ---------- */
const bar = document.getElementById('progress'), spot = document.getElementById('spot');
addEventListener('scroll', () => {
  bar.style.transform = `scaleX(${scrollY / (document.documentElement.scrollHeight - innerHeight)})`;
}, { passive: true });
addEventListener('pointermove', e => { spot.style.setProperty('--mx', e.clientX + 'px'); spot.style.setProperty('--my', e.clientY + 'px'); });

/* ---------- project card light follows cursor ---------- */
document.querySelectorAll('.proj').forEach(el => el.addEventListener('pointermove', e => {
  const r = el.getBoundingClientRect();
  el.style.setProperty('--px', e.clientX - r.left + 'px'); el.style.setProperty('--py', e.clientY - r.top + 'px');
}));

/* ---------- magnetic buttons ---------- */
if (!reduced) document.querySelectorAll('.magnetic').forEach(b => {
  b.addEventListener('pointermove', e => {
    const r = b.getBoundingClientRect();
    b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .15}px,${(e.clientY - r.top - r.height / 2) * .25}px)`;
  });
  b.addEventListener('pointerleave', () => b.style.transform = '');
});

/* ---------- count-up numbers ---------- */
const fmt = (n, d) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const cu = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; cu.unobserve(e.target);
  const el = e.target, to = +el.dataset.to, d = +el.dataset.dec, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
  if (reduced) return;
  const t0 = performance.now();
  (function f(t) {
    const k = Math.min(1, (t - t0) / 1400), v = to * (1 - Math.pow(1 - k, 3));
    el.textContent = pre + fmt(v, d) + suf;
    if (k < 1) requestAnimationFrame(f);
  })(t0);
}), { threshold: .6 });
document.querySelectorAll('[data-to]').forEach(el => cu.observe(el));

const MARKS = [ // official UWA transcript, graded units
  ['BUSN5002', 'Fundamentals of Business Analytics', 85, 2025], ['BUSN5003', 'Data Storytelling', 76, 2025],
  ['BUSN5101', 'Programming for Business', 81, 2025], ['MGMT5660', 'Applied Project Management', 73, 2025],
  ['INMT5518', 'Supply Chain Analytics', 71, 2025], ['INMT5526', 'Business Intelligence', 82, 2025],
  ['MGMT5504', 'Data Analysis & Decision Making', 72, 2025], ['MKTG5504', 'Big Data in Marketing', 78, 2025],
  ['ACCT5432', 'Introductory Financial Accounting', 78, 2026], ['HRMT5502', 'People Analytics', 72, 2026],
  ['INMT5527', 'Process Mining and Analytics', 74, 2026], ['MKTG5502', 'Social Media Marketing', 77, 2026],
  ['BUSN5007', 'Business Analytics Industry Project (12 cp)', 82, 2026], ['MKTG5508', 'AI in Marketing', 77, 2026],
];

// plain 2D bar chart: shown when WebGL is unavailable or the 3D chart fails
function flatBars() {
  const panel = document.querySelector('.bars-3d'); if (!panel || panel.querySelector('.flat')) return;
  panel.classList.add('is-flat');
  const box = document.createElement('div'); box.className = 'flat';
  [...MARKS].sort((a, b) => b[2] - a[2]).forEach(([code, name, mark]) => {
    const r = document.createElement('div'); r.className = 'fr' + (mark >= 80 ? ' hd' : '');
    r.innerHTML = `<span>${code} · ${name}</span><div class="track"><i style="width:${(mark - 50) / 40 * 100}%"></i></div><b>${mark}</b>`;
    box.appendChild(r);
  });
  panel.appendChild(box);
}
function safe(fn) { try { fn(); } catch (err) { console.error('[portfolio] 3D scene failed:', err); return false; } return true; }

if (!webgl) {
  document.querySelectorAll('canvas').forEach(c => c.style.display = 'none');
  flatBars();
} else {
  document.fonts.ready.then(() => { if (!safe(skillsScene)) document.getElementById('skills-canvas').style.display = 'none'; });
  if (!safe(barsScene)) { document.getElementById('bars-canvas').style.display = 'none'; flatBars(); }
}

/* ---------- shared helpers ---------- */
function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  return r;
}
function fit(renderer, camera, canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}
// render only while the canvas is on screen
function visibleLoop(canvas, fn) {
  let on = true;
  new IntersectionObserver(e => on = e[0].isIntersecting).observe(canvas);
  const clock = new THREE.Clock();
  (function tick() { requestAnimationFrame(tick); if (on) fn(clock.getElapsedTime()); })();
}
// drag-to-rotate with inertia
function dragRotate(canvas) {
  const s = { x: 0, y: 0, vx: 0, vy: 0, down: false };
  let lx, ly;
  canvas.addEventListener('pointerdown', e => { s.down = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!s.down) return;
    s.vy = (e.clientX - lx) * .005; s.vx = (e.clientY - ly) * .005;
    lx = e.clientX; ly = e.clientY;
  });
  const up = () => s.down = false;
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  s.step = (auto = .002) => {
    s.y += s.vy; s.x += s.vx;
    s.vx *= .94; s.vy *= .94;
    if (!s.down && Math.abs(s.vy) < .0008 && !reduced) s.y += auto;
    s.x = Math.max(-1.2, Math.min(1.2, s.x));
  };
  return s;
}

/* ============ 2. SKILLS: grouped, filterable sphere ============ */
function skillsScene() {
  const canvas = document.getElementById('skills-canvas');
  const panel = canvas.closest('.panel'), tip = document.getElementById('sk-tip');
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
  camera.position.z = 16.5;

  const GROUPS = {
    tech: { name: 'Technology & automation', color: new THREE.Color(0x4ee0b5) },
    data: { name: 'Data & reporting', color: new THREE.Color(0x6ea8ff) },
    biz:  { name: 'Business analysis', color: new THREE.Color(0xe8ecf2) },
  };
  // ordered by group so each group occupies its own band of the sphere
  const skills = [
    ['tech', 'Python'], ['tech', 'SQL'], ['tech', 'Supabase'], ['tech', 'PostgreSQL'], ['tech', 'GitHub Actions'], ['tech', 'Git'],
    ['tech', 'Pandas'], ['tech', 'NumPy'], ['tech', 'Scikit-learn'], ['tech', 'Machine Learning'], ['tech', 'Automation'],
    ['tech', 'SPSS'], ['tech', 'Excel'], ['tech', 'QAD ERP'],
    ['data', 'Power BI'], ['data', 'Tableau'], ['data', 'Plotly'], ['data', 'Dashboards'], ['data', 'KPI Reporting'],
    ['data', 'Forecasting'], ['data', 'Data Integration'], ['data', 'Data Quality'],
    ['biz', 'Process Mining'], ['biz', 'Apromore'], ['biz', 'Process Improvement'], ['biz', 'Workflow Analysis'],
    ['biz', 'Requirements'], ['biz', 'Stakeholder Comms'], ['biz', 'Documentation'], ['biz', 'Problem Solving'],
  ];
  const R = 4.3, N = skills.length;
  const group = new THREE.Group(); scene.add(group);

  // label textures sized to the measured text so nothing is clipped
  const measure = document.createElement('canvas').getContext('2d');
  function makeSprite(text) {
    const font = '600 44px Inter, sans-serif';
    measure.font = font;
    const w = Math.ceil(measure.measureText(text).width) + 28, h = 64;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.fillText(text, w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    sp.userData.base = [.4 * w / h, .4];
    return sp;
  }
  const items = skills.map(([g, label], i) => {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * Math.PI * (3 - Math.sqrt(5));
    const sp = makeSprite(label);
    sp.position.set(Math.cos(t) * r * R, y * R, Math.sin(t) * r * R);
    group.add(sp);
    return { sp, g, label, k: 1, a: 1 };
  });

  // light structure: a few latitude / meridian rings + a faint particle shell
  const ringMat = new THREE.LineBasicMaterial({ color: 0x6ea8ff, transparent: true, opacity: .09 });
  const circle = (rad, seg = 96) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: seg }, (_, i) => {
    const a = i / seg * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0);
  }));
  [-60, -30, 0, 30, 60].forEach(d => {
    const l = new THREE.LineLoop(circle(R * Math.cos(d * Math.PI / 180)), ringMat);
    l.rotation.x = Math.PI / 2; l.position.y = R * Math.sin(d * Math.PI / 180); group.add(l);
  });
  [0, 30, 60, 90, 120, 150].forEach(d => { const l = new THREE.LineLoop(circle(R), ringMat); l.rotation.y = d * Math.PI / 180; group.add(l); });
  const dust = []; for (let i = 0; i < 260; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    dust.push(new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r).multiplyScalar(R * .99));
  }
  group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(dust), new THREE.PointsMaterial({ color: 0x6ea8ff, size: .035, transparent: true, opacity: .45 })));

  // filter by group
  let filter = null;
  const btns = [...panel.querySelectorAll('.sk-legend button')];
  btns.forEach(b => b.addEventListener('click', () => {
    filter = filter === b.dataset.g ? null : b.dataset.g;
    btns.forEach(x => x.classList.toggle('on', x.dataset.g === filter));
  }));

  // interaction
  const drag = dragRotate(canvas);
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(9, 9);
  let mx = 0, my = 0;
  const aim = e => {
    const r = canvas.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    mx = e.clientX - pr.left; my = e.clientY - pr.top;
  };
  canvas.addEventListener('pointermove', aim); canvas.addEventListener('pointerdown', aim);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ptr.set(9, 9); });

  const v = new THREE.Vector3(), tint = new THREE.Color();
  let last = null;
  visibleLoop(canvas, () => {
    fit(renderer, camera, canvas);
    const depth = it => { it.sp.getWorldPosition(v); return (v.z + R) / (2 * R); };   // 0 back → 1 front

    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(items.map(i => i.sp), false).map(h => items.find(i => i.sp === h.object))
      .find(i => depth(i) > .4 && (!filter || i.g === filter)) || null;

    drag.step(hit ? 0 : .003);                      // pause the spin while reading a label
    group.rotation.set(drag.x, drag.y, 0);

    items.forEach(it => {
      const d = depth(it), on = !filter || it.g === filter, isHit = it === hit;
      const targetA = on ? (isHit ? 1 : .1 + d * .9) : .07;
      const targetK = (.62 + d * .5) * (isHit ? 1.3 : 1) * (on ? 1 : .8);
      it.a += (targetA - it.a) * .15; it.k += (targetK - it.k) * .15;
      it.sp.material.opacity = it.a;
      tint.copy(GROUPS[it.g].color).lerp(new THREE.Color(0x3a465a), (1 - d) * .55);   // back labels fade toward slate
      it.sp.material.color.copy(tint);
      it.sp.scale.set(it.sp.userData.base[0] * it.k, it.sp.userData.base[1] * it.k, 1);
      it.sp.renderOrder = Math.round(d * 100) + (isHit ? 200 : 0);
    });

    if (hit !== last) {
      last = hit; canvas.style.cursor = hit ? 'pointer' : '';
      if (hit) tip.innerHTML = `${hit.label}<span>${GROUPS[hit.g].name}</span>`;
      tip.classList.toggle('on', !!hit);
    }
    if (hit) { tip.style.left = Math.min(mx + 16, panel.clientWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(8, my - tip.offsetHeight - 14) + 'px'; }
    renderer.render(scene, camera);
  });
}

/* ============ 3. EDUCATION: 3D bar chart of UWA marks ============ */
function barsScene() {
  const canvas = document.getElementById('bars-canvas');
  const panel = canvas.closest('.panel'), tip = document.getElementById('bar-tip');
  const data = MARKS;
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b1018, 15, 30);
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 100);
  camera.position.set(0, 5.6, 13.5);
  camera.lookAt(0, 1.6, 0);
  scene.add(new THREE.AmbientLight(0xffffff, .6));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(5, 9, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x6ea8ff, .8); rim.position.set(-6, 4, -6); scene.add(rim);

  const group = new THREE.Group(); scene.add(group);
  const H = m => (m - 50) * .13;                       // axis starts at 50

  function label(text, { size = 40, color = '#e8ecf2', weight = 600, w = 256, h = 80 } = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.font = `${weight} ${size}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.fillText(text, w / 2, h / 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    sp.scale.set(w / h * .42, .42, 1);
    return sp;
  }

  const layouts = {
    year: data.map((d, i) => {
      const k = data.filter((e, j) => e[3] === d[3] && j < i).length, n = data.filter(e => e[3] === d[3]).length;
      return { x: (k - (n - 1) / 2) * 1.3, z: d[3] === 2025 ? -1.5 : 1.5 };
    }),
    rank: (() => {
      const order = data.map((d, i) => i).sort((a, b) => data[b][2] - data[a][2] || a - b);
      const out = []; order.forEach((i, k) => out[i] = { x: (k - (data.length - 1) / 2) * 1.05, z: 0 });
      return out;
    })(),
  };
  let view = 'year';

  const bars = data.map(([code, name, mark, yr], i) => {
    const hd = mark >= 80, col = new THREE.Color(hd ? 0x4ee0b5 : 0x6ea8ff);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.78, 1, .78),
      new THREE.MeshStandardMaterial({ color: col, roughness: .32, metalness: .3, transparent: true, emissive: col, emissiveIntensity: hd ? .14 : .05 }));
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .25 })));
    mesh.scale.y = .001;
    const val = label(String(mark), { size: 52, color: hd ? '#4ee0b5' : '#cfe0ff' });
    const id = label(code, { size: 30, weight: 500, color: '#7d8aa0', w: 300 });
    group.add(mesh, val, id);
    const p = layouts.year[i];
    mesh.position.set(p.x, 0, p.z);
    return { mesh, val, id, code, name, mark, yr, hd, h: H(mark), x: p.x, z: p.z, dim: 1 };
  });

  // High Distinction threshold plane at 80
  const planeGeo = new THREE.PlaneGeometry(15.5, 6.4);
  const ref = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ color: 0x4ee0b5, transparent: true, opacity: .06, side: THREE.DoubleSide, depthWrite: false }));
  ref.rotation.x = -Math.PI / 2; ref.position.y = H(80); group.add(ref);
  const edge = new THREE.LineLoop(new THREE.EdgesGeometry(planeGeo), new THREE.LineBasicMaterial({ color: 0x4ee0b5, transparent: true, opacity: .45 }));
  edge.rotation.x = -Math.PI / 2; edge.position.y = H(80); group.add(edge);
  const hdLbl = label('HD · 80', { size: 34, color: '#4ee0b5', weight: 500 }); hdLbl.position.set(-7.5, H(80) + .22, 3.2); group.add(hdLbl);

  const floor = new THREE.GridHelper(16, 32, 0x2b3647, 0x182131); floor.position.y = -.01; group.add(floor);
  const yrLbls = [[2025, -1.5], [2026, 1.5]].map(([y, z]) => { const l = label(String(y), { size: 40, weight: 500, color: '#7d8aa0' }); l.position.set(-7.4, .05, z); group.add(l); return l; });

  const btns = [...panel.querySelectorAll('.seg button')];
  btns.forEach(b => b.addEventListener('click', () => {
    view = b.dataset.v; btns.forEach(x => x.classList.toggle('on', x === b));
    bars.forEach((o, i) => { o.x = layouts[view][i].x; o.z = layouts[view][i].z; });
  }));

  const drag = dragRotate(canvas); drag.y = -.3;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(9, 9);
  let mx = 0, my = 0;
  const aim = e => {
    const r = canvas.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    mx = e.clientX - pr.left; my = e.clientY - pr.top;
  };
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerdown', aim);                       // tap on touch screens
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ptr.set(9, 9); });  // touch keeps the tooltip until the next tap

  let t0 = null, last = null;
  visibleLoop(canvas, t => {
    if (t0 === null) t0 = t;
    fit(renderer, camera, canvas);
    drag.step(0);
    const sway = reduced || drag.down ? 0 : Math.sin(t * .35) * .22;
    group.rotation.y = drag.y + sway;
    group.rotation.x = Math.max(0, drag.x) * .4;

    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(bars.map(b => b.mesh), false)[0];   // false: ignore the edge-line children
    const hov = hit ? bars.find(b => b.mesh === hit.object) : null;

    bars.forEach((o, i) => {
      const grow = reduced ? 1 : Math.min(1, Math.max(0, (t - t0 - .15 - i * .07) / 1.1));
      const g = 1 - Math.pow(1 - grow, 3), m = o.mesh;
      m.position.x += (o.x - m.position.x) * .09; m.position.z += (o.z - m.position.z) * .09;
      m.scale.y += (Math.max(.001, o.h * g * (o === hov ? 1.03 : 1)) - m.scale.y) * .25;
      m.position.y = m.scale.y / 2;
      o.dim += ((hov && o !== hov ? .35 : 1) - o.dim) * .15;
      m.material.opacity = o.dim; m.children[0].material.opacity = .25 * o.dim;
      m.material.emissiveIntensity = o === hov ? .5 : (o.hd ? .14 : .05);
      o.val.position.set(m.position.x, m.scale.y + .32, m.position.z); o.val.material.opacity = g * o.dim;
      o.id.position.set(m.position.x, .02, m.position.z + .62); o.id.material.opacity = o.dim * .9;
    });
    yrLbls.forEach(l => l.material.opacity += ((view === 'year' ? 1 : 0) - l.material.opacity) * .12);

    if (hov !== last) {
      last = hov;
      if (hov) tip.innerHTML = `<b>${hov.mark}</b>${hov.code} · ${hov.name}<br><span>${hov.hd ? 'High Distinction' : 'Distinction'} · ${hov.yr}</span>`;
      tip.classList.toggle('on', !!hov);
    }
    if (hov) { tip.style.left = Math.min(mx + 16, panel.clientWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(8, my - tip.offsetHeight - 14) + 'px'; }
    renderer.render(scene, camera);
  });
}
