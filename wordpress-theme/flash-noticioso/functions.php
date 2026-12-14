<?php

if (!defined('ABSPATH')) {
    exit;
}

function flash_noticioso_setup()
{
    load_theme_textdomain('flash-noticioso', get_template_directory() . '/languages');
    add_theme_support('title-tag');
    add_theme_support('post-thumbnails');
    add_theme_support('html5', array('search-form', 'comment-form', 'comment-list', 'gallery', 'caption', 'style', 'script'));
    add_theme_support('custom-logo', array('height' => 180, 'width' => 180, 'flex-height' => true, 'flex-width' => true));
    register_nav_menus(array('primary' => __('Navegación principal', 'flash-noticioso')));
}
add_action('after_setup_theme', 'flash_noticioso_setup');

function flash_noticioso_register_assets()
{
    $theme_version = wp_get_theme()->get('Version');
    wp_enqueue_style('flash-noticioso-layout', get_theme_file_uri('/assets/styles.css'), array(), $theme_version);
    wp_enqueue_script('flash-noticioso-script', get_theme_file_uri('/assets/script.js'), array(), $theme_version, true);
}
add_action('wp_enqueue_scripts', 'flash_noticioso_register_assets');

function flash_noticioso_register_editorial_route()
{
    add_rewrite_rule('^area-editorial/?$', 'index.php?flash_noticioso_editorial=1', 'top');
}
add_action('init', 'flash_noticioso_register_editorial_route');

function flash_noticioso_editorial_query_var($query_vars)
{
    $query_vars[] = 'flash_noticioso_editorial';
    return $query_vars;
}
add_filter('query_vars', 'flash_noticioso_editorial_query_var');

function flash_noticioso_render_editorial_page()
{
    if (!get_query_var('flash_noticioso_editorial')) {
        return;
    }

    if (!is_user_logged_in()) {
        wp_safe_redirect(wp_login_url(home_url('/area-editorial/')));
        exit;
    }

    if (!current_user_can('edit_posts')) {
        wp_die(esc_html__('No tienes permiso para acceder al área editorial.', 'flash-noticioso'), '', array('response' => 403));
    }

    nocache_headers();
    get_header();
    ?>
    <main id="contenido" class="shell editorial-page">
        <?php get_template_part('editorial-panel'); ?>
    </main>
    <?php
    get_footer();
    exit;
}
add_action('template_redirect', 'flash_noticioso_render_editorial_page', 0);

function flash_noticioso_create_categories()
{
    $categories = array(
        'Nacional' => 'nacional',
        'Mundo' => 'mundo',
        'Cultura' => 'cultura',
        'Economía' => 'economia',
        'Tecnología' => 'tecnologia',
        'Deportes' => 'deportes',
        'Opinión' => 'opinion',
    );

    foreach ($categories as $name => $slug) {
        if (!term_exists($slug, 'category')) {
            wp_insert_term($name, 'category', array('slug' => $slug));
        }
    }

    flush_rewrite_rules(false);
}
add_action('after_switch_theme', 'flash_noticioso_create_categories');

function flash_noticioso_query_posts($limit, $excluded_ids = array(), $category_id = 0)
{
    $args = array(
        'post_status' => 'publish',
        'posts_per_page' => absint($limit),
        'post__not_in' => array_map('absint', $excluded_ids),
        'ignore_sticky_posts' => true,
        'orderby' => 'date',
        'order' => 'DESC',
    );

    if ($category_id) {
        $args['cat'] = absint($category_id);
    }

    return get_posts($args);
}

function flash_noticioso_category_name($post_id)
{
    $categories = get_the_category($post_id);
    $default_category_id = (int) get_option('default_category');
    foreach ($categories as $category) {
        if ((int) $category->term_id !== $default_category_id) {
            return $category->name;
        }
    }

    return __('Actualidad', 'flash-noticioso');
}

function flash_noticioso_render_image($post_id, $size = 'medium_large', $loading = 'lazy')
{
    if (has_post_thumbnail($post_id)) {
        $image_id = get_post_thumbnail_id($post_id);
        $alt = get_post_meta($image_id, '_wp_attachment_image_alt', true);
        if (!$alt) {
            $alt = get_the_title($post_id);
        }
        echo get_the_post_thumbnail($post_id, $size, array(
            'alt' => esc_attr($alt),
            'loading' => $loading,
        ));
        return;
    }

    echo '<span class="image-placeholder" aria-hidden="true">' . esc_html__('Imagen no disponible', 'flash-noticioso') . '</span>';
}

