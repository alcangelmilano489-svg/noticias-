<?php
get_header();
?>
<main id="contenido" class="shell article-page">
    <div class="section-heading">
        <div>
            <span class="eyebrow"><?php echo esc_html(is_search() ? __('Resultados de búsqueda', 'flash-noticioso') : __('Archivo', 'flash-noticioso')); ?></span>
            <h1>
                <?php
                if (is_search()) {
                    echo esc_html(get_search_query());
                } elseif (is_category()) {
                    single_cat_title();
                } else {
                    esc_html_e('Noticias', 'flash-noticioso');
                }
                ?>
            </h1>
        </div>
    </div>
    <?php if (have_posts()) : ?>
        <div class="news-grid">
            <?php
            while (have_posts()) :
                the_post();
                flash_noticioso_render_card(get_the_ID());
            endwhile;
            ?>
        </div>
        <nav class="pagination" aria-label="<?php esc_attr_e('Paginación', 'flash-noticioso'); ?>">
            <?php the_posts_pagination(); ?>
        </nav>
    <?php else : ?>
        <p>
            <?php
            if (is_category()) {
                esc_html_e('Todavía no hay noticias publicadas en esta sección.', 'flash-noticioso');
            } else {
                esc_html_e('No encontramos noticias para esta búsqueda.', 'flash-noticioso');
            }
            ?>
        </p>
    <?php endif; ?>
</main>
<?php
get_footer();
