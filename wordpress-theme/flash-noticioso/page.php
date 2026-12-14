<?php
get_header();
if (have_posts()) :
    while (have_posts()) :
        the_post();
        ?>
        <main id="contenido" class="shell article-page">
            <article <?php post_class(); ?>>
                <header class="article-header">
                    <h1><?php the_title(); ?></h1>
                </header>
                <div class="article-body">
                    <?php the_content(); ?>
                </div>
            </article>
        </main>
        <?php
    endwhile;
endif;
get_footer();