function flash_noticioso_render_video($post_id)
{
    $video_id = absint(get_post_meta($post_id, '_flash_noticioso_video_id', true));
    $video_url = $video_id ? wp_get_attachment_url($video_id) : false;
    $mime_type = $video_id ? get_post_mime_type($video_id) : '';
    if (!$video_url || strpos($mime_type, 'video/') !== 0) {
        return;
    }

    $video_args = array(
        'src' => $video_url,
        'preload' => 'metadata',
    );
    if (has_post_thumbnail($post_id)) {
        $video_args['poster'] = wp_get_attachment_image_url(get_post_thumbnail_id($post_id), 'large');
    }

    echo '<figure class="article-video">' . wp_video_shortcode($video_args) . '</figure>';
}

function flash_noticioso_render_photo_gallery($post_id)
{
    $gallery_ids = get_post_meta($post_id, '_flash_noticioso_gallery_ids', true);
    if (!is_array($gallery_ids) || !$gallery_ids) {
        return;
    }

    echo '<div class="article-gallery">';
    foreach ($gallery_ids as $gallery_id) {
        $gallery_id = absint($gallery_id);
        if (!$gallery_id || !wp_attachment_is_image($gallery_id)) {
            continue;
        }

        echo '<figure class="article-gallery-item">';
        echo wp_get_attachment_image($gallery_id, 'large', false, array('loading' => 'lazy'));
        $caption = wp_get_attachment_caption($gallery_id);
        if ($caption) {
            echo '<figcaption>' . esc_html($caption) . '</figcaption>';
        }
        echo '</figure>';
    }
    echo '</div>';
}

function flash_noticioso_render_logo()
{
    $logo_id = (int) get_theme_mod('custom_logo');
    if ($logo_id) {
        $alt = get_post_meta($logo_id, '_wp_attachment_image_alt', true);
        echo wp_get_attachment_image($logo_id, 'full', false, array(
            'class' => 'brand-logo',
            'alt' => esc_attr($alt ? $alt : get_bloginfo('name')),
        ));
        return;
    }

    echo '<img class="brand-logo" src="' . esc_url(get_theme_file_uri('/assets/flash-noticioso-logo-azul-noche.png')) . '" alt="' .
        esc_attr__('Flash Noticioso · Tecnología y más', 'flash-noticioso') . '">';
}

function flash_noticioso_render_card($post_id)
{
    $date_iso = get_the_date('c', $post_id);
    $search_text = get_the_title($post_id) . ' ' . get_the_excerpt($post_id);
    ?>
    <article class="news-card" data-search="<?php echo esc_attr(wp_strip_all_tags($search_text)); ?>">
        <a class="card-image image-link" href="<?php echo esc_url(get_permalink($post_id)); ?>" aria-label="<?php echo esc_attr(sprintf(__('Leer: %s', 'flash-noticioso'), get_the_title($post_id))); ?>">
            <?php flash_noticioso_render_image($post_id); ?>
        </a>
        <div class="card-copy">
            <span class="category-label"><?php echo esc_html(flash_noticioso_category_name($post_id)); ?></span>
            <h3><a href="<?php echo esc_url(get_permalink($post_id)); ?>"><?php echo esc_html(get_the_title($post_id)); ?></a></h3>
            <p><?php echo esc_html(wp_trim_words(get_the_excerpt($post_id), 24)); ?></p>
            <time datetime="<?php echo esc_attr($date_iso); ?>"><?php echo esc_html(get_the_date('j M Y', $post_id)); ?></time>
        </div>
    </article>
    <?php
}

function flash_noticioso_render_latest_item($post_id)
{
    ?>
    <article class="latest-item">
        <time datetime="<?php echo esc_attr(get_the_date('c', $post_id)); ?>"><?php echo esc_html(get_the_date('j M', $post_id)); ?></time>
        <div>
            <span class="category-label"><?php echo esc_html(flash_noticioso_category_name($post_id)); ?></span>
            <h3><a href="<?php echo esc_url(get_permalink($post_id)); ?>"><?php echo esc_html(get_the_title($post_id)); ?></a></h3>
        </div>
    </article>
    <?php
}

function flash_noticioso_add_source_meta_box()
{
    add_meta_box(
        'flash-noticioso-source',
        __('Referencia editorial', 'flash-noticioso'),
        'flash_noticioso_render_source_meta_box',
        'post',
        'side',
        'default'
    );
}
add_action('add_meta_boxes_post', 'flash_noticioso_add_source_meta_box');

