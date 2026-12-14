<?php
if (!defined('ABSPATH') || !current_user_can('edit_posts')) {
    return;
}

$editing_post = null;
$edit_post_id = isset($_GET['editorial_edit']) ? absint($_GET['editorial_edit']) : 0;
if ($edit_post_id) {
    $candidate = get_post($edit_post_id);
    if ($candidate && $candidate->post_type === 'post' && current_user_can('edit_post', $edit_post_id)) {
        $editing_post = $candidate;
    }
}

$categories = get_categories(array(
    'hide_empty' => false,
    'exclude' => array((int) get_option('default_category')),
));
$editing_video_id = $editing_post ? absint(get_post_meta($editing_post->ID, '_flash_noticioso_video_id', true)) : 0;
$editing_gallery_ids = $editing_post ? get_post_meta($editing_post->ID, '_flash_noticioso_gallery_ids', true) : array();
$editing_category_ids = $editing_post ? wp_get_post_categories($editing_post->ID) : array();
$selected_category_id = !empty($editing_category_ids) ? (int) $editing_category_ids[0] : 0;
$posts_args = array(
    'post_type' => 'post',
    'post_status' => array('publish', 'draft', 'pending', 'future'),
    'posts_per_page' => 12,
    'orderby' => 'modified',
    'order' => 'DESC',
);
if (!current_user_can('edit_others_posts')) {
    $posts_args['author'] = get_current_user_id();
}
$editor_posts = get_posts($posts_args);

