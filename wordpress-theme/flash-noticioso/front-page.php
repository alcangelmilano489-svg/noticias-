<?php
get_header();

$lead_posts = flash_noticioso_query_posts(1);
$lead_post = !empty($lead_posts) ? $lead_posts[0] : null;
$used_ids = $lead_post ? array($lead_post->ID) : array();
$latest_posts = flash_noticioso_query_posts(3, $used_ids);
$used_ids = array_merge($used_ids, wp_list_pluck($latest_posts, 'ID'));
$recent_posts = flash_noticioso_query_posts(3, $used_ids);
$used_ids = array_merge($used_ids, wp_list_pluck($recent_posts, 'ID'));
$category_sections = array();

foreach (array('nacional', 'mundo', 'cultura', 'economia', 'tecnologia', 'deportes', 'opinion') as $category_slug) {
    $category = get_category_by_slug($category_slug);
    if (!$category) {
        continue;
    }
    $category_posts = flash_noticioso_query_posts(1, $used_ids, $category->term_id);
    if (!empty($category_posts)) {
        $category_sections[] = array(
            'category' => $category,
            'post' => $category_posts[0],
        );
        $used_ids[] = $category_posts[0]->ID;
    }
}
?>
<main id="contenido" class="shell">
    <div class="section-kicker" id="ultima-hora">
        <span class="live-dot" aria-hidden="true"></span>
        <span><?php esc_html_e('Noticias verificadas', 'flash-noticioso'); ?></span>
        <span class="kicker-rule"></span>
        <time datetime="<?php echo esc_attr(wp_date('c')); ?>"><?php echo esc_html(wp_date('j M Y')); ?></time>
    </div>

    <?php if ($lead_post) : ?>
        <section class="lead-grid" aria-labelledby="lead-title">
            <article class="lead-story">
                <a class="lead-image image-link" href="<?php echo esc_url(get_permalink($lead_post->ID)); ?>" aria-label="<?php echo esc_attr(sprintf(__('Leer: %s', 'flash-noticioso'), get_the_title($lead_post->ID))); ?>">
                    <?php flash_noticioso_render_image($lead_post->ID, 'large', 'eager'); ?>
                </a>
                <div class="lead-copy">
                    <span class="category-label"><?php echo esc_html(flash_noticioso_category_name($lead_post->ID)); ?></span>
                    <h1 id="lead-title"><a href="<?php echo esc_url(get_permalink($lead_post->ID)); ?>"><?php echo esc_html(get_the_title($lead_post->ID)); ?></a></h1>
                    <p class="story-summary"><?php echo esc_html(wp_trim_words(get_the_excerpt($lead_post->ID), 32)); ?></p>
                    <div class="byline">
                        <span><?php esc_html_e('Por', 'flash-noticioso'); ?> <strong><?php echo esc_html(get_the_author_meta('display_name', $lead_post->post_author)); ?></strong></span>
                        <span aria-hidden="true">·</span>
                        <time datetime="<?php echo esc_attr(get_the_date('c', $lead_post->ID)); ?>"><?php echo esc_html(get_the_date('j M Y · H:i', $lead_post->ID)); ?></time>
                    </div>
                    <a class="text-link" href="<?php echo esc_url(get_permalink($lead_post->ID)); ?>"><?php esc_html_e('Leer la noticia', 'flash-noticioso'); ?> <span aria-hidden="true">→</span></a>
                </div>
            </article>

            <?php if ($latest_posts) : ?>
                <aside class="latest-panel" aria-labelledby="latest-title">
                    <div class="panel-heading"><h2 id="latest-title"><?php esc_html_e('Más recientes', 'flash-noticioso'); ?></h2></div>
                    <?php foreach ($latest_posts as $latest_post) : ?>
                        <?php flash_noticioso_render_latest_item($latest_post->ID); ?>
                    <?php endforeach; ?>
                </aside>
            <?php endif; ?>
        </section>
    <?php else : ?>
        <section class="empty-news" aria-labelledby="empty-news-title">
            <h1 id="empty-news-title"><?php esc_html_e('Flash Noticioso', 'flash-noticioso'); ?></h1>
            <p><?php esc_html_e('Aún no hay noticias publicadas. El equipo editorial puede crear la primera desde el área editorial.', 'flash-noticioso'); ?></p>
            <?php if (current_user_can('edit_posts')) : ?>
                <a class="button button-publish" href="<?php echo esc_url(home_url('/area-editorial/')); ?>"><?php esc_html_e('Publicar la primera noticia', 'flash-noticioso'); ?></a>
            <?php endif; ?>
        </section>
    <?php endif; ?>

    <?php if ($recent_posts) : ?>
        <section class="content-section" id="recientes" aria-labelledby="recent-title">
            <div class="section-heading">
                <div><span class="eyebrow"><?php esc_html_e('Publicadas recientemente', 'flash-noticioso'); ?></span><h2 id="recent-title"><?php esc_html_e('Noticias recientes', 'flash-noticioso'); ?></h2></div>
            </div>
            <div class="news-grid">
                <?php foreach ($recent_posts as $recent_post) : ?>
                    <?php flash_noticioso_render_card($recent_post->ID); ?>
                <?php endforeach; ?>
            </div>
        </section>
    <?php endif; ?>

    <?php if ($category_sections) : ?>
        <section class="category-strip" id="categorias" aria-label="<?php esc_attr_e('Noticias por categoría', 'flash-noticioso'); ?>">
            <?php foreach ($category_sections as $section) : ?>
                <article class="category-block" id="categoria-<?php echo esc_attr($section['category']->slug); ?>">
                    <div class="mini-heading">
                        <span class="category-label"><?php echo esc_html($section['category']->name); ?></span>
                        <a href="<?php echo esc_url(get_category_link($section['category']->term_id)); ?>"><?php esc_html_e('Ver sección', 'flash-noticioso'); ?> →</a>
                    </div>
                    <h3><a href="<?php echo esc_url(get_permalink($section['post']->ID)); ?>"><?php echo esc_html(get_the_title($section['post']->ID)); ?></a></h3>
                    <time datetime="<?php echo esc_attr(get_the_date('c', $section['post']->ID)); ?>"><?php echo esc_html(get_the_date('j M Y', $section['post']->ID)); ?></time>
                </article>
            <?php endforeach; ?>
        </section>
    <?php endif; ?>

    <?php if (current_user_can('edit_posts') && !$category_sections) : ?>
        <p class="editorial-placeholder"><?php esc_html_e('Cuando publiques noticias y las asignes a categorías, aparecerán aquí sin repetir las destacadas.', 'flash-noticioso'); ?></p>
    <?php endif; ?>
</main>
<?php
get_footer();
