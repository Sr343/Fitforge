# FitForge · Base de investigación (V0.3)

Resumen de las referencias internacionales usadas para diseñar las funciones. Son orientativas y no sustituyen la evaluación de un profesional de la salud.

## Entrenamiento
- **OMS – Actividad física (adultos 18-64):** al menos 150 min/semana de actividad moderada (o 75 min vigorosa) y fortalecimiento muscular de los grandes grupos 2 o más días por semana. → Tarjeta "Meta semanal OMS" en Inicio.
  https://www.who.int/initiatives/behealthy/physical-activity
- **CDC (EE. UU.):** misma recomendación; la actividad puede repartirse en bloques cortos. https://www.cdc.gov/physical-activity-basics/guidelines/adults.html
- **Frontiers in Public Health (2026):** estrategias que ahorran tiempo (superseries, "exercise snacks", dosis mínimas) para cumplir la pauta de fuerza. → Base para futuras rutinas exprés.
  https://www.frontiersin.org/journals/public-health/articles/10.3389/fpubh.2026.1872337/full

## Nutrición
- **Morton et al., BJSM 2018 (49 ensayos, 1.863 personas):** con entrenamiento de fuerza, el beneficio de la proteína en masa magra se estabiliza en ~1,62 g/kg/día (IC hasta ~2,2). → Objetivo de 1,6 g/kg (1,8 en déficit).
  https://pubmed.ncbi.nlm.nih.gov/28698222/
- **FAO – Guías alimentarias basadas en alimentos:** más de 100 países (incl. Venezuela) recomiendan variedad, legumbres regulares, huevos/pescado/pollo, verduras y frutas, y almidones como base. → Recetas con arroz, harina de maíz, caraotas, lentejas, huevos, sardinas, etc.
  https://www.fao.org/nutrition/education/food-dietary-guidelines/home/en/
- **FAO – Costo y asequibilidad de una dieta saludable:** el precio es una barrera principal. → Recetas con nivel de costo ($/$$) y despensa basada en productos básicos y no perecederos.
- Calorías: ecuación de Mifflin-St Jeor × factor de actividad (estimación estándar).

## Análisis por imagen
- **npj Digital Medicine 2022 (Majmudar et al.):** modelos entrenados específicamente con fotos 2D de smartphone pueden estimar % de grasa con error medio ~2 puntos frente a DXA. Requieren modelos propietarios entrenados con DXA; no es reproducible con un modelo genérico de pose.
  https://www.nature.com/articles/s41746-022-00628-3
- **Google MediaPipe Pose Landmarker:** 33 puntos corporales, se ejecuta en el navegador con WebAssembly, sin subir la imagen. → Análisis de postura y simetría (hombros, caderas, cabeza, alineación).
  https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker
- **Decisión de diseño:** la foto se usa para postura/simetría y comparación visual; el % de grasa se estima con medidas de cinta (fórmula de la Marina de EE. UU.) y la relación cintura/altura (referencia habitual < 0,5).
