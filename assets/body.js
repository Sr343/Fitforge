/* FitForge V0.3 · Análisis corporal (fotos + medidas)
   - Detección de pose en el dispositivo con MediaPipe Pose Landmarker (se descarga la 1ª vez).
   - Si no hay conexión o el modelo falla: modo manual tocando puntos sobre la foto.
   - Las fotos se guardan solo en IndexedDB del teléfono. */
(() => {
  const MP_VERSION = '0.10.14';
  const MP_BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/vision_bundle.mjs`;
  const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
  const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const MEASURE_KEY = 'fitforgeMeasures';
  const MAX_SIDE = 1080;

  const q = (s, r = document) => r.querySelector(s);
  const qa = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = window.FF.esc;

  const st = { landmarker: null, loading: null, image: null, view: 'front', points: null, metrics: null, source: null, manualQueue: [], selected: [] };

  /* ---------- IndexedDB ---------- */
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('fitforge', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('photos', mode); const s = t.objectStore('photos');
      const out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }
  const savePhoto = e => tx('readwrite', s => s.put(e));
  const deletePhoto = id => tx('readwrite', s => s.delete(id));
  const allPhotos = () => tx('readonly', s => s.getAll());

  /* ---------- Tabs ---------- */
  qa('[data-body-tab]').forEach(b => b.addEventListener('click', () => {
    qa('[data-body-tab]').forEach(x => x.classList.toggle('active', x === b));
    qa('[data-body-panel]').forEach(p => p.classList.toggle('active', p.dataset.bodyPanel === b.dataset.bodyTab));
    if (b.dataset.bodyTab === 'gallery') renderGallery();
    if (b.dataset.bodyTab === 'measure') renderMeasureHistory();
  }));

  /* ---------- Foto ---------- */
  const status = (msg, type = '') => { const el = q('#analysisStatus'); el.className = 'status ' + type; el.innerHTML = msg; };

  /* ---------- Puerta de edad (18+) ---------- */
  const AGE_KEY = 'fitforgeAdultConfirmed';
  const openBody = () => { q('#ageGate').hidden = true; q('#bodyContent').hidden = false; };
  if (localStorage.getItem(AGE_KEY) === '1') openBody();
  q('#ageConfirm').addEventListener('change', e => { q('#ageContinue').disabled = !e.target.checked; });
  q('#ageContinue').addEventListener('click', () => { if (!q('#ageConfirm').checked) return; localStorage.setItem(AGE_KEY, '1'); openBody(); });

  qa('.photo-input').forEach(inp => inp.addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { status('Ese archivo no es una imagen.', 'warn'); return; }
    st.view = q('input[name="photoView"]:checked').value;
    q('#analysisResult').innerHTML = '';
    status('Preparando foto…');
    try {
      st.image = await loadImage(file);
    } catch { status('No se pudo leer la foto.', 'warn'); return; }
    drawBase();
    q('#canvasWrap').hidden = false;
    const quality = photoQuality();
    status('Analizando pose en tu teléfono… (la primera vez descarga el modelo, ~10 MB)');
    try {
      const pts = await detectPose();
      if (!pts) throw new Error('nopose');
      st.points = pts; st.source = 'auto';
      finishAnalysis(quality);
    } catch (err) {
      startManual(err && err.message === 'nopose' ? 'No se detectó una persona completa.' : 'El análisis automático no está disponible (sin conexión o navegador no compatible).');
    }
  }));

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(); };
      img.src = url;
    });
  }

  function drawBase() {
    const c = q('#photoCanvas'); c.width = st.image.width; c.height = st.image.height;
    c.getContext('2d').drawImage(st.image, 0, 0);
  }

  function photoQuality() {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const x = c.getContext('2d'); x.drawImage(st.image, 0, 0, 48, 48);
    const d = x.getImageData(0, 0, 48, 48).data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const brightness = sum / (d.length / 4);
    const issues = [];
    if (brightness < 60) issues.push('La foto está oscura; usa más luz para resultados fiables.');
    if (brightness > 225) issues.push('La foto está sobreexpuesta.');
    if (st.image.height < st.image.width) issues.push('Usa la cámara en vertical para que entre el cuerpo completo.');
    return issues;
  }

  async function getLandmarker() {
    if (st.landmarker) return st.landmarker;
    if (!st.loading) {
      st.loading = (async () => {
        const vision = await import(MP_BUNDLE);
        const fileset = await vision.FilesetResolver.forVisionTasks(MP_WASM);
        return vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MP_MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1
        });
      })();
    }
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 45000));
    try { st.landmarker = await Promise.race([st.loading, timeout]); }
    catch (e) { st.loading = null; throw e; }
    return st.landmarker;
  }

  async function detectPose() {
    const lm = await getLandmarker();
    const r = lm.detect(st.image);
    const l = r && r.landmarks && r.landmarks[0];
    if (!l) return null;
    const W = st.image.width, H = st.image.height;
    const P = i => ({ x: l[i].x * W, y: l[i].y * H, v: l[i].visibility ?? 1 });
    if (st.view === 'front') {
      const pts = { sA: P(11), sB: P(12), hA: P(23), hB: P(24), aA: P(27), aB: P(28) };
      if ([pts.sA, pts.sB, pts.hA, pts.hB].some(p => p.v < 0.5)) return null;
      return pts;
    }
    // lateral: usar el lado más visible
    const left = (l[7].visibility || 0) + (l[11].visibility || 0) + (l[23].visibility || 0);
    const right = (l[8].visibility || 0) + (l[12].visibility || 0) + (l[24].visibility || 0);
    const [e, s, h, a] = left >= right ? [7, 11, 23, 27] : [8, 12, 24, 28];
    const pts = { ear: P(e), sh: P(s), hip: P(h), ank: P(a) };
    if ([pts.ear, pts.sh, pts.hip].some(p => p.v < 0.5)) return null;
    return pts;
  }

  /* ---------- Modo manual ---------- */
  const MANUAL = {
    front: [['sA', 'Hombro (lado izquierdo de la imagen)'], ['sB', 'Hombro (lado derecho de la imagen)'], ['hA', 'Cadera (lado izquierdo de la imagen)'], ['hB', 'Cadera (lado derecho de la imagen)']],
    side: [['ear', 'Oreja'], ['sh', 'Hombro'], ['hip', 'Cadera (hueso lateral)'], ['ank', 'Tobillo']]
  };
  function startManual(reason) {
    st.points = {}; st.source = 'manual'; st.manualQueue = [...MANUAL[st.view]];
    status(`${esc(reason)} Puedes marcar los puntos tú mismo tocando la foto.`, 'warn');
    updateManualBar();
  }
  function updateManualBar() {
    const bar = q('#manualBar');
    if (!st.manualQueue.length) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = `<span>Toca: <strong>${esc(st.manualQueue[0][1])}</strong></span><button type="button" class="filter" id="manualReset">Reiniciar</button>`;
    q('#manualReset').addEventListener('click', () => { drawBase(); startManual('Puntos reiniciados.'); });
  }
  q('#photoCanvas').addEventListener('click', e => {
    if (st.source !== 'manual' || !st.manualQueue.length) return;
    const c = e.currentTarget, r = c.getBoundingClientRect();
    const x = (e.clientX - r.left) * c.width / r.width, y = (e.clientY - r.top) * c.height / r.height;
    const [key] = st.manualQueue.shift();
    st.points[key] = { x, y, v: 1 };
    const ctx = c.getContext('2d'); dot(ctx, x, y);
    updateManualBar();
    if (!st.manualQueue.length) finishAnalysis(photoQuality());
  });

  /* ---------- Métricas ---------- */
  const deg = r => r * 180 / Math.PI;
  const tilt = (a, b) => { const dx = Math.abs(b.x - a.x) || 1e-6; return deg(Math.atan(Math.abs(b.y - a.y) / dx)); };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function grade(v, ok, mild) { return v < ok ? ['ok', 'Dentro de lo habitual'] : v < mild ? ['mild', 'Leve'] : ['high', 'Marcado · revisa la foto']; }

  function computeMetrics() {
    const p = st.points;
    if (st.view === 'front') {
      const [lS, rS] = p.sA.x < p.sB.x ? [p.sA, p.sB] : [p.sB, p.sA];
      const [lH, rH] = p.hA.x < p.hB.x ? [p.hA, p.hB] : [p.hB, p.hA];
      const sT = tilt(lS, rS), hT = tilt(lH, rH);
      const midS = { x: (lS.x + rS.x) / 2, y: (lS.y + rS.y) / 2 }, midH = { x: (lH.x + rH.x) / 2, y: (lH.y + rH.y) / 2 };
      const lean = deg(Math.atan(Math.abs(midS.x - midH.x) / (Math.abs(midH.y - midS.y) || 1)));
      return [
        { key: 'shoulderTilt', label: 'Inclinación de hombros', value: sT, unit: '°', g: grade(sT, 2, 5), note: sT >= 2 ? `Más alto el hombro del lado ${lS.y < rS.y ? 'izquierdo' : 'derecho'} de la imagen.` : '' },
        { key: 'hipTilt', label: 'Inclinación de caderas', value: hT, unit: '°', g: grade(hT, 2, 5), note: hT >= 2 ? `Más alta la cadera del lado ${lH.y < rH.y ? 'izquierdo' : 'derecho'} de la imagen.` : '' },
        { key: 'lateralShift', label: 'Desplazamiento lateral del tronco', value: lean, unit: '°', g: grade(lean, 3, 6), note: '' },
        { key: 'shoulderHipRatio', label: 'Relación hombros / cadera', value: dist(lS, rS) / (dist(lH, rH) || 1), unit: '', g: ['info', 'Para seguimiento'], note: 'Úsala solo para comparar tus propias fotos; no es un valor diagnóstico.' }
      ];
    }
    const head = deg(Math.atan(Math.abs(p.ear.x - p.sh.x) / (Math.abs(p.sh.y - p.ear.y) || 1)));
    const out = [{ key: 'forwardHead', label: 'Cabeza adelantada (oreja vs. hombro)', value: head, unit: '°', g: grade(head, 15, 25), note: '' }];
    if (p.ank && p.ank.v >= 0.5) {
      const t = (p.hip.y - p.sh.y) / ((p.ank.y - p.sh.y) || 1);
      const lineX = p.sh.x + (p.ank.x - p.sh.x) * t;
      const shift = Math.abs(p.hip.x - lineX) / (Math.abs(p.ank.y - p.sh.y) || 1) * 100;
      out.push({ key: 'hipShift', label: 'Cadera fuera de la línea hombro-tobillo', value: shift, unit: '% altura', g: grade(shift, 4, 8), note: '' });
    }
    return out;
  }

  const SUGGEST = {
    shoulderTilt: ['gym_db_row', 'bw_side_plank', 'gym_farmers_walk'],
    hipTilt: ['bw_single_glute_bridge', 'bw_side_plank', 'bw_reverse_lunge'],
    lateralShift: ['gym_pallof_press', 'bw_side_plank', 'bw_bird_dog'],
    forwardHead: ['gym_face_pull', 'bw_reverse_snow_angel', 'bw_superman'],
    hipShift: ['bw_glute_bridge', 'bw_dead_bug', 'bw_plank']
  };

  function finishAnalysis(quality) {
    st.metrics = computeMetrics();
    drawSkeleton();
    status(st.source === 'auto' ? '✅ Análisis completado en tu dispositivo.' : '✅ Análisis manual completado.', 'ok');
    const lib = (typeof state !== 'undefined' && state.exercises) || [];
    const names = id => (lib.find(x => x.id === id) || {}).name;
    const flagged = st.metrics.filter(m => m.g[0] === 'mild' || m.g[0] === 'high');
    const recs = [...new Set(flagged.flatMap(m => SUGGEST[m.key] || []))].map(names).filter(Boolean);
    q('#analysisResult').innerHTML = `
      <article class="routine-card">
        <div class="routine-head"><div><p class="eyebrow">RESULTADO · ${st.view === 'front' ? 'FRONTAL' : 'LATERAL'}</p><h3>Postura y simetría</h3></div><span class="badge">${st.source === 'auto' ? 'AUTO' : 'MANUAL'}</span></div>
        ${quality.map(i => `<p class="status warn">⚠ ${esc(i)}</p>`).join('')}
        ${st.metrics.map(m => `<div class="metric"><div><strong>${esc(m.label)}</strong>${m.note ? `<small>${esc(m.note)}</small>` : ''}</div><div class="metric-val"><b>${m.value.toFixed(m.unit ? 1 : 2)}${m.unit === '°' ? '°' : m.unit ? ' ' + m.unit : ''}</b><span class="pill ${m.g[0]}">${m.g[1]}</span></div></div>`).join('')}
        ${recs.length ? `<p class="eyebrow" style="margin-top:14px">EJERCICIOS QUE PUEDEN AYUDAR</p><p class="hint">${recs.map(esc).join(' · ')}</p>` : '<p class="hint">No se detectaron asimetrías relevantes en esta foto.</p>'}
        <p class="hint">Es una estimación orientativa a partir de una foto 2D: la postura del momento, el ángulo de la cámara y la ropa influyen. No es un diagnóstico; ante dolor o molestias consulta a un profesional de la salud.</p>
        <button class="primary-button complete-button" type="button" id="savePhotoBtn">Guardar para comparar</button>
      </article>`;
    q('#savePhotoBtn').addEventListener('click', async ev => {
      const btn = ev.currentTarget; btn.disabled = true;
      try {
        await savePhoto({ id: Date.now(), date: new Date().toISOString(), view: st.view, source: st.source, image: st.image.toDataURL('image/jpeg', 0.82), metrics: st.metrics.map(m => ({ key: m.key, label: m.label, value: m.value, unit: m.unit })) });
        btn.textContent = '✓ Guardada en tu teléfono';
      } catch { btn.textContent = 'No se pudo guardar (espacio lleno)'; btn.disabled = false; }
    });
  }

  function dot(ctx, x, y, color = '#b8ff3d') {
    const r = Math.max(5, ctx.canvas.width / 120);
    ctx.fillStyle = color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  function line(ctx, a, b, color = '#b8ff3d') {
    if (!a || !b) return;
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(3, ctx.canvas.width / 260);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  function drawSkeleton() {
    drawBase();
    const ctx = q('#photoCanvas').getContext('2d'), p = st.points;
    if (st.view === 'front') {
      line(ctx, p.sA, p.sB); line(ctx, p.hA, p.hB);
      line(ctx, { x: (p.sA.x + p.sB.x) / 2, y: (p.sA.y + p.sB.y) / 2 }, { x: (p.hA.x + p.hB.x) / 2, y: (p.hA.y + p.hB.y) / 2 }, '#ffd23d');
      [p.sA, p.sB, p.hA, p.hB].forEach(x => dot(ctx, x.x, x.y));
    } else {
      line(ctx, p.ear, p.sh); line(ctx, p.sh, p.hip);
      if (p.ank && p.ank.v >= 0.5) { line(ctx, p.hip, p.ank); line(ctx, p.sh, p.ank, '#ffd23d'); }
      line(ctx, p.sh, { x: p.sh.x, y: p.ear.y }, 'rgba(255,255,255,.7)');
      [p.ear, p.sh, p.hip, p.ank].filter(x => x && x.v >= 0.5).forEach(x => dot(ctx, x.x, x.y));
    }
  }

  /* ---------- Galería / comparación ---------- */
  async function renderGallery() {
    const grid = q('#photoGallery');
    let photos = [];
    try { photos = (await allPhotos() || []).map(FF.sanitizePhoto).filter(Boolean).sort((a, b) => b.id - a.id); } catch { grid.innerHTML = '<p class="hint">El almacenamiento de fotos no está disponible en este navegador.</p>'; return; }
    st.selected = st.selected.filter(id => photos.some(p => p.id === id));
    if (!photos.length) { grid.innerHTML = '<article class="empty-state"><span>📷</span><h3>Sin fotos guardadas</h3><p>Analiza una foto y pulsa “Guardar para comparar”.</p></article>'; q('#compareBox').innerHTML = ''; return; }
    grid.innerHTML = photos.map(p => `<figure class="thumb ${st.selected.includes(p.id) ? 'sel' : ''}" data-id="${p.id}"><img src="${p.image}" alt="Foto ${p.view === 'front' ? 'frontal' : 'lateral'} del ${new Date(p.date).toLocaleDateString('es-VE')}"><figcaption>${new Date(p.date).toLocaleDateString('es-VE')} · ${p.view === 'front' ? 'Frontal' : 'Lateral'}<button type="button" class="del" data-del="${p.id}" aria-label="Eliminar foto">✕</button></figcaption></figure>`).join('');
    qa('.thumb', grid).forEach(f => f.addEventListener('click', ev => {
      if (ev.target.closest('[data-del]')) return;
      const id = Number(f.dataset.id);
      st.selected = st.selected.includes(id) ? st.selected.filter(x => x !== id) : [...st.selected, id].slice(-2);
      renderGallery();
    }));
    qa('[data-del]', grid).forEach(b => b.addEventListener('click', async () => {
      if (!confirm('¿Eliminar esta foto de tu teléfono?')) return;
      await deletePhoto(Number(b.dataset.del)); renderGallery();
    }));
    renderCompare(photos);
  }

  function renderCompare(photos) {
    const box = q('#compareBox');
    if (st.selected.length < 2) { box.innerHTML = st.selected.length ? '<p class="hint">Selecciona una foto más.</p>' : ''; return; }
    const [a, b] = st.selected.map(id => photos.find(p => p.id === id)).sort((x, y) => x.id - y.id);
    const rows = a.metrics.map(m => {
      const o = b.metrics.find(x => x.key === m.key); if (!o) return '';
      const d = Math.abs(o.value - m.value) < 0.05 ? 0 : o.value - m.value;
      return `<div class="metric"><strong>${esc(m.label)}</strong><div class="metric-val"><b>${m.value.toFixed(1)} → ${o.value.toFixed(1)}</b><span class="pill info">${d >= 0 ? '+' : ''}${d.toFixed(1)}</span></div></div>`;
    }).join('');
    box.innerHTML = `<article class="routine-card"><p class="eyebrow">ANTES ${new Date(a.date).toLocaleDateString('es-VE')} · DESPUÉS ${new Date(b.date).toLocaleDateString('es-VE')}</p>
      <div class="compare"><img src="${a.image}" alt="Antes"><div class="compare-top" id="cmpTop"><img src="${b.image}" alt="Después"></div></div>
      <input type="range" min="0" max="100" value="50" id="cmpRange" aria-label="Deslizar comparación">
      ${a.view !== b.view ? '<p class="status warn">Estás comparando vistas distintas (frontal vs. lateral).</p>' : rows}
    </article>`;
    const top = q('#cmpTop'), range = q('#cmpRange');
    const set = () => { top.style.clipPath = `inset(0 0 0 ${range.value}%)`; };
    range.addEventListener('input', set); set();
  }

  /* ---------- Medidas ---------- */
  const readMeasures = () => { try { return JSON.parse(localStorage.getItem(MEASURE_KEY)) || []; } catch { return []; } };
  const toggleHip = () => { q('.hip-field').hidden = q('#measureForm input[name="sex"]:checked').value !== 'f'; };
  qa('#measureForm input[name="sex"]').forEach(r => r.addEventListener('change', toggleHip)); toggleHip();

  function navyBodyFat({ sex, height, waist, neck, hip }) {
    const log = Math.log10;
    if (sex === 'm') { if (waist - neck <= 0) return null; return 495 / (1.0324 - 0.19077 * log(waist - neck) + 0.15456 * log(height)) - 450; }
    if (!hip || waist + hip - neck <= 0) return null;
    return 495 / (1.29579 - 0.35004 * log(waist + hip - neck) + 0.22100 * log(height)) - 450;
  }

  q('#measureForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const m = { sex: f.sex, weight: +f.weight, height: +f.height, waist: +f.waist, neck: +f.neck, hip: f.hip ? +f.hip : null };
    if (m.sex === 'f' && !m.hip) { q('#measureResult').innerHTML = '<p class="status warn">Para mujeres el cálculo necesita la cadera.</p>'; return; }
    const bf = navyBodyFat(m);
    if (bf === null || !isFinite(bf) || bf < 2 || bf > 70) { q('#measureResult').innerHTML = '<p class="status warn">Revisa las medidas: la cintura debe ser mayor que el cuello.</p>'; return; }
    const whtr = m.waist / m.height, bmi = m.weight / ((m.height / 100) ** 2);
    const entry = { id: Date.now(), date: new Date().toISOString(), ...m, bodyFat: +bf.toFixed(1), whtr: +whtr.toFixed(2), bmi: +bmi.toFixed(1), leanMass: +(m.weight * (1 - bf / 100)).toFixed(1) };
    const list = readMeasures(); list.unshift(entry); localStorage.setItem(MEASURE_KEY, JSON.stringify(list.slice(0, 200)));
    q('#measureResult').innerHTML = `<article class="routine-card">
      <div class="stats-grid"><article><strong>${entry.bodyFat}%</strong><span>Grasa estimada</span></article><article><strong>${entry.leanMass}</strong><span>kg magros</span></article><article><strong>${entry.whtr}</strong><span>Cintura/altura</span></article></div>
      <p class="hint">Cintura/altura: ${whtr < 0.5 ? 'por debajo de 0,5, el umbral de referencia más usado.' : 'en 0,5 o más; la referencia habitual es mantenerla por debajo de 0,5.'} IMC ${entry.bmi} (no distingue músculo de grasa).</p>
      <p class="hint">Fórmula de la Marina de EE. UU.: estimación con margen de error de varios puntos. Lo valioso es la tendencia midiendo siempre igual.</p></article>`;
    renderMeasureHistory();
  });

  function renderMeasureHistory() {
    const list = readMeasures(); const box = q('#measureHistory');
    if (!list.length) { box.innerHTML = ''; return; }
    const n = (v, d = 1) => Number.isFinite(+v) ? (+v).toFixed(d) : '–';
    box.innerHTML = '<p class="eyebrow" style="margin:16px 2px 8px">HISTORIAL</p>' + list.slice(0, 12).map((x, i) => {
      const prev = list[i + 1];
      const d = prev ? x.bodyFat - prev.bodyFat : null, dw = prev ? x.waist - prev.waist : null;
      return `<article class="history-card"><div><h3>${n(x.bodyFat)}% · ${n(x.weight)} kg</h3><p>${esc(new Date(x.date).toLocaleDateString('es-VE'))} · cintura ${n(x.waist)} cm${prev ? ` (${dw >= 0 ? '+' : ''}${n(dw)})` : ''}</p></div><div class="row-actions"><span class="badge">${d === null ? 'BASE' : (d >= 0 ? '+' : '') + n(d) + '%'}</span><button type="button" class="del" data-del-measure="${Number(x.id) || 0}" aria-label="Eliminar medida">✕</button></div></article>`;
    }).join('');
    qa('[data-del-measure]', box).forEach(b => b.addEventListener('click', () => {
      if (!confirm('¿Eliminar esta medida?')) return;
      localStorage.setItem(MEASURE_KEY, JSON.stringify(readMeasures().filter(m => m.id !== Number(b.dataset.delMeasure))));
      renderMeasureHistory();
    }));
  }

})();
