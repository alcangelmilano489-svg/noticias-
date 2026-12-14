<!doctype html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#111111">
    <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="skip-link" href="#contenido"><?php esc_html_e('Saltar al contenido', 'flash-noticioso'); ?></a>
<header class="site-header">
    <div class="header-top shell">
        <a class="brand" href="<?php echo esc_url(home_url('/')); ?>" aria-label="<?php esc_attr_e('Flash Noticioso, portada', 'flash-noticioso'); ?>">
            <?php flash_noticioso_render_logo(); ?>
        </a>
        <div class="header-tools">
            <time class="edition-date" datetime="<?php echo esc_attr(wp_date('c')); ?>"><?php echo esc_html(wp_date('l, j \d\e F \d\e Y')); ?></time>
        </div>
    </div>
    <div class="nav-wrap">
        <div class="shell nav-inner">
            <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav">
                <span class="menu-icon" aria-hidden="true">☰</span>
                <span class="visually-hidden"><?php esc_html_e('Abrir menú de navegación', 'flash-noticioso'); ?></span>
            </button>
            <nav class="primary-nav" id="primary-nav" aria-label="<?php esc_attr_e('Navegación principal', 'flash-noticioso'); ?>">
                <?php
                wp_nav_menu(array(
                    'theme_location' => 'primary',
                    'container' => false,
                    'fallback_cb' => 'flash_noticioso_primary_menu_fallback',
                    'depth' => 1,
                ));
                ?>
            </nav>
            <?php get_search_form(); ?>
        </div>
    </div>
</header>