function flash_noticioso_render_source_meta_box($post)
{
    wp_nonce_field('flash_noticioso_save_source', 'flash_noticioso_source_nonce');
    $source_url = get_post_meta($post->ID, '_flash_noticioso_source_url', true);
    ?>
    <label for="flash-noticioso-source-url"><?php esc_html_e('Enlace de referencia (opcional)', 'flash-noticioso'); ?></label>
    <input id="flash-noticioso-source-url" name="flash_noticioso_source_url" type="url" class="widefat" value="<?php echo esc_attr($source_url); ?>" placeholder="https://...">
    <p class="description"><?php esc_html_e('Guarda aquí la referencia usada para verificar la nota. Se muestra como un enlace discreto al final del artículo.', 'flash-noticioso'); ?></p>
    <?php
}

function flash_noticioso_save_source_meta($post_id)
{
    if (!isset($_POST['flash_noticioso_source_nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['flash_noticioso_source_nonce'])), 'flash_noticioso_save_source')) {
        return;
    }

    if ((defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) || wp_is_post_revision($post_id) || !current_user_can('edit_post', $post_id)) {
        return;
    }

    $raw_url = isset($_POST['flash_noticioso_source_url']) ? trim(wp_unslash($_POST['flash_noticioso_source_url'])) : '';
    if ($raw_url === '') {
        delete_post_meta($post_id, '_flash_noticioso_source_url');
        return;
    }

    $source_url = esc_url_raw($raw_url, array('http', 'https'));
    if (!$source_url || !wp_http_validate_url($source_url)) {
        set_transient('flash_noticioso_source_error_' . get_current_user_id(), true, MINUTE_IN_SECONDS);
        return;
    }

    update_post_meta($post_id, '_flash_noticioso_source_url', $source_url);
}
add_action('save_post_post', 'flash_noticioso_save_source_meta');

function flash_noticioso_source_admin_notice()
{
    $key = 'flash_noticioso_source_error_' . get_current_user_id();
    if (get_transient($key)) {
        delete_transient($key);
        echo '<div class="notice notice-error is-dismissible"><p>' .
            esc_html__('La referencia no se guardó. Introduce una dirección web válida que empiece por http:// o https://.', 'flash-noticioso') .
            '</p></div>';
    }
}
add_action('admin_notices', 'flash_noticioso_source_admin_notice');

function flash_noticioso_register_source_meta()
{
    register_post_meta('post', '_flash_noticioso_source_url', array(
        'type' => 'string',
        'single' => true,
        'show_in_rest' => true,
        'auth_callback' => function () {
            return current_user_can('edit_posts');
        },
        'sanitize_callback' => 'esc_url_raw',
    ));
}
add_action('init', 'flash_noticioso_register_source_meta');

function flash_noticioso_render_source_link($post_id)
{
    $source_url = get_post_meta($post_id, '_flash_noticioso_source_url', true);
    if ($source_url) {
        echo '<p class="source-citation"><a href="' . esc_url($source_url) . '" target="_blank" rel="noopener noreferrer">' .
            esc_html__('Referencia editorial', 'flash-noticioso') .
            '</a></p>';
    }
}

function flash_noticioso_primary_menu_fallback()
{
    echo '<li><a class="nav-breaking" href="' . esc_url(home_url('/#ultima-hora')) . '">' . esc_html__('Última hora', 'flash-noticioso') . '</a></li>';
    $categories = get_categories(array(
        'hide_empty' => false,
        'exclude' => array((int) get_option('default_category')),
    ));
    foreach ($categories as $category) {
        echo '<li><a href="' . esc_url(get_category_link($category->term_id)) . '">' . esc_html($category->name) . '</a></li>';
    }
    echo flash_noticioso_editorial_menu_item();
}

function flash_noticioso_editorial_menu_item()
{
    if (!is_user_logged_in() || !current_user_can('edit_posts')) {
        return '';
    }

    return '<li class="menu-item menu-item-editorial"><a class="editorial-access" href="' . esc_url(home_url('/area-editorial/')) .
        '" aria-label="' . esc_attr__('Área editorial', 'flash-noticioso') . '" title="' . esc_attr__('Área editorial', 'flash-noticioso') .
        '"><span class="editorial-access-symbol" aria-hidden="true">&#9881;</span><span class="screen-reader-text">' .
        esc_html__('Área editorial', 'flash-noticioso') . '</span></a></li>';
}

function flash_noticioso_add_editorial_menu_item($items, $args)
{
    if (isset($args->theme_location) && $args->theme_location === 'primary') {
        $items .= flash_noticioso_editorial_menu_item();
    }

    return $items;
}
add_filter('wp_nav_menu_items', 'flash_noticioso_add_editorial_menu_item', 10, 2);

function flash_noticioso_editor_redirect($status)
{
    $url = add_query_arg('editorial_status', sanitize_key($status), home_url('/area-editorial/'));
    wp_safe_redirect($url . '#editorial');
    exit;
}

function flash_noticioso_channel_fields()
{
    return array(
        'whatsapp' => __('Canal de WhatsApp', 'flash-noticioso'),
        'instagram' => __('Instagram', 'flash-noticioso'),
        'facebook' => __('Facebook', 'flash-noticioso'),
        'youtube' => __('YouTube', 'flash-noticioso'),
        'tiktok' => __('TikTok', 'flash-noticioso'),
        'telegram' => __('Telegram', 'flash-noticioso'),
        'other' => __('Otro canal', 'flash-noticioso'),
    );
}

function flash_noticioso_get_channel_settings()
{
    $settings = get_option('flash_noticioso_channels', array());
    return is_array($settings) ? $settings : array();
}

function flash_noticioso_save_channels()
{
    if (!current_user_can('edit_posts')) {
        wp_die(esc_html__('No tienes permiso para cambiar los canales del medio.', 'flash-noticioso'), '', array('response' => 403));
    }

    check_admin_referer('flash_noticioso_save_channels', 'flash_noticioso_channels_nonce');

    $fields = flash_noticioso_channel_fields();
    $channels = array(
        'invite' => isset($_POST['invite']) ? sanitize_text_field(wp_unslash($_POST['invite'])) : '',
        'other_label' => isset($_POST['other_label']) ? sanitize_text_field(wp_unslash($_POST['other_label'])) : '',
    );

    foreach ($fields as $key => $label) {
        $raw_url = isset($_POST[$key]) ? trim(wp_unslash($_POST[$key])) : '';
        if ($raw_url === '') {
            $channels[$key] = '';
            continue;
        }

        $url = esc_url_raw($raw_url, array('http', 'https'));
        if (!$url || !wp_http_validate_url($url)) {
            flash_noticioso_editor_redirect('invalid_channel');
        }
        $channels[$key] = $url;
    }

    if ($channels['other'] !== '' && $channels['other_label'] === '') {
        $channels['other_label'] = __('Otro canal', 'flash-noticioso');
    }

    update_option('flash_noticioso_channels', $channels, false);
    flash_noticioso_editor_redirect('channels_saved');
}
add_action('admin_post_flash_noticioso_save_channels', 'flash_noticioso_save_channels');

function flash_noticioso_save_article()
{
    if (!current_user_can('edit_posts')) {
        wp_die(esc_html__('No tienes permiso para editar noticias.', 'flash-noticioso'), '', array('response' => 403));
    }

    check_admin_referer('flash_noticioso_save_article', 'flash_noticioso_editor_nonce');

    $post_id = isset($_POST['post_id']) ? absint($_POST['post_id']) : 0;
    if ($post_id && (!current_user_can('edit_post', $post_id) || get_post_type($post_id) !== 'post')) {
        wp_die(esc_html__('No tienes permiso para editar esta noticia.', 'flash-noticioso'), '', array('response' => 403));
    }

    $title = isset($_POST['post_title']) ? sanitize_text_field(wp_unslash($_POST['post_title'])) : '';
    $content = isset($_POST['post_content']) ? wp_kses_post(wp_unslash($_POST['post_content'])) : '';
    $excerpt = isset($_POST['post_excerpt']) ? sanitize_textarea_field(wp_unslash($_POST['post_excerpt'])) : '';
    $category_id = isset($_POST['post_category']) ? absint($_POST['post_category']) : 0;
    $category = $category_id ? get_category($category_id) : null;

    if ($title === '' || !$category || is_wp_error($category)) {
        flash_noticioso_editor_redirect('missing_fields');
    }

    $source_url = isset($_POST['source_url']) ? trim(wp_unslash($_POST['source_url'])) : '';
    if ($source_url !== '') {
        $source_url = esc_url_raw($source_url, array('http', 'https'));
        if (!$source_url || !wp_http_validate_url($source_url)) {
            flash_noticioso_editor_redirect('invalid_source');
        }
    }

    $additional_image_names = isset($_FILES['additional_images']['name']) && is_array($_FILES['additional_images']['name'])
        ? array_filter($_FILES['additional_images']['name'])
        : array();
    $has_media_upload = !empty($_FILES['featured_image']['name']) ||
        !empty($_FILES['video_file']['name']) ||
        !empty($additional_image_names);
    if ($has_media_upload && !current_user_can('upload_files')) {
        wp_die(esc_html__('Tu cuenta no tiene permiso para subir archivos.', 'flash-noticioso'), '', array('response' => 403));
    }

    $intent = isset($_POST['editorial_intent']) ? sanitize_key(wp_unslash($_POST['editorial_intent'])) : 'draft';
    if ($intent === 'publish') {
        if (!current_user_can('publish_posts')) {
            wp_die(esc_html__('Tu cuenta puede editar, pero no publicar noticias.', 'flash-noticioso'), '', array('response' => 403));
        }
        $post_status = 'publish';
    } elseif ($intent === 'draft') {
        $post_status = 'draft';
    } else {
        flash_noticioso_editor_redirect('invalid_action');
    }

    $post_data = array(
        'post_title' => $title,
        'post_content' => $content,
        'post_excerpt' => $excerpt,
        'post_status' => $post_status,
        'post_type' => 'post',
        'post_category' => array($category_id),
        'post_author' => $post_id ? (int) get_post_field('post_author', $post_id) : get_current_user_id(),
    );

    if ($post_id) {
        $post_data['ID'] = $post_id;
    }

    $saved_post_id = wp_insert_post($post_data, true);
    if (is_wp_error($saved_post_id)) {
        wp_die(esc_html($saved_post_id->get_error_message()), '', array('response' => 500));
    }

    if ($source_url === '') {
        delete_post_meta($saved_post_id, '_flash_noticioso_source_url');
    } else {
        update_post_meta($saved_post_id, '_flash_noticioso_source_url', $source_url);
    }

    if ($has_media_upload) {
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';
        require_once ABSPATH . 'wp-admin/includes/image.php';
    }

    if (!empty($_FILES['featured_image']['name'])) {
        $attachment_id = media_handle_upload('featured_image', $saved_post_id);
        if (is_wp_error($attachment_id)) {
            flash_noticioso_editor_redirect('media_error');
        }
        if (!wp_attachment_is_image($attachment_id)) {
            wp_delete_attachment($attachment_id, true);
            flash_noticioso_editor_redirect('invalid_media');
        }
        set_post_thumbnail($saved_post_id, $attachment_id);
    }

    if ($additional_image_names) {
        $gallery_ids = array_map('absint', (array) get_post_meta($saved_post_id, '_flash_noticioso_gallery_ids', true));
        $additional_images = $_FILES['additional_images'];
        foreach (array_keys($additional_image_names) as $index) {
            $upload = array();
            foreach (array('name', 'type', 'tmp_name', 'error', 'size') as $file_key) {
                $upload[$file_key] = isset($additional_images[$file_key][$index]) ? $additional_images[$file_key][$index] : '';
            }
            if (empty($upload['name']) || (int) $upload['error'] === UPLOAD_ERR_NO_FILE) {
                continue;
            }

            $_FILES['flash_noticioso_additional_image'] = $upload;
            $attachment_id = media_handle_upload('flash_noticioso_additional_image', $saved_post_id);
            if (is_wp_error($attachment_id)) {
                unset($_FILES['flash_noticioso_additional_image']);
                flash_noticioso_editor_redirect('media_error');
            }
            if (!wp_attachment_is_image($attachment_id)) {
                wp_delete_attachment($attachment_id, true);
                unset($_FILES['flash_noticioso_additional_image']);
                flash_noticioso_editor_redirect('invalid_media');
            }
            $gallery_ids[] = (int) $attachment_id;
        }
        unset($_FILES['flash_noticioso_additional_image']);
        update_post_meta($saved_post_id, '_flash_noticioso_gallery_ids', array_values(array_unique($gallery_ids)));
    }

    if (!empty($_FILES['video_file']['name'])) {
        $video_id = media_handle_upload('video_file', $saved_post_id);
        if (is_wp_error($video_id)) {
            flash_noticioso_editor_redirect('media_error');
        }
        if (strpos((string) get_post_mime_type($video_id), 'video/') !== 0) {
            wp_delete_attachment($video_id, true);
            flash_noticioso_editor_redirect('invalid_media');
        }
        update_post_meta($saved_post_id, '_flash_noticioso_video_id', (int) $video_id);
    }

    flash_noticioso_editor_redirect($post_status === 'publish' ? 'published' : 'draft_saved');
}
add_action('admin_post_flash_noticioso_save_article', 'flash_noticioso_save_article');
