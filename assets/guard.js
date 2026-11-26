/* FitForge V0.3.2 · Capa de seguridad de datos
   Se carga ANTES que el resto de scripts.
   - Valida y normaliza todo lo guardado en localStorage (lista blanca de claves, tipos y rangos).
   - Se usa también al importar copias de seguridad.
   - Expone FF.esc para escapar cualquier texto antes de insertarlo como HTML. */
(() => {
  const ID = /^[a-z0-9_]{1,60}$/;
  const PHOTO_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const MUSCLES = ['full_body', 'chest', 'back', 'legs', 'shoulders', 'arms', 'core'];
  const MODES = ['bodyweight', 'gym', 'mixed'];
  const LEVELS = ['beginner', 'intermediate', 'advanced'];
  const LABELS = { full_body: 'Cuerpo completo', chest: 'Pecho', back: 'Espalda', legs: 'Piernas', shoulders: 'Hombros', arms: 'Brazos', core: 'Core', bodyweight: 'Peso propio', gym: 'Gimnasio', mixed: 'Mixto' };
  const METRIC_LABELS = { shoulderTilt: 'Inclinación de hombros', hipTilt: 'Inclinación de caderas', lateralShift: 'Desplazamiento lateral del tronco', shoulderHipRatio: 'Relación hombros / cadera', forwardHead: 'Cabeza adelantada (oreja vs. hombro)', hipShift: 'Cadera fuera de la línea hombro-tobillo' };
  const ALLERGENS = ['huevo', 'lacteos', 'gluten', 'mani', 'pescado'];

  const esc = v => String(v ?? '').replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const num = (v, min, max, d = null) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : d; };
  const oneOf = (v, list, d = null) => list.includes(v) ? v : d;
  const isoDate = v => { const t = Date.parse(v); return Number.isFinite(t) && t > 946684800000 && t < Date.now() + 864e5 ? new Date(t).toISOString() : null; };
  const arr = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];
  const labelOf = (v, d) => Object.values(LABELS).includes(v) ? v : d;

  function cleanSet(s) {
    if (!s || !ID.test(s.exerciseId)) return null;
    return { exerciseId: s.exerciseId, set: num(s.set, 1, 50, 1), weight: num(s.weight, 0, 1000, 0), reps: num(s.reps, 0, 999, 0), completedAt: num(s.completedAt, 0, 1e14, 0) };
  }
  function cleanSettings(s) {
    if (!s || typeof s !== 'object') return null;
    return { mode: oneOf(s.mode, MODES, 'mixed'), muscle: oneOf(s.muscle, MUSCLES, 'full_body'), duration: String(num(s.duration, 5, 180, 30)), level: oneOf(s.level, LEVELS, 'intermediate') };
  }

  const SANITIZERS = {
    fitforgeTheme: v => oneOf(v, ['light', 'dark']),
    fitforgeAdultConfirmed: v => v === '1' ? '1' : null,
    fitforgeLiverLast: v => num(v, 0, 1e14) !== null ? String(num(v, 0, 1e14)) : null,
    fitforgeHistory: v => JSON.stringify(arr(v, 2000).map(x => {
      if (!x || typeof x !== 'object') return null;
      const date = isoDate(x.date); if (!date) return null;
      return { id: num(x.id, 0, 1e14, Date.parse(date)), date, title: labelOf(x.title, 'Entrenamiento'), mode: labelOf(x.mode, 'Mixto'), duration: num(x.duration, 0, 600, 0), exercises: num(x.exercises, 0, 50, 0), sets: arr(x.sets, 500).map(cleanSet).filter(Boolean) };
    }).filter(Boolean)),
    fitforgeActiveWorkout: v => {
      if (!v || typeof v !== 'object' || !v.workout) return null;
      // Solo se guardan IDs: los datos del ejercicio se reconstruyen desde exercises.json.
      const ids = arr(v.routine, 20).map(x => (typeof x === 'string' ? x : x && x.id)).filter(id => ID.test(id || ''));
      if (!ids.length) return null;
      const w = v.workout;
      return JSON.stringify({
        routine: ids.map(id => ({ id })), settings: cleanSettings(v.settings),
        workout: { exerciseIndex: num(w.exerciseIndex, 0, ids.length, 0), setIndex: num(w.setIndex, 0, 50, 0), startedAt: num(w.startedAt, 0, 1e14, Date.now()), logs: arr(w.logs, 500).map(cleanSet).filter(Boolean) },
        restEndTime: num(v.restEndTime, 0, 1e14, null), savedAt: num(v.savedAt, 0, 1e14, Date.now())
      });
    },
    fitforgeMeasures: v => JSON.stringify(arr(v, 200).map(x => {
      if (!x || typeof x !== 'object') return null;
      const date = isoDate(x.date); if (!date) return null;
      const o = { id: num(x.id, 0, 1e14, Date.parse(date)), date, sex: oneOf(x.sex, ['m', 'f'], 'm'), weight: num(x.weight, 25, 300), height: num(x.height, 120, 230), waist: num(x.waist, 40, 200), neck: num(x.neck, 20, 70), hip: num(x.hip, 50, 200, null), bodyFat: num(x.bodyFat, 2, 70), whtr: num(x.whtr, 0.1, 2), bmi: num(x.bmi, 8, 100), leanMass: num(x.leanMass, 5, 300) };
      return [o.weight, o.height, o.waist, o.neck, o.bodyFat].includes(null) ? null : o;
    }).filter(Boolean)),
    fitforgeNutrition: v => {
      if (!v || typeof v !== 'object') return null;
      return JSON.stringify({
        weight: String(num(v.weight, 30, 300, '')), height: String(num(v.height, 120, 230, '')), age: String(num(v.age, 12, 90, '')),
        sex: oneOf(v.sex, ['m', 'f'], 'm'), activity: oneOf(String(v.activity), ['1.375', '1.55', '1.725'], '1.55'),
        goal: oneOf(v.goal, ['lose', 'keep', 'gain'], 'keep'), region: oneOf(v.region, ['ve', 'co', 'mx', 'ar', 'cl', 'do', 'es'], 've'),
        pregnancy: oneOf(v.pregnancy, ['no', 'pregnant', 'lactating'], 'no')
      });
    },
    fitforgePantry: v => JSON.stringify([...new Set(arr(v, 200).filter(x => typeof x === 'string' && ID.test(x)))]),
    fitforgeAllergies: v => JSON.stringify([...new Set(arr(v, 10).filter(x => ALLERGENS.includes(x)))])
  };
  const RAW_KEYS = ['fitforgeTheme', 'fitforgeAdultConfirmed', 'fitforgeLiverLast'];

  /** Devuelve el valor saneado (string) o null si debe descartarse. */
  function sanitizeKey(key, raw) {
    const fn = SANITIZERS[key]; if (!fn || typeof raw !== 'string' || raw.length > 5e6) return null;
    try { return fn(RAW_KEYS.includes(key) ? raw : JSON.parse(raw)) ?? null; } catch { return null; }
  }

  function sanitizePhoto(p) {
    if (!p || typeof p !== 'object' || typeof p.image !== 'string' || p.image.length > 8e6 || !PHOTO_URL.test(p.image)) return null;
    const date = isoDate(p.date); const id = num(p.id, 0, 1e14); if (!date || id === null) return null;
    const metrics = arr(p.metrics, 10).map(m => m && METRIC_LABELS[m.key] && num(m.value, -1e4, 1e4) !== null
      ? { key: m.key, label: METRIC_LABELS[m.key], value: num(m.value, -1e4, 1e4), unit: oneOf(m.unit, ['°', '', '% altura'], '') } : null).filter(Boolean);
    return { id, date, view: oneOf(p.view, ['front', 'side'], 'front'), source: oneOf(p.source, ['auto', 'manual'], 'manual'), image: p.image, metrics };
  }

  /** Limpia todo el localStorage de la app al arrancar. */
  function sanitizeAll() {
    const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
    keys.filter(k => k && k.startsWith('fitforge')).forEach(k => {
      const clean = sanitizeKey(k, localStorage.getItem(k));
      if (clean === null) localStorage.removeItem(k); else if (clean !== localStorage.getItem(k)) localStorage.setItem(k, clean);
    });
  }

  try { sanitizeAll(); } catch { /* almacenamiento no disponible */ }
  window.FF = Object.freeze({ esc, sanitizeKey, sanitizePhoto, KEYS: Object.keys(SANITIZERS) });
})();
