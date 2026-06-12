<?php
/**
 * Plugin Name: Hastore Flash Sale
 * Description: Connects WooCommerce to the Hastore Flash Sale API for badges, quota, and purchase limit enforcement.
 * Version: 0.1.0
 * Author: Hastore
 * Text Domain: hastore-flash-sale
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

final class Hastore_Flash_Sale_Plugin {
    private const OPTION_API_URL = 'hastore_flash_sale_api_url';
    private const OPTION_CACHE_TTL = 'hastore_flash_sale_cache_ttl';
    private const TRANSIENT_ACTIVE_FLASH_SALES = 'hastore_flash_sale_active_payload';
    private const DEFAULT_CACHE_TTL = 30;

    public static function init(): void {
        add_action( 'admin_menu', array( __CLASS__, 'register_admin_menu' ) );
        add_action( 'admin_post_hastore_flash_sale_save_settings', array( __CLASS__, 'save_settings' ) );
        add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_styles' ) );

        add_filter( 'woocommerce_add_to_cart_validation', array( __CLASS__, 'validate_add_to_cart' ), 10, 6 );
        add_filter( 'woocommerce_update_cart_validation', array( __CLASS__, 'validate_cart_update' ), 10, 4 );
        add_action( 'woocommerce_check_cart_items', array( __CLASS__, 'validate_cart_items' ) );
        add_action( 'woocommerce_checkout_process', array( __CLASS__, 'validate_cart_items' ) );
        add_action( 'woocommerce_before_calculate_totals', array( __CLASS__, 'apply_flash_sale_prices_to_cart' ), 20, 1 );

        add_filter( 'woocommerce_quantity_input_args', array( __CLASS__, 'filter_quantity_input_args' ), 10, 2 );
        add_filter( 'woocommerce_available_variation', array( __CLASS__, 'filter_available_variation' ), 10, 3 );
        add_filter( 'woocommerce_sale_flash', array( __CLASS__, 'filter_sale_flash' ), 20, 3 );
        add_filter( 'woocommerce_get_price_html', array( __CLASS__, 'filter_price_html' ), 20, 2 );
        add_action( 'woocommerce_single_product_summary', array( __CLASS__, 'render_single_product_notice' ), 11 );
        add_action( 'woocommerce_after_shop_loop_item_title', array( __CLASS__, 'render_loop_product_notice' ), 11 );
    }

    public static function register_admin_menu(): void {
        $parent_slug = class_exists( 'WooCommerce' ) ? 'woocommerce' : 'options-general.php';

        add_submenu_page(
            $parent_slug,
            __( 'Hastore Flash Sale', 'hastore-flash-sale' ),
            __( 'Hastore Flash Sale', 'hastore-flash-sale' ),
            'manage_options',
            'hastore-flash-sale',
            array( __CLASS__, 'render_settings_page' )
        );
    }

    public static function render_settings_page(): void {
        if ( ! current_user_can( 'manage_options' ) ) {
            return;
        }

        $api_url = get_option( self::OPTION_API_URL, '' );
        $cache_ttl = (int) get_option( self::OPTION_CACHE_TTL, self::DEFAULT_CACHE_TTL );
        ?>
        <div class="wrap">
            <h1><?php esc_html_e( 'Hastore Flash Sale', 'hastore-flash-sale' ); ?></h1>
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
                <?php wp_nonce_field( 'hastore_flash_sale_save_settings' ); ?>
                <input type="hidden" name="action" value="hastore_flash_sale_save_settings" />

                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row">
                            <label for="hastore_flash_sale_api_url"><?php esc_html_e( 'API URL', 'hastore-flash-sale' ); ?></label>
                        </th>
                        <td>
                            <input
                                id="hastore_flash_sale_api_url"
                                name="hastore_flash_sale_api_url"
                                type="url"
                                class="regular-text"
                                value="<?php echo esc_attr( $api_url ); ?>"
                                placeholder="https://api.hastore.vn"
                            />
                            <p class="description">
                                <?php esc_html_e( 'Base URL of the Hastore API. The plugin will call /api/public/flash-sales/active.', 'hastore-flash-sale' ); ?>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <th scope="row">
                            <label for="hastore_flash_sale_cache_ttl"><?php esc_html_e( 'Cache TTL', 'hastore-flash-sale' ); ?></label>
                        </th>
                        <td>
                            <input
                                id="hastore_flash_sale_cache_ttl"
                                name="hastore_flash_sale_cache_ttl"
                                type="number"
                                min="5"
                                max="300"
                                value="<?php echo esc_attr( $cache_ttl ); ?>"
                            />
                            <p class="description">
                                <?php esc_html_e( 'Seconds to cache Flash Sale data. Lower values update quota faster but call the API more often.', 'hastore-flash-sale' ); ?>
                            </p>
                        </td>
                    </tr>
                </table>

                <?php submit_button(); ?>
            </form>
        </div>
        <?php
    }

    public static function save_settings(): void {
        if ( ! current_user_can( 'manage_options' ) ) {
            wp_die( esc_html__( 'Permission denied.', 'hastore-flash-sale' ) );
        }

        check_admin_referer( 'hastore_flash_sale_save_settings' );

        $api_url = isset( $_POST['hastore_flash_sale_api_url'] ) ? esc_url_raw( wp_unslash( $_POST['hastore_flash_sale_api_url'] ) ) : '';
        $cache_ttl = isset( $_POST['hastore_flash_sale_cache_ttl'] ) ? (int) $_POST['hastore_flash_sale_cache_ttl'] : self::DEFAULT_CACHE_TTL;
        $cache_ttl = max( 5, min( 300, $cache_ttl ) );

        update_option( self::OPTION_API_URL, $api_url );
        update_option( self::OPTION_CACHE_TTL, $cache_ttl );
        delete_transient( self::TRANSIENT_ACTIVE_FLASH_SALES );

        wp_safe_redirect( admin_url( 'admin.php?page=hastore-flash-sale&updated=1' ) );
        exit;
    }

    public static function enqueue_styles(): void {
        wp_register_style( 'hastore-flash-sale', false, array(), '0.1.0' );
        wp_enqueue_style( 'hastore-flash-sale' );
        wp_add_inline_style(
            'hastore-flash-sale',
            '.hastore-flash-sale-badge{background:#ef233c;color:#fff}.hastore-flash-sale-notice{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:8px 0;color:#344054;font-size:13px}.hastore-flash-sale-notice__label{display:inline-flex;align-items:center;border-radius:4px;background:#ef233c;color:#fff;font-weight:600;padding:2px 7px}.hastore-flash-sale-notice__time,.hastore-flash-sale-notice__remaining,.hastore-flash-sale-notice__limit{display:inline-flex;align-items:center;border-radius:4px;background:#fff1f3;color:#b42318;padding:2px 7px}.hastore-flash-sale-notice--loop{justify-content:center;font-size:12px}.hastore-flash-sale-notice--loop .hastore-flash-sale-notice__time{display:none}'
        );
    }

    public static function apply_flash_sale_prices_to_cart( $cart ): void {
        if ( is_admin() && ! defined( 'DOING_AJAX' ) ) {
            return;
        }

        if ( ! $cart instanceof WC_Cart ) {
            return;
        }

        foreach ( $cart->get_cart() as $cart_item_key => $cart_item ) {
            if ( empty( $cart_item['product_id'] ) || empty( $cart_item['data'] ) || ! $cart_item['data'] instanceof WC_Product ) {
                continue;
            }

            $product_id = (int) $cart_item['product_id'];
            $variation_id = empty( $cart_item['variation_id'] ) ? 0 : (int) $cart_item['variation_id'];
            $item = self::get_flash_sale_item_for_target( $product_id, $variation_id );
            if ( ! $item ) {
                continue;
            }

            $flash_sale_price = self::read_float_or_null( $item, 'flashSalePrice' );
            if ( null === $flash_sale_price || $flash_sale_price < 0 ) {
                continue;
            }

            $cart_item['data']->set_price( wc_format_decimal( $flash_sale_price ) );
            $cart->cart_contents[ $cart_item_key ]['hastore_flash_sale_item_id'] = self::read_string( $item, 'id', '' );
        }
    }

    public static function validate_add_to_cart( $passed, $product_id, $quantity, $variation_id = 0, $variations = array(), $cart_item_data = array() ) {
        if ( ! $passed ) {
            return false;
        }

        $item = self::get_flash_sale_item_for_target( (int) $product_id, (int) $variation_id );
        if ( ! $item ) {
            return $passed;
        }

        $target_key = self::get_target_key_from_ids( (int) $product_id, (int) $variation_id );
        $current_cart_quantity = self::get_cart_quantity_for_target( $target_key );

        return self::validate_requested_quantity( $item, (int) $quantity, $current_cart_quantity );
    }

    public static function validate_cart_update( $passed, $cart_item_key, $values, $quantity ) {
        if ( ! $passed || empty( $values['product_id'] ) ) {
            return $passed;
        }

        $product_id = (int) $values['product_id'];
        $variation_id = empty( $values['variation_id'] ) ? 0 : (int) $values['variation_id'];
        $item = self::get_flash_sale_item_for_target( $product_id, $variation_id );
        if ( ! $item ) {
            return $passed;
        }

        $target_key = self::get_target_key_from_ids( $product_id, $variation_id );
        $other_cart_quantity = self::get_cart_quantity_for_target( $target_key, $cart_item_key );

        return self::validate_requested_quantity( $item, (int) $quantity, $other_cart_quantity );
    }

    public static function validate_cart_items(): void {
        if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
            return;
        }

        $target_quantities = array();
        $target_items = array();

        foreach ( WC()->cart->get_cart() as $cart_item ) {
            if ( empty( $cart_item['product_id'] ) ) {
                continue;
            }

            $product_id = (int) $cart_item['product_id'];
            $variation_id = empty( $cart_item['variation_id'] ) ? 0 : (int) $cart_item['variation_id'];
            $item = self::get_flash_sale_item_for_target( $product_id, $variation_id );
            if ( ! $item ) {
                continue;
            }

            $target_key = self::get_target_key_from_ids( $product_id, $variation_id );
            $target_quantities[ $target_key ] = ( $target_quantities[ $target_key ] ?? 0 ) + (int) $cart_item['quantity'];
            $target_items[ $target_key ] = $item;
        }

        foreach ( $target_quantities as $target_key => $quantity ) {
            $item = $target_items[ $target_key ];
            $remaining = self::read_int_or_null( $item, 'remainingQuantity' );
            $purchase_limit = self::read_int_or_null( $item, 'purchaseLimit' );
            $product_name = self::read_string( $item, 'productName', __( 'sản phẩm', 'hastore-flash-sale' ) );

            if ( null !== $remaining && $quantity > $remaining ) {
                wc_add_notice(
                    sprintf( __( 'Flash Sale của %1$s chỉ còn %2$d sản phẩm.', 'hastore-flash-sale' ), $product_name, $remaining ),
                    'error'
                );
            }

            if ( null !== $purchase_limit && $quantity > $purchase_limit ) {
                wc_add_notice(
                    sprintf( __( 'Flash Sale của %1$s giới hạn tối đa %2$d sản phẩm mỗi đơn.', 'hastore-flash-sale' ), $product_name, $purchase_limit ),
                    'error'
                );
            }
        }
    }

    public static function filter_quantity_input_args( $args, $product ) {
        if ( ! $product instanceof WC_Product ) {
            return $args;
        }

        $product_id = $product->is_type( 'variation' ) ? $product->get_parent_id() : $product->get_id();
        $variation_id = $product->is_type( 'variation' ) ? $product->get_id() : 0;
        $max_quantity = self::get_max_purchase_quantity_for_target( $product_id, $variation_id );

        if ( null !== $max_quantity ) {
            $args['max_value'] = max( 0, $max_quantity );
        }

        return $args;
    }

    public static function filter_available_variation( $data, $product, $variation ) {
        if ( ! $variation instanceof WC_Product_Variation ) {
            return $data;
        }

        $max_quantity = self::get_max_purchase_quantity_for_target( $variation->get_parent_id(), $variation->get_id() );
        if ( null !== $max_quantity ) {
            $data['max_qty'] = max( 0, $max_quantity );
            $data['is_in_stock'] = $max_quantity > 0 && ! empty( $data['is_in_stock'] );
        }

        $item = self::get_flash_sale_item_for_target( $variation->get_parent_id(), $variation->get_id() );
        if ( $item ) {
            $flash_sale_price = self::read_float_or_null( $item, 'flashSalePrice' );
            $regular_price = self::read_float_or_null( $item, 'regularPrice' );

            if ( null !== $flash_sale_price ) {
                $data['display_price'] = $flash_sale_price;
                $data['display_regular_price'] = null !== $regular_price ? $regular_price : $flash_sale_price;
                $data['price_html'] = self::format_flash_sale_price_html( $item, $data['price_html'] ?? '' );
            }
        }

        return $data;
    }

    public static function filter_sale_flash( $sale_flash, $post, $product ) {
        if ( $product instanceof WC_Product && self::product_has_flash_sale( $product ) ) {
            return '<span class="onsale hastore-flash-sale-badge">' . esc_html__( 'Flash Sale', 'hastore-flash-sale' ) . '</span>';
        }

        return $sale_flash;
    }

    public static function filter_price_html( $price_html, $product ) {
        if ( ! $product instanceof WC_Product ) {
            return $price_html;
        }

        $item = self::get_display_flash_sale_item_for_product( $product );
        if ( ! $item ) {
            return $price_html;
        }

        return self::format_flash_sale_price_html( $item, $price_html );
    }

    public static function render_single_product_notice(): void {
        global $product;

        if ( ! $product instanceof WC_Product ) {
            return;
        }

        self::render_flash_sale_notice( $product, 'single' );
    }

    public static function render_loop_product_notice(): void {
        global $product;

        if ( ! $product instanceof WC_Product ) {
            return;
        }

        self::render_flash_sale_notice( $product, 'loop' );
    }

    private static function render_flash_sale_notice( WC_Product $product, string $context ): void {
        $item = self::get_display_flash_sale_item_for_product( $product );
        $campaign = $item ? self::get_campaign_for_item( $item ) : null;
        if ( ! $item || ! $campaign ) {
            return;
        }

        $remaining = self::read_int_or_null( $item, 'remainingQuantity' );
        $purchase_limit = self::read_int_or_null( $item, 'purchaseLimit' );
        $ends_at = self::read_string( $campaign, 'endsAt', '' );
        $classes = 'hastore-flash-sale-notice hastore-flash-sale-notice--' . sanitize_html_class( $context );
        ?>
        <div class="<?php echo esc_attr( $classes ); ?>">
            <span class="hastore-flash-sale-notice__label"><?php esc_html_e( 'Flash Sale', 'hastore-flash-sale' ); ?></span>
            <?php if ( $ends_at ) : ?>
                <span class="hastore-flash-sale-notice__time">
                    <?php echo esc_html( sprintf( __( 'Kết thúc: %s', 'hastore-flash-sale' ), self::format_datetime_for_display( $ends_at ) ) ); ?>
                </span>
            <?php endif; ?>
            <?php if ( null !== $remaining ) : ?>
                <span class="hastore-flash-sale-notice__remaining">
                    <?php echo esc_html( sprintf( __( 'Còn: %d', 'hastore-flash-sale' ), $remaining ) ); ?>
                </span>
            <?php endif; ?>
            <?php if ( null !== $purchase_limit ) : ?>
                <span class="hastore-flash-sale-notice__limit">
                    <?php echo esc_html( sprintf( __( 'Giới hạn: %d/đơn', 'hastore-flash-sale' ), $purchase_limit ) ); ?>
                </span>
            <?php endif; ?>
        </div>
        <?php
    }

    private static function validate_requested_quantity( array $item, int $requested_quantity, int $current_cart_quantity ) {
        $remaining = self::read_int_or_null( $item, 'remainingQuantity' );
        $purchase_limit = self::read_int_or_null( $item, 'purchaseLimit' );
        $product_name = self::read_string( $item, 'productName', __( 'sản phẩm', 'hastore-flash-sale' ) );
        $next_quantity = $current_cart_quantity + max( 0, $requested_quantity );

        if ( null !== $remaining && $remaining <= 0 ) {
            wc_add_notice(
                sprintf( __( 'Flash Sale của %s đã hết số lượng khuyến mãi.', 'hastore-flash-sale' ), $product_name ),
                'error'
            );
            return false;
        }

        if ( null !== $remaining && $next_quantity > $remaining ) {
            wc_add_notice(
                sprintf( __( 'Flash Sale của %1$s chỉ còn %2$d sản phẩm.', 'hastore-flash-sale' ), $product_name, $remaining ),
                'error'
            );
            return false;
        }

        if ( null !== $purchase_limit && $next_quantity > $purchase_limit ) {
            wc_add_notice(
                sprintf( __( 'Flash Sale của %1$s giới hạn tối đa %2$d sản phẩm mỗi đơn.', 'hastore-flash-sale' ), $product_name, $purchase_limit ),
                'error'
            );
            return false;
        }

        return true;
    }

    private static function format_flash_sale_price_html( array $item, string $fallback = '' ): string {
        $regular_price = self::read_float_or_null( $item, 'regularPrice' );
        $flash_sale_price = self::read_float_or_null( $item, 'flashSalePrice' );
        if ( null === $flash_sale_price ) {
            return $fallback;
        }

        if ( null !== $regular_price && $regular_price > $flash_sale_price ) {
            return wc_format_sale_price( $regular_price, $flash_sale_price );
        }

        return wc_price( $flash_sale_price );
    }

    private static function get_max_purchase_quantity_for_target( int $product_id, int $variation_id = 0 ): ?int {
        $item = self::get_flash_sale_item_for_target( $product_id, $variation_id );
        if ( ! $item ) {
            return null;
        }

        $remaining = self::read_int_or_null( $item, 'remainingQuantity' );
        $purchase_limit = self::read_int_or_null( $item, 'purchaseLimit' );
        $limits = array_filter(
            array( $remaining, $purchase_limit ),
            static function ( $value ) {
                return null !== $value;
            }
        );

        if ( ! $limits ) {
            return null;
        }

        return (int) min( $limits );
    }

    private static function get_cart_quantity_for_target( string $target_key, string $exclude_cart_item_key = '' ): int {
        if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
            return 0;
        }

        $quantity = 0;
        foreach ( WC()->cart->get_cart() as $cart_item_key => $cart_item ) {
            if ( $exclude_cart_item_key && $cart_item_key === $exclude_cart_item_key ) {
                continue;
            }

            if ( empty( $cart_item['product_id'] ) ) {
                continue;
            }

            $item_target_key = self::get_target_key_from_ids(
                (int) $cart_item['product_id'],
                empty( $cart_item['variation_id'] ) ? 0 : (int) $cart_item['variation_id']
            );

            if ( $item_target_key === $target_key ) {
                $quantity += (int) $cart_item['quantity'];
            }
        }

        return $quantity;
    }

    private static function product_has_flash_sale( WC_Product $product ): bool {
        return null !== self::get_display_flash_sale_item_for_product( $product );
    }

    private static function get_display_flash_sale_item_for_product( WC_Product $product ): ?array {
        if ( $product->is_type( 'variation' ) ) {
            return self::get_flash_sale_item_for_target( $product->get_parent_id(), $product->get_id() );
        }

        $direct_item = self::get_flash_sale_item_for_target( $product->get_id(), 0 );
        if ( $direct_item ) {
            return $direct_item;
        }

        if ( $product->is_type( 'variable' ) ) {
            foreach ( $product->get_children() as $variation_id ) {
                $variation_item = self::get_flash_sale_item_for_target( $product->get_id(), (int) $variation_id );
                if ( $variation_item ) {
                    return $variation_item;
                }
            }
        }

        return null;
    }

    private static function get_flash_sale_item_for_target( int $product_id, int $variation_id = 0 ): ?array {
        $items = self::get_active_items_by_target_key();
        $target_key = self::get_target_key_from_ids( $product_id, $variation_id );

        if ( isset( $items[ $target_key ] ) ) {
            return $items[ $target_key ];
        }

        if ( $variation_id > 0 ) {
            $product_target_key = self::get_target_key_from_ids( $product_id, 0 );
            return $items[ $product_target_key ] ?? null;
        }

        return null;
    }

    private static function get_campaign_for_item( array $item ): ?array {
        $payload = self::get_active_payload();
        $item_id = self::read_string( $item, 'id', '' );

        foreach ( $payload['campaigns'] ?? array() as $campaign ) {
            foreach ( $campaign['items'] ?? array() as $candidate ) {
                if ( self::read_string( $candidate, 'id', '' ) === $item_id ) {
                    return $campaign;
                }
            }
        }

        return null;
    }

    private static function get_active_items_by_target_key(): array {
        $items = array();
        $payload = self::get_active_payload();

        foreach ( $payload['campaigns'] ?? array() as $campaign ) {
            foreach ( $campaign['items'] ?? array() as $item ) {
                $target_key = self::read_string( $item, 'targetKey', '' );
                if ( ! $target_key ) {
                    continue;
                }

                $items[ $target_key ] = $item;
            }
        }

        return $items;
    }

    private static function get_active_payload(): array {
        $api_url = trim( (string) get_option( self::OPTION_API_URL, '' ) );
        if ( '' === $api_url ) {
            return array( 'campaigns' => array() );
        }

        $cached_payload = get_transient( self::TRANSIENT_ACTIVE_FLASH_SALES );
        if ( is_array( $cached_payload ) ) {
            return $cached_payload;
        }

        $response = wp_remote_get(
            self::build_active_endpoint( $api_url ),
            array(
                'timeout' => 5,
                'headers' => array(
                    'Accept' => 'application/json',
                ),
            )
        );

        if ( is_wp_error( $response ) ) {
            return array( 'campaigns' => array() );
        }

        $status_code = (int) wp_remote_retrieve_response_code( $response );
        if ( $status_code < 200 || $status_code >= 300 ) {
            return array( 'campaigns' => array() );
        }

        $payload = json_decode( wp_remote_retrieve_body( $response ), true );
        if ( ! is_array( $payload ) ) {
            $payload = array( 'campaigns' => array() );
        }

        set_transient( self::TRANSIENT_ACTIVE_FLASH_SALES, $payload, self::get_cache_ttl() );

        return $payload;
    }

    private static function build_active_endpoint( string $api_url ): string {
        $api_url = rtrim( $api_url, '/' );

        if ( preg_match( '#/api$#', $api_url ) ) {
            return $api_url . '/public/flash-sales/active';
        }

        return $api_url . '/api/public/flash-sales/active';
    }

    private static function get_cache_ttl(): int {
        $cache_ttl = (int) get_option( self::OPTION_CACHE_TTL, self::DEFAULT_CACHE_TTL );
        return max( 5, min( 300, $cache_ttl ) );
    }

    private static function get_target_key_from_ids( int $product_id, int $variation_id = 0 ): string {
        return $variation_id > 0 ? 'variation:' . $product_id . ':' . $variation_id : 'product:' . $product_id;
    }

    private static function read_string( array $item, string $key, string $fallback = '' ): string {
        return isset( $item[ $key ] ) && is_scalar( $item[ $key ] ) ? (string) $item[ $key ] : $fallback;
    }

    private static function read_int_or_null( array $item, string $key ): ?int {
        if ( ! array_key_exists( $key, $item ) || null === $item[ $key ] || '' === $item[ $key ] ) {
            return null;
        }

        return is_numeric( $item[ $key ] ) ? (int) $item[ $key ] : null;
    }

    private static function read_float_or_null( array $item, string $key ): ?float {
        if ( ! array_key_exists( $key, $item ) || null === $item[ $key ] || '' === $item[ $key ] ) {
            return null;
        }

        return is_numeric( $item[ $key ] ) ? (float) $item[ $key ] : null;
    }

    private static function format_datetime_for_display( string $value ): string {
        $timestamp = strtotime( $value );
        if ( ! $timestamp ) {
            return $value;
        }

        return wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $timestamp );
    }
}

Hastore_Flash_Sale_Plugin::init();
