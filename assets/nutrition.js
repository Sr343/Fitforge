/* FitForge V0.3.1 · Guía de comida accesible
   - Unidades caseras (tazas, huevos, latas…) con gramos de referencia.
   - Legumbres indicadas en seco con su equivalencia en cocido.
   - Filtro de alergias / alimentos que no se comen.
   - Mínimo calórico de seguridad y uso solo para adultos. */
(() => {
  const PANTRY_KEY = 'fitforgePantry', PROFILE_KEY = 'fitforgeNutrition', ALLERGY_KEY = 'fitforgeAllergies', LIVER_KEY = 'fitforgeLiverLast';
  const WEEK = 7 * 864e5;
  const pregnant = () => (read(PROFILE_KEY, {}) || {}).pregnancy;
  const KCAL_FLOOR = { f: 1200, m: 1500 };
  const q = (s, r = document) => r.querySelector(s);
  const qa = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = window.FF.esc;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const GROUPS = { cereal: 'Cereales y harinas', tuberculo: 'Tubérculos y plátano', legumbre: 'Legumbres (secas)', proteina: 'Huevos, carnes y latas', lacteo: 'Lácteos', vegetal: 'Verduras', fruta: 'Frutas', grasa: 'Grasas y frutos secos' };
  const ALLERGENS = { huevo: '🥚 Huevo', lacteos: '🥛 Lácteos', gluten: '🌾 Gluten', mani: '🥜 Maní', pescado: '🐟 Pescado' };
  const MEALS = [['desayuno', 'Desayuno'], ['almuerzo', 'Almuerzo'], ['merienda', 'Merienda'], ['cena', 'Cena']];
  const st = { foods: [], recipes: [], pantry: null, allergies: new Set(), meal: 'all', region: 've', plan: null };

  const food = id => st.foods.find(x => x.id === id);
  const fname = id => { const f = food(id); if (!f) return id; return (f.regional && f.regional[st.region]) || f.name; };
  const missing = r => Object.keys(r.ingredients).filter(id => !st.pantry.has(id));
  const blockedFood = id => (food(id)?.allergens || []).some(a => st.allergies.has(a));
  const allowed = r => !Object.keys(r.ingredients).some(blockedFood) && !(r.avoidPregnancy && ['pregnant', 'lactating'].includes(pregnant()));
  const money = t => '$'.repeat(t);

  /* ---------- Unidades caseras ---------- */
  const FRAC = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' };
  function fmtQty(n) {
    const r = Math.round(n * 4) / 4;
    if (r <= 0) return 'un poco de';
    const whole = Math.floor(r), frac = FRAC[+(r - whole).toFixed(2)];
    return `${whole || ''}${frac}` || '¼';
  }
  function household(id, grams) {
    const f = food(id); if (!f || !f.unit) return `${esc(fname(id))} · ${Math.round(grams)} g`;
    const n = grams / f.unit.grams, rounded = Math.round(n * 4) / 4;
    const qty = fmtQty(n), label = rounded > 1 ? f.unit.plural : f.unit.singular;
    let txt = `<strong>${qty}</strong> ${esc(label)}`;
    if (st.region !== 've' && f.regional && f.regional[st.region]) txt += ` <span class="muted">(${esc(f.regional[st.region])})</span>`;
    txt += ` <span class="grams">· ${Math.round(grams)} g${f.dryWeight ? ' en seco' : ''}</span>`;
    if (f.dryWeight && f.cookedFactor) {
      const cooked = grams * f.cookedFactor;
      const cups = Math.round(cooked / 170 * 4) / 4;
      txt += `<br><small class="cooked">≈ ${Math.round(cooked)} g ya cocidas (aprox. ${fmtQty(cooked / 170)} ${cups > 1 ? 'tazas' : 'taza'})</small>`;
    }
    return txt;
  }

  async function init() {
    try {
      const [f, r] = await Promise.all([fetch('data/foods.json'), fetch('data/recipes.json')]);
      if (!f.ok || !r.ok) throw new Error();
      st.foods = await f.json(); st.recipes = await r.json();
    } catch { q('#recipeList').innerHTML = '<p class="status warn">No se pudo cargar la guía de comida. Abre la app con un servidor local.</p>'; return; }
    // Despensa vacía por defecto: el usuario marca lo que realmente tiene.
    st.pantry = new Set(read(PANTRY_KEY, []));
    st.allergies = new Set(read(ALLERGY_KEY, []));
    const prof = read(PROFILE_KEY, null);
    if (prof) {
      Object.entries(prof).forEach(([k, v]) => { const el = q(`#nutritionForm [name="${k}"]`); if (el) el.value = v; });
      st.region = prof.region || 've';
      if (+prof.age >= 18) (prof.pregnancy && prof.pregnancy !== 'no') ? renderPregnancy(prof) : renderTargets(prof);
    }
    renderAllergies(); renderPantry(); renderRecipes();
  }

  /* ---------- Tabs ---------- */
  qa('[data-food-tab]').forEach(b => b.addEventListener('click', () => {
    qa('[data-food-tab]').forEach(x => x.classList.toggle('active', x === b));
    qa('[data-food-panel]').forEach(p => p.classList.toggle('active', p.dataset.foodPanel === b.dataset.foodTab));
    if (b.dataset.foodTab === 'recipes') renderRecipes();
  }));

  /* ---------- Alergias ---------- */
  function renderAllergies() {
    q('#allergyList').innerHTML = Object.entries(ALLERGENS).map(([k, label]) =>
      `<label class="chip warn-chip"><input type="checkbox" value="${k}" ${st.allergies.has(k) ? 'checked' : ''}><span>${label}</span></label>`).join('');
    qa('#allergyList input').forEach(i => i.addEventListener('change', () => {
      i.checked ? st.allergies.add(i.value) : st.allergies.delete(i.value);
      localStorage.setItem(ALLERGY_KEY, JSON.stringify([...st.allergies]));
      renderPantry(); renderRecipes();
      if (st.plan) buildPlan(read(PROFILE_KEY, {}));
    }));
  }

  /* ---------- Despensa ---------- */
  function savePantry() { localStorage.setItem(PANTRY_KEY, JSON.stringify([...st.pantry])); }
  function renderPantry() {
    q('#pantryList').innerHTML = Object.entries(GROUPS).map(([g, label]) => {
      const items = st.foods.filter(f => f.group === g);
      return `<fieldset class="pantry-group"><legend>${label}</legend>${items.map(f => {
        const blocked = blockedFood(f.id);
        return `<label class="chip ${blocked ? 'blocked' : ''}" ${blocked ? 'title="Excluido por tus alergias"' : ''}><input type="checkbox" value="${f.id}" ${st.pantry.has(f.id) ? 'checked' : ''} ${blocked ? 'disabled' : ''}><span>${esc(fname(f.id))}${f.needsFridge ? ' ❄' : ''}</span></label>`;
      }).join('')}</fieldset>`;
    }).join('') + '<p class="hint">❄ = necesita nevera. Tachado = excluido por alergias.</p>';
    qa('#pantryList input').forEach(i => i.addEventListener('change', () => {
      i.checked ? st.pantry.add(i.value) : st.pantry.delete(i.value); savePantry();
    }));
  }
  q('#pantryAll').addEventListener('click', () => { st.pantry = new Set(st.foods.filter(f => !blockedFood(f.id)).map(f => f.id)); savePantry(); renderPantry(); });
  q('#pantryNone').addEventListener('click', () => { st.pantry = new Set(); savePantry(); renderPantry(); });

  /* ---------- Recetas ---------- */
  qa('#recipeFilters [data-meal]').forEach(b => b.addEventListener('click', () => {
    qa('#recipeFilters [data-meal]').forEach(x => x.classList.toggle('active', x === b)); st.meal = b.dataset.meal; renderRecipes();
  }));
  q('#onlyAvailable').addEventListener('change', renderRecipes);

  function recipeCard(r, factor = 1, mealLabel = '') {
    const miss = missing(r);
    const ing = Object.entries(r.ingredients).map(([id, g]) => `<li class="${miss.includes(id) ? 'miss' : ''}">${household(id, g * factor)}${miss.includes(id) ? ' <em>(falta)</em>' : ''}</li>`).join('');
    const tags = [...new Set(Object.keys(r.ingredients).flatMap(id => food(id)?.allergens || []))];
    return `<article class="recipe-card">
      <div class="routine-head"><div>${mealLabel ? `<p class="eyebrow">${mealLabel}</p>` : ''}<h3>${esc(r.name)}</h3></div><span class="badge">${money(r.costTier)}</span></div>
      <p class="hint">⏱ ${r.minutes} min · 🔥 ~${Math.round(r.approxKcal * factor / 10) * 10} kcal · 💪 ~${Math.round(r.approxProtein * factor)} g proteína${factor !== 1 ? ` · porción ×${factor}` : ''}</p>
      ${r.warning ? `<p class="status warn">⚠ ${esc(r.warning)}</p>` : ''}
      ${tags.length ? `<p class="hint">Contiene: ${tags.map(t => ALLERGENS[t]).join(' · ')}</p>` : ''}
      <details><summary>Ingredientes y pasos</summary><ul class="ing">${ing}</ul><ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>
    </article>`;
  }

  function renderRecipes() {
    if (!st.pantry) return;
    const only = q('#onlyAvailable').checked;
    const safe = st.recipes.filter(allowed);
    const hidden = st.recipes.length - safe.length;
    let list = safe.filter(r => st.meal === 'all' || r.meals.includes(st.meal));
    const ready = list.filter(r => !missing(r).length);
    if (only) list = ready;
    list.sort((a, b) => missing(a).length - missing(b).length || a.minutes - b.minutes);
    const note = hidden ? ` ${hidden} oculta(s) por tus alergias.` : '';
    q('#recipeList').innerHTML = (only && !list.length)
      ? `<article class="empty-state"><span>🥫</span><h3>Nada completo con tu despensa</h3><p>Marca en <strong>Despensa</strong> lo que tienes, o desmarca el filtro para ver qué te falta.${note}</p></article>`
      : `<p class="hint">${ready.length} receta(s) posibles con lo que tienes.${note}</p>` + list.map(r => recipeCard(r)).join('');
  }

  /* ---------- Objetivos y plan ---------- */
  function targets(p) {
    const w = +p.weight, h = +p.height, a = +p.age;
    const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'm' ? 5 : -161);
    const tdee = bmr * (+p.activity);
    const raw = Math.round(tdee * ({ lose: 0.85, keep: 1, gain: 1.1 }[p.goal] || 1) / 10) * 10;
    const floor = KCAL_FLOOR[p.sex] || KCAL_FLOOR.f;
    const kcal = Math.max(raw, floor);
    const perKg = p.goal === 'lose' ? 1.8 : 1.6;
    return { kcal, raw, floored: raw < floor, floor, protein: Math.round(w * perKg), perKg, tdee: Math.round(tdee) };
  }

  q('#nutritionForm').addEventListener('submit', e => {
    e.preventDefault();
    const p = Object.fromEntries(new FormData(e.currentTarget));
    const n = { w: +p.weight, h: +p.height, a: +p.age };
    if (n.a < 18) {
      q('#nutritionTargets').innerHTML = '<p class="status warn">El plan de calorías es solo para mayores de 18 años. Si eres menor, habla con un profesional de la salud antes de cambiar tu alimentación.</p>';
      q('#dayPlan').innerHTML = ''; return;
    }
    if (!(n.w >= 30 && n.w <= 300 && n.h >= 120 && n.h <= 230 && n.a <= 90)) { q('#nutritionTargets').innerHTML = '<p class="status warn">Revisa peso, altura y edad.</p>'; return; }
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    st.region = p.region; renderPantry(); renderRecipes();
    if (p.pregnancy && p.pregnancy !== 'no') { renderPregnancy(p); return; }
    renderTargets(p); buildPlan(p);
  });

  function renderPregnancy(p) {
    q('#dayPlan').innerHTML = ''; st.plan = null;
    q('#nutritionTargets').innerHTML = `<article class="routine-card"><p class="eyebrow">${p.pregnancy === 'pregnant' ? 'EMBARAZO' : 'LACTANCIA'}</p>
      <h3>La app no calcula calorías ni déficit en esta etapa</h3>
      <p class="hint">Las necesidades cambian según el trimestre o la lactancia y deben ajustarlas tu médico o nutricionista. No hagas dieta para perder peso sin su indicación.</p>
      <p class="hint">Puedes usar las recetas como ideas: ya se ocultó el hígado. Usa solo queso y leche pasteurizados, cocina bien huevos y carnes, y lava frutas y verduras.</p></article>`;
  }

  function renderTargets(p) {
    const t = targets(p);
    q('#nutritionTargets').innerHTML = `<article class="routine-card"><div class="stats-grid">
      <article><strong>${t.kcal}</strong><span>kcal/día</span></article>
      <article><strong>${t.protein} g</strong><span>Proteína</span></article>
      <article><strong>${t.perKg}</strong><span>g/kg</span></article></div>
      ${t.floored ? `<p class="status warn">⚠ Tu cálculo daba ${t.raw} kcal. La app no baja de ${t.floor} kcal/día: dietas más bajas solo deberían hacerse con supervisión de un médico o nutricionista.</p>` : ''}
      <p class="hint">Gasto estimado ${t.tdee} kcal (Mifflin-St Jeor). Proteína ~1,6 g/kg: punto a partir del cual la evidencia no muestra más ganancia muscular${p.goal === 'lose' ? '; algo más alta en déficit para conservar músculo' : ''}. Son estimaciones: ajusta según tu peso cada 2-3 semanas. Si tienes una enfermedad (renal, diabetes, etc.) o estás embarazada, consulta antes a un profesional.</p></article>`;
  }

  function buildPlan(p) {
    if (!p || +p.age < 18) return;
    const t = targets(p);
    if (p.pregnancy && p.pregnancy !== 'no') { renderPregnancy(p); return; }
    const liverRecent = Date.now() - (Number(localStorage.getItem(LIVER_KEY)) || 0) < WEEK;
    const safe = st.recipes.filter(r => allowed(r) && !(r.maxPerWeek && liverRecent));
    const avail = safe.filter(r => !missing(r).length);
    const pool = avail.length >= 4 ? avail : safe;
    const byMeal = Object.fromEntries(MEALS.map(([m]) => [m, pool.filter(r => r.meals.includes(m))]));
    MEALS.forEach(([m]) => { if (!byMeal[m].length) byMeal[m] = safe.filter(r => r.meals.includes(m)); });
    const empty = MEALS.filter(([m]) => !byMeal[m].length).map(([, l]) => l);
    if (empty.length) {
      st.plan = null;
      q('#dayPlan').innerHTML = `<p class="status warn">Con tus alergias no hay recetas para: ${empty.join(', ')}. Ajusta las exclusiones o consulta a un nutricionista para un plan personalizado.</p>`;
      return;
    }
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const options = [];
    for (let i = 0; i < 400; i++) {
      const combo = MEALS.map(([m]) => pick(byMeal[m]));
      if (new Set(combo.map(r => r.id)).size < combo.length && Object.values(byMeal).every(a => a.length > 1)) continue;
      const kcal = combo.reduce((s, r) => s + r.approxKcal, 0), prot = combo.reduce((s, r) => s + r.approxProtein, 0);
      const factor = Math.min(2, Math.max(0.75, Math.round(t.kcal / kcal * 4) / 4));
      const score = Math.abs(prot * factor - t.protein) / t.protein + Math.abs(kcal * factor - t.kcal) / t.kcal * 0.6 + combo.reduce((s, r) => s + missing(r).length, 0) * 0.15;
      options.push({ combo, factor, kcal: kcal * factor, prot: prot * factor, score });
    }
    if (!options.length) { q('#dayPlan').innerHTML = '<p class="status warn">No se pudo armar un plan con estas opciones.</p>'; return; }
    options.sort((a, b) => a.score - b.score);
    st.plan = options[Math.floor(Math.random() * Math.min(8, options.length))];
    if (st.plan.combo.some(r => r.maxPerWeek)) localStorage.setItem(LIVER_KEY, String(Date.now()));
    renderPlan(t);
  }

  function renderPlan(t) {
    const pl = st.plan; if (!pl) return;
    const shop = {};
    pl.combo.forEach(r => missing(r).forEach(id => { shop[id] = (shop[id] || 0) + r.ingredients[id] * pl.factor; }));
    const shopList = Object.entries(shop);
    const pct = Math.round(pl.prot / t.protein * 100);
    const tips = [];
    if (!st.allergies.has('huevo')) tips.push('1-2 huevos');
    if (!st.allergies.has('pescado')) tips.push('una lata de sardinas');
    if (!st.allergies.has('lacteos')) tips.push('un vaso de leche');
    tips.push('más caraotas o lentejas');
    q('#dayPlan').innerHTML = `
      <div class="section-heading" style="margin-top:18px"><h2>Plan de hoy</h2><button type="button" class="filter" id="replan">↻ Otro plan</button></div>
      <article class="goal-card">
        <div class="goal-row"><span>Calorías</span><strong>~${Math.round(pl.kcal / 10) * 10} / ${t.kcal}</strong></div><div class="bar"><i style="width:${Math.min(100, pl.kcal / t.kcal * 100)}%"></i></div>
        <div class="goal-row"><span>Proteína</span><strong>~${Math.round(pl.prot)} / ${t.protein} g</strong></div><div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div>
        ${pct < 85 ? `<p class="hint">Para llegar a la proteína con poco gasto añade: ${tips.join(', ')}.</p>` : ''}
      </article>
      ${pl.combo.map((r, i) => recipeCard(r, pl.factor, MEALS[i][1].toUpperCase())).join('')}
      <article class="routine-card"><p class="eyebrow">LISTA DE COMPRAS</p>${shopList.length ? `<ul class="ing">${shopList.map(([id, g]) => `<li>${household(id, g)}</li>`).join('')}</ul>` : '<p class="hint">✅ Tienes todo lo necesario en tu despensa.</p>'}</article>`;
    q('#replan').addEventListener('click', () => buildPlan(read(PROFILE_KEY, {})));
  }

  init();
})();
