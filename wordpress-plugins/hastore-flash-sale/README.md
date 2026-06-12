# Hastore Flash Sale WordPress Plugin

## Install

Copy this folder to:

```text
wp-content/plugins/hastore-flash-sale
```

Then enable `Hastore Flash Sale` in WordPress Admin > Plugins.

## Configure

Open WordPress Admin > WooCommerce > Hastore Flash Sale.

Set `API URL` to the public Hastore API base URL, for example:

```text
https://api.hastore.vn
```

The plugin calls:

```text
/api/public/flash-sales/active
```

## Behavior

- Shows Flash Sale badge and sale info on product pages and loops.
- Limits add-to-cart/cart/checkout by Flash Sale remaining quantity.
- Limits per-order purchase quantity only when `purchaseLimit` is set.
- If `purchaseLimit` is null, the customer can buy multiple items up to the remaining Flash Sale quantity.
