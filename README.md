# FitForge V0.3.2

Prototipo móvil funcional para generar rutinas de peso corporal, gimnasio o mixtas.

## Alcance V0.1
- Interfaz móvil responsive con navegación inferior.
- Inicio, generador, biblioteca y progreso.
- Generador por modalidad, zona, duración y nivel.
- Base JSON de 100 ejercicios.
- Historial local con localStorage.
- Tema oscuro/claro.

## Cómo ejecutar
Por seguridad del navegador, `fetch()` puede bloquear el JSON si se abre `index.html` con doble clic. Ejecútalo con un servidor local:

### Opción rápida con Python
```bash
python -m http.server 8080
```
Luego abre `http://localhost:8080`.

### VS Code
Usa la extensión **Live Server** y abre `index.html`.

## Estructura
- `index.html`: estructura de la app.
- `assets/styles.css`: diseño responsive.
- `assets/app.js`: navegación, filtros, generador e historial.
- `data/exercises.json`: catálogo de ejercicios.

## Esquema de cada ejercicio
- `id`: identificador estable.
- `name` y `aliases`: nombre y términos alternativos.
- `mode`: bodyweight, gym o mixed.
- `primaryMuscles` y `secondaryMuscles`.
- `equipment`, `level` y `movement`.
- `defaultSets`, `repRange` y `restSeconds`.
- Opcionalmente `instructions` y `cautions`.

## Límite de esta versión
La V0.1 genera y guarda rutinas localmente. Incluye modo de entrenamiento, registro de series, peso, repeticiones y temporizador ajustable. Todavía no incluye autenticación, sincronización ni PWA instalable.

## Seguridad
La app no diagnostica lesiones. Si un movimiento causa dolor agudo, debe detenerse. Los ejercicios con barra, banco, rack o superficies elevadas requieren equipo estable y técnica adecuada.


## Cambios V0.2.1
- Persistencia automática del entrenamiento activo mediante `fitforgeActiveWorkout`.
- Recuperación de ejercicio, serie, registros y descanso después de recargar la página.
- Temporizador basado en `restEndTime` y `Date.now()`.
- Generador equilibrado por patrones de movimiento.
- Modalidad mixta con reparto aproximado 50/50.


## Cambios V0.3
### Análisis corporal (pestaña Cuerpo)
- Foto frontal o lateral desde la cámara del teléfono.
- Detección automática de pose en el dispositivo (MediaPipe Pose Landmarker). La primera vez descarga ~10 MB; después queda en caché.
- Modo manual automático si no hay conexión: tocas hombros/caderas (frontal) u oreja/hombro/cadera/tobillo (lateral).
- Métricas: inclinación de hombros y caderas, desplazamiento lateral, relación hombros/cadera, cabeza adelantada y alineación de cadera.
- Sugerencias de ejercicios de la biblioteca según lo detectado.
- Galería privada (IndexedDB) y comparador antes/después con deslizador y diferencias numéricas.
- Medidas con cinta: % de grasa estimado (Marina de EE. UU.), masa magra, cintura/altura, IMC e historial.

### Guía de comida (pestaña Comida)
- 35 ingredientes básicos de despensa con nombres por país (VE, CO, MX, AR, CL, RD, ES).
- 30 recetas sencillas y baratas (1-35 min) con calorías y proteína aproximadas.
- Despensa: marcas lo que tienes y se muestran las recetas que puedes hacer ya.
- Calorías (Mifflin-St Jeor) y proteína (1,6 g/kg; 1,8 en déficit) según objetivo.
- Plan diario automático (desayuno, almuerzo, merienda, cena) ajustando porciones, con lista de compras de lo que falta.

### Otros
- Meta semanal OMS en Inicio (2 días de fuerza + 150 min).
- Tarjeta para continuar una sesión sin terminar.
- Ver `RESEARCH.md` para las fuentes.

## Privacidad
Fotos, medidas y planes se guardan solo en el navegador del teléfono. Borrar los datos del sitio los elimina.


## Cambios V0.3.1
1. **Mínimo calórico de seguridad:** el plan nunca baja de 1.200 kcal (mujer) / 1.500 kcal (hombre); si el cálculo queda por debajo, se avisa.
2. **Solo adultos:** el plan de comida exige 18+ y la pestaña Cuerpo pide confirmar la mayoría de edad.
3. **Foto:** botones separados de Cámara y Galería (antes Android abría solo la cámara).
4. **Legumbres:** cantidades indicadas en seco con su equivalencia en cocido (gramos y tazas).
5. **Copia de seguridad:** Exportar/Importar a JSON (historial, medidas, fotos, despensa, alergias, perfil) y solicitud de almacenamiento persistente. Pestaña Progreso.
6. **Alergias / no como:** huevo, lácteos, gluten, maní y pescado. Oculta recetas, bloquea ingredientes y adapta los consejos de proteína.
7. **Unidades caseras:** tazas, huevos, latas, cucharadas, piezas, con los gramos como referencia.
- La despensa empieza vacía: el usuario marca lo que realmente tiene.


## Cambios V0.3.2 (auditoría)
### Seguridad
- Nuevo `assets/guard.js` (se carga primero): valida por lista blanca, tipo y rango todo lo guardado en localStorage al arrancar.
- Importación estricta: solo claves conocidas, valores validados y fotos con data-URL base64 completa; lo inválido se descarta y se informa.
- Todo texto mostrado se escapa (historial, rutina, sesión, biblioteca, medidas, galería).
- La sesión activa guarda solo IDs de ejercicios; los datos se reconstruyen desde `exercises.json`.
### Privacidad
- Botón "Borrar todos mis datos" (doble confirmación escribiendo BORRAR).
- Las medidas se pueden eliminar una a una.
- Aviso claro: la descarga del modelo revela la IP a jsDelivr/Google; las fotos no están cifradas.
### Nutrición
- Hígado: 100 g por porción, máximo una vez por semana en el plan, aviso de vitamina A y oculto en embarazo/lactancia.
- Campo Embarazo / lactancia: no se calculan calorías ni déficit; se remite a profesional y se dan pautas de seguridad alimentaria.

Pendiente: CSP, MediaPipe alojado localmente, copia cifrada con contraseña, protecciones contra trastornos alimentarios y regla de verduras.


Publicado en GitHub Pages.