$editor_messages = array(
    'published' => __('Noticia publicada y visible para los visitantes.', 'flash-noticioso'),
    'draft_saved' => __('Borrador guardado. Aún no es visible para los visitantes.', 'flash-noticioso'),
    'missing_fields' => __('Escribe un titular y elige una categoría antes de guardar.', 'flash-noticioso'),
    'invalid_action' => __('No se reconoció la acción solicitada. Inténtalo de nuevo.', 'flash-noticioso'),
    'invalid_source' => __('La referencia debe ser una URL válida que empiece por http:// o https://.', 'flash-noticioso'),
    'media_error' => __('La noticia se guardó, pero no se pudo subir uno de los archivos. Revisa el tamaño permitido por tu sitio e inténtalo de nuevo.', 'flash-noticioso'),
    'invalid_media' => __('No se pudo usar el archivo: los campos de fotos admiten imágenes y el campo de video admite archivos de video.', 'flash-noticioso'),
    'channels_saved' => __('Canales guardados. Los enlaces configurados ya aparecen en el pie público del sitio.', 'flash-noticioso'),
    'invalid_channel' => __('Cada canal debe tener una URL válida que empiece por http:// o https://.', 'flash-noticioso'),
);
$editor_status = isset($_GET['editorial_status']) ? sanitize_key(wp_unslash($_GET['editorial_status'])) : '';
$channel_settings = flash_noticioso_get_channel_settings();
$channel_fields = flash_noticioso_channel_fields();
?>
<section class="editorial-panel" id="editorial" aria-labelledby="editorial-title">
    <div class="editorial-panel-heading">
        <div>
            <span class="eyebrow"><?php esc_html_e('Solo visible para el equipo editorial', 'flash-noticioso'); ?></span>
            <h2 id="editorial-title"><?php esc_html_e('Área editorial', 'flash-noticioso'); ?></h2>
        </div>
        <?php if ($editing_post) : ?>
            <a class="text-link" href="<?php echo esc_url(home_url('/area-editorial/#editorial')); ?>"><?php esc_html_e('Cancelar edición', 'flash-noticioso'); ?></a>
        <?php endif; ?>
    </div>

    <?php if (isset($editor_messages[$editor_status])) : ?>
        <p class="editorial-message" role="status" aria-live="polite"><?php echo esc_html($editor_messages[$editor_status]); ?></p>
    <?php endif; ?>

    <section class="editorial-panel channel-settings-panel" id="canales" aria-labelledby="channel-settings-title">
        <div class="editorial-panel-heading">
            <div>
                <span class="eyebrow"><?php esc_html_e('Presencia del medio', 'flash-noticioso'); ?></span>
                <h3 id="channel-settings-title"><?php esc_html_e('Canales para seguirnos', 'flash-noticioso'); ?></h3>
            </div>
        </div>
        <p class="editorial-help"><?php esc_html_e('Completa los enlaces que quieras mostrar. Aparecerán bajo “Síguenos” al pie de la portada y de las noticias publicadas.', 'flash-noticioso'); ?></p>
        <form class="editorial-form" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" method="post">
            <input type="hidden" name="action" value="flash_noticioso_save_channels">
            <?php wp_nonce_field('flash_noticioso_save_channels', 'flash_noticioso_channels_nonce'); ?>

            <label class="editorial-field editorial-field-full">
                <span><?php esc_html_e('Mensaje para invitar a seguir los canales', 'flash-noticioso'); ?></span>
                <input name="invite" type="text" maxlength="160" value="<?php echo isset($channel_settings['invite']) ? esc_attr($channel_settings['invite']) : ''; ?>" placeholder="<?php esc_attr_e('Síguenos en nuestros canales oficiales', 'flash-noticioso'); ?>">
            </label>
            <?php foreach ($channel_fields as $key => $label) : ?>
                <label class="editorial-field">
                    <span><?php echo esc_html($label); ?></span>
                    <input name="<?php echo esc_attr($key); ?>" type="url" value="<?php echo isset($channel_settings[$key]) ? esc_attr($channel_settings[$key]) : ''; ?>" placeholder="https://..." inputmode="url">
                </label>
            <?php endforeach; ?>
            <label class="editorial-field">
                <span><?php esc_html_e('Nombre del otro canal', 'flash-noticioso'); ?></span>
                <input name="other_label" type="text" maxlength="60" value="<?php echo isset($channel_settings['other_label']) ? esc_attr($channel_settings['other_label']) : ''; ?>" placeholder="<?php esc_attr_e('Por ejemplo: X o web oficial', 'flash-noticioso'); ?>">
            </label>
            <div class="editorial-actions editorial-field-full">
                <button class="button button-publish" type="submit"><?php esc_html_e('Guardar canales', 'flash-noticioso'); ?></button>
            </div>
        </form>
    </section>

    <form class="editorial-form" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" method="post" enctype="multipart/form-data">
        <input type="hidden" name="action" value="flash_noticioso_save_article">
        <input type="hidden" name="post_id" value="<?php echo $editing_post ? esc_attr($editing_post->ID) : '0'; ?>">
        <?php wp_nonce_field('flash_noticioso_save_article', 'flash_noticioso_editor_nonce'); ?>

        <label class="editorial-field editorial-field-full">
            <span><?php esc_html_e('Titular', 'flash-noticioso'); ?></span>
            <input name="post_title" type="text" required maxlength="200" value="<?php echo $editing_post ? esc_attr(get_the_title($editing_post)) : ''; ?>">
        </label>

        <label class="editorial-field">
            <span><?php esc_html_e('Categoría', 'flash-noticioso'); ?></span>
            <select name="post_category" required>
                <option value=""><?php esc_html_e('Selecciona una categoría', 'flash-noticioso'); ?></option>
                <?php foreach ($categories as $category) : ?>
                    <option value="<?php echo esc_attr($category->term_id); ?>" <?php selected($selected_category_id, $category->term_id); ?>><?php echo esc_html($category->name); ?></option>
                <?php endforeach; ?>
            </select>
        </label>

        <label class="editorial-field">
            <span><?php esc_html_e('Resumen', 'flash-noticioso'); ?></span>
            <textarea name="post_excerpt" rows="3"><?php echo $editing_post ? esc_textarea($editing_post->post_excerpt) : ''; ?></textarea>
        </label>

        <label class="editorial-field editorial-field-full">
            <span><?php esc_html_e('Texto de la noticia', 'flash-noticioso'); ?></span>
            <textarea name="post_content" rows="10"><?php echo $editing_post ? esc_textarea($editing_post->post_content) : ''; ?></textarea>
        </label>

        <label class="editorial-field editorial-field-full">
            <span><?php esc_html_e('Referencia consultada (opcional)', 'flash-noticioso'); ?></span>
            <input name="source_url" type="url" value="<?php echo $editing_post ? esc_attr(get_post_meta($editing_post->ID, '_flash_noticioso_source_url', true)) : ''; ?>" placeholder="https://">
        </label>

        <?php if (current_user_can('upload_files')) : ?>
            <label class="editorial-field editorial-field-full">
                <span><?php esc_html_e('Foto de portada (opcional)', 'flash-noticioso'); ?></span>
                <input name="featured_image" type="file" accept="image/*">
                <?php if ($editing_post && has_post_thumbnail($editing_post->ID)) : ?>
                    <span class="editorial-help"><?php esc_html_e('Si seleccionas una imagen nueva, reemplazará la actual.', 'flash-noticioso'); ?></span>
                <?php endif; ?>
            </label>
            <label class="editorial-field editorial-field-full">
                <span><?php esc_html_e('Fotos adicionales (opcional)', 'flash-noticioso'); ?></span>
                <input name="additional_images[]" type="file" accept="image/*" multiple>
                <?php if ($editing_gallery_ids) : ?>
                    <span class="editorial-help"><?php echo esc_html(sprintf(__('Esta noticia ya tiene %d foto(s) adicional(es); las nuevas se agregarán a la galería.', 'flash-noticioso'), count((array) $editing_gallery_ids))); ?></span>
                <?php endif; ?>
            </label>
            <label class="editorial-field editorial-field-full">
                <span><?php esc_html_e('Video (opcional)', 'flash-noticioso'); ?></span>
                <input name="video_file" type="file" accept="video/*">
                <span class="editorial-help">
                    <?php
                    printf(
                        esc_html__('Tamaño máximo permitido por tu sitio: %s. Si subes otro video, reemplazará el actual.', 'flash-noticioso'),
                        esc_html(size_format(wp_max_upload_size()))
                    );
                    ?>
                    <?php if ($editing_video_id && wp_get_attachment_url($editing_video_id)) : ?>
                        <a href="<?php echo esc_url(wp_get_attachment_url($editing_video_id)); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e('Ver video actual', 'flash-noticioso'); ?></a>
                    <?php endif; ?>
                </span>
            </label>
        <?php endif; ?>

        <div class="editorial-actions editorial-field-full">
            <button class="button button-draft" type="submit" name="editorial_intent" value="draft"><?php esc_html_e('Guardar borrador', 'flash-noticioso'); ?></button>
            <?php if (current_user_can('publish_posts')) : ?>
                <button class="button button-publish" type="submit" name="editorial_intent" value="publish"><?php echo $editing_post && $editing_post->post_status === 'publish' ? esc_html__('Guardar y actualizar', 'flash-noticioso') : esc_html__('Publicar noticia', 'flash-noticioso'); ?></button>
            <?php endif; ?>
        </div>
    </form>

    <div class="editorial-posts">
        <h3><?php esc_html_e('Noticias y borradores', 'flash-noticioso'); ?></h3>
        <?php if ($editor_posts) : ?>
            <ul>
                <?php foreach ($editor_posts as $editor_post) : ?>
                    <li>
                        <span>
                            <strong><?php echo esc_html(get_the_title($editor_post)); ?></strong>
                            <small><?php echo esc_html(get_post_status_object($editor_post->post_status)->label); ?> · <?php echo esc_html(get_the_date('j M Y', $editor_post)); ?></small>
                        </span>
                        <?php if (current_user_can('edit_post', $editor_post->ID)) : ?>
                            <a class="text-link" href="<?php echo esc_url(add_query_arg('editorial_edit', $editor_post->ID, home_url('/area-editorial/')) . '#editorial'); ?>"><?php esc_html_e('Editar', 'flash-noticioso'); ?></a>
                        <?php endif; ?>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php else : ?>
            <p class="editorial-help"><?php esc_html_e('Todavía no tienes noticias ni borradores.', 'flash-noticioso'); ?></p>
        <?php endif; ?>
    </div>
</section>
