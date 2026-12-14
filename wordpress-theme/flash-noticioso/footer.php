<footer class="site-footer">
    <div class="shell footer-main">
        <div class="footer-brand">
            <a class="brand brand-inverted" href="<?php echo esc_url(home_url('/')); ?>" aria-label="<?php esc_attr_e('Flash Noticioso, portada', 'flash-noticioso'); ?>">
                <?php flash_noticioso_render_logo(); ?>
            </a>
            <p><?php esc_html_e('Información clara para entender lo que pasa.', 'flash-noticioso'); ?></p>
        </div>
        <div class="footer-links">
            <h2><?php esc_html_e('Secciones', 'flash-noticioso'); ?></h2>
            <?php
            $footer_categories = get_categories(array(
                'hide_empty' => false,
                'exclude' => array((int) get_option('default_category')),
            ));
            foreach ($footer_categories as $footer_category) :
                ?>
                <a href="<?php echo esc_url(get_category_link($footer_category->term_id)); ?>"><?php echo esc_html($footer_category->name); ?></a>
            <?php endforeach; ?>
        </div>
        <div class="footer-links">
            <h2><?php esc_html_e('El medio', 'flash-noticioso'); ?></h2>
            <a href="<?php echo esc_url(home_url('/quienes-somos/')); ?>"><?php esc_html_e('Quiénes somos', 'flash-noticioso'); ?></a>
            <a href="<?php echo esc_url(home_url('/contacto/')); ?>"><?php esc_html_e('Contacto', 'flash-noticioso'); ?></a>
            <a href="<?php echo esc_url(home_url('/privacidad/')); ?>"><?php esc_html_e('Política de privacidad', 'flash-noticioso'); ?></a>
        </div>
        <?php
        $channel_settings = flash_noticioso_get_channel_settings();
        $channel_links = array();
        foreach (flash_noticioso_channel_fields() as $key => $label) {
            $url = isset($channel_settings[$key]) ? esc_url($channel_settings[$key], array('http', 'https')) : '';
            if ($url) {
                $channel_label = $key === 'other' && !empty($channel_settings['other_label'])
                    ? sanitize_text_field($channel_settings['other_label'])
                    : $label;
                $channel_links[] = array($channel_label, $url);
            }
        }
        ?>
        <?php if ($channel_links) : ?>
            <div class="footer-links channel-links">
                <h2><?php esc_html_e('Síguenos', 'flash-noticioso'); ?></h2>
                <p class="channel-invite"><?php echo isset($channel_settings['invite']) && trim($channel_settings['invite']) !== '' ? esc_html($channel_settings['invite']) : esc_html__('Síguenos en nuestros canales oficiales.', 'flash-noticioso'); ?></p>
                <div class="channel-link-list">
                    <?php foreach ($channel_links as $channel_link) : ?>
                        <a href="<?php echo esc_url($channel_link[1]); ?>" target="_blank" rel="noopener noreferrer"><?php echo esc_html($channel_link[0]); ?> ↗</a>
                    <?php endforeach; ?>
                </div>
            </div>
        <?php endif; ?>
        <?php if (is_user_logged_in() && current_user_can('edit_posts')) : ?>
            <div class="footer-links">
                <h2><?php esc_html_e('Publicación', 'flash-noticioso'); ?></h2>
                <a href="<?php echo esc_url(home_url('/area-editorial/')); ?>"><?php esc_html_e('Abrir el área editorial', 'flash-noticioso'); ?></a>
            </div>
        <?php endif; ?>
    </div>
    <div class="footer-bottom">
        <div class="shell">
            <span><?php echo esc_html(sprintf(__('© %s Flash Noticioso', 'flash-noticioso'), wp_date('Y'))); ?></span>
            <span><?php esc_html_e('Hecho para informar, con responsabilidad.', 'flash-noticioso'); ?></span>
        </div>
    </div>
</footer>
<?php wp_footer(); ?>
</body>
</html>
