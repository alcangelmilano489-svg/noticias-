# Flash Noticioso

Sitio estático de demostración construido con HTML, CSS y JavaScript, sin proceso de compilación. Usa el SDK de Supabase desde jsDelivr para autenticación, datos compartidos y actualizaciones en tiempo real.

## Área editorial

Abre `editorial.html` desde el sitio publicado o desde un servidor local. Inicia sesión con el usuario editorial de Supabase para guardar los enlaces de WhatsApp, Instagram, Facebook, YouTube, TikTok, Telegram y otros canales. Al guardar, la configuración se actualiza en la base compartida y la vista pública la consulta para todos los visitantes; los cambios nuevos también se reciben mediante Supabase Realtime.

Las noticias se guardan en Supabase (tabla `noticias`) y sus fotos y videos en el bucket público `noticias-media` de Supabase Storage; IndexedDB solo es un caché local de cada navegador para verlas rápido y sin conexión. Al abrir el sitio, las noticias que solo existan en el caché local de un dispositivo se suben automáticamente a la nube, así que una noticia publicada desde el teléfono aparece después en la computadora y en cualquier otro dispositivo. El almacenamiento local puede tener límites; si un archivo es demasiado grande, el editor mostrará el error de guardado.

### Configurar Supabase

1. Abre el proyecto Supabase y ejecuta `supabase-schema.sql` en **SQL Editor**. El script crea la tabla de canales, activa Row Level Security, habilita lectura pública, autoriza únicamente el UUID editorial indicado y añade la tabla a `supabase_realtime`. También prepara la tabla de noticias: si fue creada a mano en el Table Editor con un `id` numérico (bigint) y columnas como `titulo` o `contenido` — una estructura que la página no puede usar y que hacía que ninguna noticia llegara a la nube — la corrige a `id` de texto con el JSON completo de la noticia, y crea el bucket `noticias-media` para las fotos y videos. Puedes ejecutarlo aunque ya lo hayas corrido antes: es idempotente.
2. Antes de ejecutar, confirma que el UUID de `site_channel_editors` corresponde al usuario que inicia sesión en **Authentication → Users**. Si cambias de usuario, actualiza el UUID y vuelve a ejecutar el `INSERT`.
3. `supabase-config.js` contiene la URL del proyecto y la clave `sb_publishable_`. Esa clave es pública y está limitada por las políticas RLS; nunca añadas una clave `service_role` al sitio.
4. En `editorial.html`, inicia sesión con la cuenta de Supabase ya creada y guarda los canales. No hace falta volver a desplegar Render después de cada cambio.
5. Si la tabla todavía no existe o RLS rechaza la escritura, el panel muestra el error. El botón **Descargar respaldo JSON** solo crea una copia manual.

La clave pública se configura en `supabase-config.js`; las noticias y sus medios se persisten en Supabase (tabla `noticias` + bucket `noticias-media`) y se comparten entre dispositivos.

## Publicar y actualizar noticias con WordPress

Para publicar noticias sin editar HTML, instala y activa el tema WordPress de `wordpress-theme/flash-noticioso.zip` en tu sitio. Como administrador, ve a **Usuarios → Añadir nuevo**, crea una cuenta para ti con un nombre de usuario y contraseña propios y asígnale el perfil **Editor**. Usa esa cuenta para iniciar sesión; luego abre **Área editorial** en el menú o visita `tusitio.com/area-editorial/`. WordPress administra la contraseña; no se guarda en el tema ni se muestra a los visitantes.

Allí puedes crear una noticia, asignar su categoría, añadir resumen, texto, referencia, foto de portada, varias fotos adicionales y un video, y elegir **Guardar borrador** o **Publicar noticia**. En **Canales para seguirnos**, agrega el enlace de WhatsApp, Instagram, Facebook, YouTube, TikTok, Telegram u otro canal y un mensaje de invitación; los enlaces configurados aparecen al pie del sitio público. Los borradores solo los ve el equipo editorial; al publicar, la portada se actualiza y evita repetir esa noticia en sus secciones. Para corregir una nota, vuelve a **Área editorial** y pulsa **Editar**.

En WordPress, el acceso discreto con ícono de engranaje solo aparece en el menú para cuentas editoriales que ya iniciaron sesión. Los visitantes no ven el acceso ni el formulario; si visitas la ruta sin iniciar sesión, WordPress te pedirá hacerlo. La versión estática local (`editorial.html`) no tiene autenticación y no debe subirse como sitio público.

Consulta [las instrucciones de instalación de WordPress](wordpress-theme/README.md). El tema WordPress mantiene su propio sistema editorial y no usa la configuración Supabase del sitio estático.

## Previsualizar la portada estática

Abre el proyecto con un servidor local de VS Code. La portada `index.html` muestra las noticias locales publicadas junto a las noticias de demostración; `article.html` conserva el artículo de ejemplo. Los enlaces de sección muestran solo las noticias de esa categoría; si aún no hay publicaciones, aparece un aviso en lugar de repetir artículos de otra sección. Para cambiar el contenido de demostración, puedes editar los comentarios `CONTENIDO EDITABLE` de `index.html` y `article.html`; esos cambios no se sincronizan con WordPress.

La maqueta se revisó con noticias del 7 al 12 de diciembre de 2026. En `index.html`, las seis notas identificadas como prueba (IDs `demo-prueba-*`) sirven para revisar las secciones; cada una tiene un resumen propio y un enlace a su fuente. No son publicaciones de Flash Noticioso: elimina o reemplaza esas tarjetas al terminar las pruebas y verifica fechas, cifras, contexto, fuentes y permisos antes de publicar. Las imágenes propias pueden guardarse en `assets/`; añade un texto descriptivo al atributo `alt` y el crédito correspondiente. El logotipo original se conserva en `assets/flash-noticioso-logo.jpeg` y `assets/flash-noticioso-logo-negro-plata-dorado.png`; la variante transparente aplicada sobre fondo azul noche es `assets/flash-noticioso-logo-azul-noche.png`.
