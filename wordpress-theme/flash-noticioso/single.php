<?php
get_header();
if (have_posts()) :
    while (have_posts()) :
        the_post();
        ?>
        <main id="contenido" class="shell article-page">
            <nav class="breadcrumbs" aria-label="<?php esc_attr_e('Ruta de navegación', 'flash-noticioso'); ?>">
                <a href="<?php echo esc_url(home_url('/')); ?>"><?php esc_html_e('Portada', 'flash-noticioso'); ?></a>
                <span aria-hidden="true">/</span>
                <span><?php echo esc_html(flash_noticioso_category_name(get_the_ID())); ?></span>
            </nav>
            <article <?php post_class(); ?>>
                <header class="article-header">
                    <span class="category-label"><?php echo esc_html(flash_noticioso_category_name(get_the_ID())); ?></span>
                    <h1><?php the_title(); ?></h1>
                    <?php if (has_excerpt()) : ?>
                        <p class="article-deck"><?php echo esc_html(get_the_excerpt()); ?></p>
                    <?php endif; ?>
                    <div class="article-meta">
                        <span><?php esc_html_e('Por', 'flash-noticioso'); ?> <strong><?php echo esc_html(get_the_author()); ?></strong></span>
                        <time datetime="<?php echo esc_attr(get_the_date('c')); ?>"><?php echo esc_html(get_the_date('j \d\e F \d\e Y · H:i')); ?></time>
                    </div>
                </header>
                <?php if (has_post_thumbnail()) : ?>
                    <figure class="article-figure">
                        <?php the_post_thumbnail('full'); ?>
                        <?php if (get_the_post_thumbnail_caption()) : ?>
                            <figcaption><?php echo esc_html(get_the_post_thumbnail_caption()); ?></figcaption>
                        <?php endif; ?>
                    </figure>
                <?php endif; ?>
                <?php flash_noticioso_render_video(get_the_ID()); ?>
                <?php flash_noticioso_render_photo_gallery(get_the_ID()); ?>
                <div class="article-layout">
                    <div class="article-body">
                        <?php the_content(); ?>
                        <?php flash_noticioso_render_source_link(get_the_ID()); ?>
                    </div>
                    <aside class="article-aside" aria-label="<?php esc_attr_e('Noticias relacionadas', 'flash-noticioso'); ?>">
                        <h2><?php esc_html_e('También te puede interesar', 'flash-noticioso'); ?></h2>
                        <?php
                        $current_categories = get_the_category();
                        $related_category_id = !empty($current_categories) ? $current_categories[0]->term_id : 0;
                        $related_posts = flash_noticioso_query_posts(3, array(get_the_ID()), $related_category_id);
                        foreach ($related_posts as $related_post) :
                            ?>
                            <article>
                                <span class="category-label"><?php echo esc_html(flash_noticioso_category_name($related_post->ID)); ?></span>
                                <h3><a href="<?php echo esc_url(get_permalink($related_post->ID)); ?>"><?php echo esc_html(get_the_title($related_post->ID)); ?></a></h3>
                            </article>
                        <?php endforeach; ?>
                        <a class="text-link" href="<?php echo esc_url(home_url('/')); ?>"><?php esc_html_e('Volver a portada', 'flash-noticioso'); ?> <span aria-hidden="true">→</span></a>
                    </aside>
                </div>
            </article>
        </main>
        <?php
    endwhile;
endif;
get_footer();
