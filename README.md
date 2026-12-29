# Preguntas en vivo

El orador lanza preguntas, el público responde desde un enlace (anónimo y sin cuenta) y las respuestas se proyectan en vivo.

**Probar sin publicar:** abre `orador.html` en Chrome. Funciona en modo demo, solo en ese navegador.

## Publicarla

### 1. Base de datos (Supabase)
1. Crea un proyecto **nuevo** en supabase.com (no uses el de otra aplicación).
2. En **SQL Editor**, pega todo `supabase.sql` y pulsa **Run** (una sola vez).
3. En **Authentication**, desactiva la opción que permite registrarse a nuevos usuarios (*Allow new users to sign up*). Así solo tú creas oradores.
4. En **Authentication > Users > Add user**, crea cada orador con correo y contraseña, y marca *Auto Confirm User*.

### 2. Conectar la página
En la configuración del proyecto (**Settings > API Keys**, o el botón **Connect**), copia la URL y la clave pública (*publishable* o *anon*) y pégalas en `config.js`.
Esa clave puede ser pública. La *secret* o *service_role* **nunca** va aquí.

### 3. Publicar (GitHub + Vercel)
1. Sube el contenido de esta carpeta a un repositorio de GitHub.
2. En Vercel, **Add New > Project**, elige el repositorio, *Framework Preset*: **Other**, y pulsa **Deploy**.
3. Entra a `https://tu-proyecto.vercel.app/orador.html`.

## Usarla en una charla
1. Crea una sala y prepara las preguntas.
2. Comparte el enlace por WhatsApp o proyecta el QR con **Abrir pantalla para proyectar**.
3. Pulsa **Lanzar pregunta**. El público la ve en unos 4 segundos.
4. Aprueba las respuestas abiertas para que salgan en pantalla. Si no quieres revisarlas, desmarca esa casilla.
5. Al terminar, descarga las respuestas para Excel.

## Ten en cuenta
- Un proyecto gratuito de Supabase se pausa tras cerca de una semana sin uso. Entra unos días antes de cada evento y reactívalo si hace falta.
- Se admite una respuesta por navegador y por pregunta. Quien use modo incógnito u otro equipo puede repetir: no sirve para votaciones formales.
- El orador no ve quién respondió. La página no guarda nombres; solo un número al azar por navegador, para evitar repetidos.
- Máximo 1000 respuestas por pregunta y 300 caracteres por respuesta.
- Los nombres de los menús de Supabase y Vercel pueden cambiar un poco.
