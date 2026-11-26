/* FitForge V0.3.1 · Copia de seguridad y almacenamiento persistente */
(() => {
  const q = s => document.querySelector(s);
  const PREFIX = 'fitforge';
  const msg = (t, type = '') => { const el = q('#backupMsg'); el.className = 'status ' + type; el.textContent = t; };

  /* ---------- Almacenamiento persistente ---------- */
  async function checkPersistence() {
    const el = q('#storageStatus');
    if (!navigator.storage || !navigator.storage.persist) { el.textContent = '⚠ Este navegador no permite proteger los datos. Exporta copias con frecuencia.'; return; }
    let ok = await navigator.storage.persisted();
    if (!ok) { try { ok = await navigator.storage.persist(); } catch { ok = false; } }
    let usage = '';
    try { const e = await navigator.storage.estimate(); usage = ` Uso: ${(e.usage / 1048576).toFixed(1)} MB.`; } catch { /* opcional */ }
    el.textContent = ok
      ? `✅ Almacenamiento protegido: el navegador no borrará tus datos por falta de espacio.${usage}`
      : `⚠ El navegador podría borrar tus datos si falta espacio (instalar la app o usarla seguido ayuda a protegerlos). Exporta copias con frecuencia.${usage}`;
  }

  /* ---------- IndexedDB (mismo esquema que body.js) ---------- */
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('fitforge', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function getPhotos() {
    const d = await db();
    return new Promise((res, rej) => { const r = d.transaction('photos').objectStore('photos').getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); });
  }
  async function replacePhotos(list) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('photos', 'readwrite'); const s = t.objectStore('photos');
      s.clear(); list.forEach(p => s.put(p));
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  }

  /* ---------- Exportar ---------- */
  q('#exportBtn').addEventListener('click', async () => {
    try {
      const local = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PREFIX)) local[k] = localStorage.getItem(k); }
      let photos = [];
      try { photos = await getPhotos(); } catch { /* sin fotos */ }
      const data = { app: 'FitForge', format: 1, exportedAt: new Date().toISOString(), local, photos };
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `fitforge-copia-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      msg(`✅ Copia exportada: ${Object.keys(local).length} grupos de datos y ${photos.length} foto(s).`, 'ok');
    } catch { msg('No se pudo exportar la copia.', 'warn'); }
  });

  /* ---------- Importar ---------- */
  q('#importInput').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 200 * 1048576) { msg('El archivo es demasiado grande.', 'warn'); return; }
    let data;
    try { data = JSON.parse(await file.text()); } catch { msg('El archivo no es una copia válida de FitForge.', 'warn'); return; }
    if (!data || data.app !== 'FitForge' || data.format !== 1 || typeof data.local !== 'object' || data.local === null || !Array.isArray(data.photos)) { msg('El archivo no es una copia válida de FitForge.', 'warn'); return; }
    // Lista blanca: solo claves conocidas y cada valor validado por tipo y rango.
    const clean = {}; let rejected = 0;
    Object.entries(data.local).forEach(([k, v]) => {
      const out = FF.KEYS.includes(k) ? FF.sanitizeKey(k, v) : null;
      out === null ? rejected++ : (clean[k] = out);
    });
    const photos = data.photos.slice(0, 500).map(FF.sanitizePhoto).filter(Boolean);
    rejected += Math.min(data.photos.length, 500) - photos.length;
    const when = FF.esc(data.exportedAt && !isNaN(Date.parse(data.exportedAt)) ? new Date(data.exportedAt).toLocaleString('es-VE') : 'fecha desconocida');
    if (!confirm(`Copia del ${when}: ${Object.keys(clean).length} grupos de datos y ${photos.length} foto(s).${rejected ? `\n${rejected} elemento(s) inválidos se descartarán.` : ''}\n\nSe REEMPLAZARÁN los datos actuales de este teléfono. ¿Continuar?`)) return;
    try {
      Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k));
      Object.entries(clean).forEach(([k, v]) => localStorage.setItem(k, v));
      await replacePhotos(photos);
      msg('✅ Copia restaurada. Recargando…', 'ok');
      setTimeout(() => location.reload(), 900);
    } catch { msg('No se pudo restaurar (¿espacio lleno?).', 'warn'); }
  });

  /* ---------- Borrar todo ---------- */
  q('#wipeBtn').addEventListener('click', async () => {
    if (!confirm('Se borrarán del teléfono: historial, sesión activa, medidas, fotos, despensa, alergias y perfil.\n\nEsta acción NO se puede deshacer. ¿Continuar?')) return;
    const word = prompt('Para confirmar escribe BORRAR');
    if ((word || '').trim().toUpperCase() !== 'BORRAR') { msg('Borrado cancelado.', ''); return; }
    try {
      Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k));
      await replacePhotos([]);
      if (window.caches) { try { (await caches.keys()).forEach(k => caches.delete(k)); } catch { /* opcional */ } }
      msg('✅ Todos tus datos fueron borrados. Recargando…', 'ok');
      setTimeout(() => location.reload(), 900);
    } catch { msg('No se pudieron borrar todos los datos. Bórralos desde los ajustes del navegador (Datos del sitio).', 'warn'); }
  });

  checkPersistence();
})();
