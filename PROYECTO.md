# OMY'S WOOD ART — Brief
Carpintería a medida en Puerto Rico, operada por un matrimonio. Sitio en español de Puerto Rico, tono cálido, claro y artesanal.

## Stack
HTML + CSS nativo + JavaScript vanilla (módulos ES). Sin frameworks, sin build step. Backend: Supabase (Postgres, Auth, Storage, Edge Functions) con supabase-js v2. Sitio estático de una sola página con anclas, más /admin aparte.

## Colores
Verde #2B8C3B (solo acento) · Ámber #C87500 (botones) · Madera #714018 (títulos) · Crema #F7F2EA (fondo claro) · Oscuro #1A120B (fondo modo oscuro). Titulares en serif sobria, textos en sans-serif limpia.

## Carpetas
index.html · admin/index.html · css/ · js/ · assets/ · config.example.js · supabase-setup.sql · SUPABASE.md · supabase/functions/
(Productos, precios y pinturas se editan en Supabase → Table Editor; ver SUPABASE.md. Los SQL viejos están en sql-antiguo/.)

## Reglas de trabajo (OBLIGATORIAS)
1. Haz SOLO la tarea que te pida, nada adicional.
2. Un archivo por vez. Ningún archivo debe pasar de ~250 líneas; si crece, divídelo en varios.
3. No uses innerHTML con datos de usuario (usa textContent).
4. Nunca escribas contraseñas ni llaves secretas. Solo URL y anon key públicas en config.js.
5. Respeta prefers-reduced-motion y que todo sea responsivo (360px a escritorio).
6. Al terminar, resume en 5 líneas máximo qué creaste y cómo probarlo. No empieces la siguiente tarea.
7. Si usas una imagen que no existe, crea un placeholder y avísame.