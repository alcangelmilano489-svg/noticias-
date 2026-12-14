# Tema WordPress Flash Noticioso

Este tema conecta la portada a los artículos publicados en WordPress. El equipo editorial puede crear, editar y publicar noticias desde **Área editorial**, una página separada y protegida que no forma parte de la portada pública.

## Instalación

1. Inicia sesión en el panel de tu sitio WordPress con una cuenta que pueda instalar temas.
2. Usa el ZIP actualizado del tema en **Apariencia → Temas → Añadir nuevo → Subir tema**. No hace falta usar la terminal. La carpeta fuente es `wordpress-theme/flash-noticioso`.
3. Pulsa **Instalar ahora** y luego **Activar**. Si WordPress lo solicita, asigna la portada en **Ajustes → Lectura**.
4. El tema crea las categorías iniciales: Nacional, Mundo, Cultura, Economía, Tecnología, Deportes y Opinión. Puedes reemplazar el logo desde **Apariencia → Personalizar → Identidad del sitio**.
5. En **Usuarios → Añadir nuevo**, crea una cuenta editorial, asígnale el perfil **Editor** y define la contraseña que usarás para iniciar sesión. El pequeño engranaje de **Área editorial** aparecerá en el menú solo después de iniciar sesión con esa cuenta; los visitantes no lo ven. También puedes visitar `tusitio.com/area-editorial/`: WordPress te pedirá iniciar sesión y no mostrará el formulario a visitantes.

## Editar y publicar noticias

En **Área editorial**, completa titular, categoría, resumen y texto. También puedes añadir una referencia, una foto de portada, varias fotos para una galería y un archivo de video. En **Canales para seguirnos**, guarda el mensaje de invitación y los enlaces oficiales de WhatsApp, Instagram, Facebook, YouTube, TikTok, Telegram y otro canal; los enlaces añadidos aparecen al pie de la portada y de las noticias. Los archivos respetan los límites de tamaño y formatos que permita tu proveedor de hosting. **Guardar borrador** no muestra la noticia al público; **Publicar noticia** la publica y actualiza la portada. En la lista puedes pulsar **Editar** para volver a abrir una noticia en el panel editorial.

La portada excluye cada noticia ya mostrada para no repetirla entre el destacado, las recientes y las categorías. Los borradores y las noticias privadas no son visibles para el público.

La portada no inventa contenido para categorías vacías. Si todavía no hay entradas publicadas, se muestra un mensaje en lugar de noticias ficticias. Los borradores y entradas privadas no son visibles para el público.

## Nota

El panel no se puede mostrar en el `index.html` estático: requiere que el tema esté instalado en WordPress y que el equipo editorial haya iniciado sesión. La ruta `/area-editorial/` lleva al inicio de sesión de WordPress si aún no has iniciado sesión. La página estática `editorial.html` no tiene autenticación; úsala solo como demostración local y no la publiques. No compartas contraseñas ni claves.

El ZIP incluido en esta carpeta se genera desde la fuente actual y contiene `editorial-panel.php`. Después de instalar la nueva versión, inicia sesión y abre `/area-editorial/`. Si WordPress devuelve un error 404 en esa ruta, visita **Ajustes → Enlaces permanentes** y pulsa **Guardar cambios** para actualizar las reglas de URL.
