# Effinity Google Tag Manager template

[Version française](README.md)

<!-- Badges: VERSION from src/code.js, update in the same PR as a new version. -->
[![CI](https://github.com/effinity-fr/app-merchant-gtm/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/effinity-fr/app-merchant-gtm/actions/workflows/ci.yml)
![Version 1.1.0](https://img.shields.io/badge/version-1.1.0-5312F8) ![Google Tag Manager](https://img.shields.io/badge/Google%20Tag%20Manager-custom%20template-246FDB?logo=googletagmanager&logoColor=white) ![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)

Public repository, [Apache 2.0](LICENSE) license. Contributing (Effinity team): [CONTRIBUTING.md](CONTRIBUTING.md) (in French).

This tag template sets up Effinity tracking in Google Tag Manager (GTM), with no code:

| Tag | Where | What it does |
| --- | --- | --- |
| Visit | all pages | when the URL carries `eff_cpt`, sends `effi.visit` to your tracking domain: records a visitor coming from an Effinity publisher |
| Container Tag | one tag per page type | loads `/ct/pt<id>.js?page=…`, which fires your publishers' tags |
| Sale | order confirmation page | sends the `effi.revenue` pixel |
| Lead | form confirmation page | sends the `effi.lead` pixel |

The tag **stops by itself** when the advertiser ID is not valid: nothing is sent, and GTM preview shows it (see "Check before publishing").

## How it works

```mermaid
flowchart LR
    dl["Data layer<br/>page_view, view_item, purchase…"] --> tag["Effinity tag<br/>(GTM, Automatic mode)"]
    cmp["Consent<br/>Consent Mode, CMP, IAB TCF"] --> tag
    tag -->|"effi.visit pixel<br/>(landing with eff_cpt)"| fp["First-party domain<br/>partner.example.com"]
    tag -->|"effi.revenue, effi.lead pixels"| fp
    tag -->|"/ct/pt…js script"| ct["track.effiliation.com<br/>Container Tag"]
    fp --> eff[("Effinity tracking")]
    ct --> pub["Publisher partner tags"]
```

Visits, sales and leads are sent as **pixels** to your first-party domain: no Effinity script is injected for them. Only the Container Tag loads a script, from `track.effiliation.com`, because it fires your publishers' tags.

## Before you start

Ask your Performance Manager for:

- your **advertiser ID** (9 digits, for example `660012345`); if you have several Effinity accounts on the same site, all of their IDs;
- your **first-party tracking domain** (for example `partner.example.com`), a subdomain of your site delegated to Effinity with a CNAME record.

## 1. Add the template

In GTM: **Templates** › **Tag Templates** › **Search Gallery**, then "Effinity" › **Add to workspace**.

## 2. Create the tags

**Tags** › **New** › **Tag Configuration** › **Effinity**.

### A single tag: Automatic mode (recommended)

- Tag type: *Automatic*
- Advertiser ID(s) and first-party tracking domain
- Triggers: **All Pages**, plus a **Custom Event** trigger whose event name is a regular expression listing the events of the table, for example `^(view_item|view_item_list|add_to_cart|search|purchase|generate_lead)$`

The tag reads the event name from the data layer and fires the right call:

| Event (default table, GA4 names) | Effinity action | Calls |
| --- | --- | --- |
| page load, `page_view` | Page load | visit; Container Tag if the page declares `page_type` (`home`, `category`, `product`, `addcart`, `sale`, `form`, `lead`, `search`) |
| `view_item` | Product page | Container Tag `product` |
| `view_item_list` | Category page | Container Tag `category` |
| `add_to_cart` | Add to cart | Container Tag `addcart` |
| `search` | Search | Container Tag `search` (`q` = `search_term`) |
| `purchase` | Sale | Container Tag `sale`, sale pixel |
| `generate_lead` | Lead | Container Tag `lead`, lead pixel |

**Your events have other names?** Add one row per name in the *Event mapping* table (for example `order_confirmed` → *Sale*), and add these names to the trigger's regular expression. Only one Container Tag fires per page (except add to cart: one per add).

The *Visit*, *Container Tag*, *Sale* and *Lead* types remain available to set one tag per action.

### Visit (required)

- Tag type: *Visit*
- Advertiser ID(s): `660012345`
- First-party tracking domain: `partner.example.com`
- Trigger: **All Pages**

### Sale

- Tag type: *Sale*
- Advertiser ID(s) and first-party tracking domain
- Trigger: your order confirmation event, usually the custom event `purchase`

By default, the tag reads the GA4 `ecommerce` object from the data layer:

```js
dataLayer.push({ ecommerce: null });
dataLayer.push({
  event: 'purchase',
  ecommerce: {
    transaction_id: 'CMD-1001',   // → ref (required)
    value: 126.50,                // order value
    tax: 21.50,                   // VAT
    shipping: 5.00,               // shipping
    currency: 'EUR',              // → monnaie
    coupon: 'PROMO10',            // → voucher
    items: [{ item_id: 'SKU1', item_name: 'Chair', price: 50, item_brand: 'Brand', item_category: 'Chairs', quantity: 2 }]
  }
});
```

**The amount sent to Effinity excludes VAT and shipping.** Pick the calculation that matches your data layer:

| Your `value` | Choice in the tag | Amount sent (example above) |
| --- | --- | --- |
| includes VAT and shipping | *GA4: value − tax − shipping* (default) | 100.00 |
| already excludes VAT and shipping | *GA4: value* | 126.50 |
| other | *Variable*: your GTM variable holding the net amount | your value |

The variable can be a **Custom JavaScript variable** computing the amount excluding VAT and shipping from your data layer.

If GA4 is sent with `gtag('event', 'purchase', …)` instead of `dataLayer.push`, the `ecommerce` object cannot be read: fill the tag fields with your GTM variables.

### Lead

- Tag type: *Lead*
- Lead reference (`ref`, required): a unique value per lead (request number, for example)
- Trigger: the form confirmation

### Container Tag (if your Performance Manager asked for it)

One tag per page type, each with its own trigger: home, category, product, cart, order confirmation, form, lead, search, other page. Product IDs, prices and quantities are read from the GA4 ecommerce `items`; otherwise, fill the tag fields.

## Several Effinity accounts on the same site

Enter all IDs, separated by commas: `660012345,660054321`. Each account receives the same call (visit, sale, lead), and each one only credits sales coming from its own publishers.

## One ID and one domain per country or site

Both the advertiser ID and the tracking domain accept a GTM variable. If they depend on the country or site, use a **Lookup Table** for each, **with no default value**. In a country without an Effinity programme, the ID variable is empty and the tag does not fire. An empty domain variable falls back to `track.effiliation.com`.

Visits, sales and leads go straight to your first-party tracking domain. Only the Container Tag script is loaded from `track.effiliation.com`: it serves your publishers' tags.

> Common mistake: a default value of `undefined` (or an empty value treated as text). The former HTML tag then called `/ct/anundefined.js` thousands of times a day. This template blocks that case, but keep the table without a default value.

## Consent

**Rule: nothing is sent before the visitor chooses.** Until the visitor has answered your cookie banner, the tag keeps its calls pending on the page and sends nothing. Once they choose, pending calls go out with `consent_ads` (visit and Container Tag) and `consent_performance` (conversions) set to `1` if they accepted, `0` if they refused.

- **Consent variable** (recommended): a GTM variable that is `1` or `0` once the choice is made (`true`/`false` and `granted`/`denied` are accepted), empty before. It takes precedence. Also fire the tag on the event your CMP pushes when the choice is made, so pending calls leave right away.
- **Google Consent Mode** (off by default): check it only if your CMP sets a denied default (`ad_storage: denied`), to be checked in Tag Assistant's *Consent* tab. Without a default state, Google answers "granted" even before the choice: it is not proof of consent.
- **IAB TCF**: if your CMP exposes `__tcfapi`, the TCF string is added to conversions (`gdpr`, `gdpr_consent`). Effinity is IAB vendor **402**.

Pending calls only live on the current page: if the visitor moves to another page without answering a non-blocking banner, they are lost. This is intended: no choice, no data.

In GTM preview, the console lists every call kept pending or sent, with its URL.

Effinity receives this information and applies it on its side.

## Personal data

**Never** send an email address, name, phone number or postal address in a parameter. The tag ignores any additional parameter other than `payment`, `attrib` and `ref2` to `ref20`.

## Check before publishing

1. **Preview** in GTM, then place a test order.
2. In Tag Assistant, the Effinity tag must show **Succeeded**. *Failed* means an invalid ID or domain: the browser console shows the reason, prefixed with `[Effinity]`.
3. In the browser developer tools (Network tab, filter `effi`):
   - visit (open a page with `?eff_cpt=…`): `https://<first-party domain>/servlet/effi.visit?id_compteur=…`; the browser reports an image error on this call, which is expected (the response is not an image);
   - sale: `https://<first-party domain>/servlet/effi.revenue?id=660012345&ref=…&montant=…&monnaie=EUR…`.
4. Check that `montant` excludes VAT and shipping.
5. Only then publish, and tell your Performance Manager, who checks that the test order was received.

## Parameters sent

| Parameter | Default source | Tag |
| --- | --- | --- |
| `id` | advertiser ID(s) | all |
| `ref` | `ecommerce.transaction_id` | sale, lead |
| `montant` | `value − tax − shipping` | sale |
| `monnaie` | `ecommerce.currency`, else `EUR` | sale |
| `voucher` | `ecommerce.coupon` | sale |
| `cart_detail` | `ecommerce.items` (id, name, price, brand, quantity, category) | sale |
| `newcustomer` | tag field (1 or 0) | sale, lead, Container Tag |
| `consent_performance` / `consent_ads` | Consent Mode or CMP variable | conversions / visit and Container Tag |
| `gdpr`, `gdpr_consent` | `__tcfapi` | conversions |
| `origin`, `tag_v` | `gtm`, template version | conversions |

## Support

Your Performance Manager, or an issue on this repository.

## License

Apache 2.0, see [LICENSE](LICENSE).
