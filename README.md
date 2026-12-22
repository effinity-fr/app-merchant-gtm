# Modèle Google Tag Manager Effinity

[English version](README.en.md)

<!-- Badges : VERSION de src/code.js, à mettre à jour dans la même PR qu'une nouvelle version. -->
[![CI](https://github.com/effinity-fr/app-merchant-gtm/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/effinity-fr/app-merchant-gtm/actions/workflows/ci.yml)
![Version 1.1.0](https://img.shields.io/badge/version-1.1.0-5312F8) ![Google Tag Manager](https://img.shields.io/badge/Google%20Tag%20Manager-mod%C3%A8le%20personnalis%C3%A9-246FDB?logo=googletagmanager&logoColor=white) ![Licence Apache 2.0](https://img.shields.io/badge/licence-Apache%202.0-blue)

Repo public, licence [Apache 2.0](LICENSE). Contribuer (équipe Effinity) : [CONTRIBUTING.md](CONTRIBUTING.md).

Ce modèle de balise installe le tracking Effinity dans Google Tag Manager (GTM), sans code :

| Balise | Où | Ce qu'elle fait |
| --- | --- | --- |
| Visite | toutes les pages | quand l'adresse porte `eff_cpt`, envoie `effi.visit` vers votre domaine de tracking : enregistre l'arrivée d'un internaute venu d'un éditeur Effinity |
| Container Tag | une balise par type de page | charge `/ct/pt<identifiant>.js?page=…`, qui active les tags de vos partenaires éditeurs |
| Vente | page de confirmation de commande | envoie le pixel `effi.revenue` |
| Lead | page de confirmation du formulaire | envoie le pixel `effi.lead` |

La balise **s'arrête d'elle-même** si l'identifiant annonceur n'est pas valide : aucun appel ne part, et l'aperçu de GTM l'indique (voir « Contrôler avant de publier »).

## Comment ça marche

```mermaid
flowchart LR
    dl["Couche de données<br/>page_view, view_item, purchase…"] --> tag["Balise Effinity<br/>(GTM, mode Automatique)"]
    cmp["Consentement<br/>mode Consentement, CMP, IAB TCF"] --> tag
    tag -->|"pixel effi.visit<br/>(arrivée avec eff_cpt)"| fp["Domaine first-party<br/>partner.example.com"]
    tag -->|"pixels effi.revenue, effi.lead"| fp
    tag -->|"script /ct/pt…js"| ct["track.effiliation.com<br/>Container Tag"]
    fp --> eff[("Tracking Effinity")]
    ct --> pub["Tags des éditeurs partenaires"]
```

Visite, vente et lead partent en **pixel** vers votre domaine first-party : aucun script Effinity n'est injecté pour eux. Seul le Container Tag charge un script, depuis `track.effiliation.com`, parce qu'il active les tags de vos éditeurs.

## Avant de commencer

Demandez à votre Performance Manager :

- votre **identifiant annonceur** (9 chiffres, par exemple `660012345`) ; si vous avez plusieurs comptes Effinity sur le même site, tous leurs identifiants ;
- votre **domaine de tracking first-party** (par exemple `partner.example.com`), un sous-domaine de votre site délégué à Effinity par un enregistrement CNAME.

## 1. Ajouter le modèle

Dans GTM : **Modèles** › **Modèles de balises** › **Rechercher dans la galerie**, puis « Effinity » › **Ajouter à l'espace de travail**.

## 2. Créer les balises

**Balises** › **Nouvelle** › **Configuration de la balise** › **Effinity**.

### Une seule balise : mode Automatique (recommandé)

- Type de balise : *Automatique*
- Identifiant(s) annonceur et domaine de tracking first-party
- Déclencheurs : **All Pages**, plus un déclencheur **Événement personnalisé** dont le nom d'événement est, en expression régulière, la liste des événements de la table, par exemple `^(view_item|view_item_list|add_to_cart|search|purchase|generate_lead)$`

La balise lit le nom de l'événement dans la couche de données et déclenche le bon appel :

| Événement (table par défaut, noms GA4) | Action Effinity | Appels |
| --- | --- | --- |
| chargement de la page, `page_view` | Chargement de page | visite ; Container Tag si la page déclare `page_type` (`home`, `category`, `product`, `addcart`, `sale`, `form`, `lead`, `search`) |
| `view_item` | Page produit | Container Tag `product` |
| `view_item_list` | Page catégorie | Container Tag `category` |
| `add_to_cart` | Ajout au panier | Container Tag `addcart` |
| `search` | Recherche | Container Tag `search` (`q` = `search_term`) |
| `purchase` | Vente | Container Tag `sale`, pixel de vente |
| `generate_lead` | Lead | Container Tag `lead`, pixel de lead |

**Vos événements portent d'autres noms ?** Ajoutez une ligne par nom dans la table *Correspondance des événements* (par exemple `order_confirmed` → *Vente*, `devis_envoye` → *Lead*), et ajoutez ces noms à l'expression régulière du déclencheur. Un seul Container Tag part par page (sauf l'ajout au panier, un par ajout).

Les types *Visite*, *Container Tag*, *Vente* et *Lead* restent disponibles pour poser une balise par action.

### Visite (obligatoire)

- Type de balise : *Visite*
- Identifiant(s) annonceur : `660012345`
- Domaine de tracking first-party : `partner.example.com`
- Déclencheur : **All Pages** (toutes les pages)

### Vente

- Type de balise : *Vente*
- Identifiant(s) annonceur et domaine de tracking first-party
- Déclencheur : l'événement de confirmation de commande, en général l'événement personnalisé `purchase`

Par défaut, la balise lit l'objet `ecommerce` de GA4 dans la couche de données :

```js
dataLayer.push({ ecommerce: null });
dataLayer.push({
  event: 'purchase',
  ecommerce: {
    transaction_id: 'CMD-1001',   // → ref (obligatoire)
    value: 126.50,                // montant de la commande
    tax: 21.50,                   // TVA
    shipping: 5.00,               // frais de port
    currency: 'EUR',              // → monnaie
    coupon: 'PROMO10',            // → voucher
    items: [{ item_id: 'SKU1', item_name: 'Chaise', price: 50, item_brand: 'Marque', item_category: 'Chaises', quantity: 2 }]
  }
});
```

**Le montant transmis à Effinity est hors taxe et hors frais de port.** Choisissez le calcul qui correspond à votre couche de données :

| Votre `value` | Choix dans la balise | Montant envoyé (exemple ci-dessus) |
| --- | --- | --- |
| comprend la TVA et les frais de port | *GA4 : value − tax − shipping* (par défaut) | 100.00 |
| est déjà HT et hors frais de port | *GA4 : value* | 126.50 |
| autre cas | *Variable* : votre variable GTM du montant HT hors port | votre valeur |

La variable peut être une **variable JavaScript personnalisée** qui calcule le montant HT hors frais de port à partir de votre couche de données (par exemple `function () { var e = {{DLV - ecommerce}}; return e.value - e.tax - e.shipping; }`).

Si vous envoyez GA4 par `gtag('event', 'purchase', …)` plutôt que par `dataLayer.push`, l'objet `ecommerce` n'est pas lisible : renseignez les champs de la balise avec vos variables GTM.

### Lead

- Type de balise : *Lead*
- Référence du lead (`ref`, obligatoire) : une variable unique par lead (numéro de demande, par exemple)
- Déclencheur : la confirmation du formulaire

### Container Tag (si votre Performance Manager vous l'a demandé)

Une balise par type de page, chacune avec son déclencheur : accueil, catégorie, produit, panier, confirmation de commande, formulaire, lead, recherche, autre page. Les identifiants, prix et quantités des produits sont lus dans les `items` de l'ecommerce GA4 ; à défaut, renseignez les champs de la balise.

## Plusieurs comptes Effinity sur le même site

Saisissez tous les identifiants, séparés par des virgules : `660012345,660054321`. Chaque compte reçoit le même appel (visite, vente, lead), et chacun n'attribue que les ventes venues de ses propres éditeurs.

## Un identifiant et un domaine par pays ou par site

L'identifiant et le domaine de tracking acceptent tous deux une variable GTM. S'ils dépendent du pays ou du site, utilisez une **table de correspondance** pour chacun, **sans valeur par défaut**. Sur un pays sans programme Effinity, la variable d'identifiant est vide et la balise ne part pas. Une variable de domaine vide renvoie vers `track.effiliation.com`.

La visite, les ventes et les leads partent directement vers votre domaine de tracking first-party. Seul le script du Container Tag est chargé depuis `track.effiliation.com` : il sert les tags de vos partenaires éditeurs.

> Erreur fréquente : une valeur par défaut `undefined` (ou une valeur vide traitée comme du texte). L'ancienne balise HTML appelait alors `/ct/anundefined.js` des milliers de fois par jour. Ce modèle bloque ce cas, mais gardez une table sans valeur par défaut.

## Consentement

**Règle : rien ne part avant le choix du visiteur.** Tant que le visiteur n'a pas répondu à votre bandeau cookies, la balise garde ses appels en attente sur la page et n'envoie rien. Dès qu'il a choisi, les appels en attente partent avec `consent_ads` (visite et Container Tag) et `consent_performance` (conversions) à `1` s'il a accepté, `0` s'il a refusé.

- **Variable de consentement** (recommandé) : une variable GTM qui vaut `1` ou `0` une fois le choix fait (`true`/`false` et `granted`/`denied` sont acceptés), vide avant. Elle est prioritaire. Déclenchez aussi la balise sur l'événement que votre CMP pousse au moment du choix, pour que les appels en attente partent aussitôt.
- **Mode Consentement de Google** (décoché par défaut) : à cocher seulement si votre CMP pose un refus par défaut (`ad_storage: denied`), à vérifier dans l'onglet *Consent* de Tag Assistant. Sans état par défaut, Google répond « accordé » même avant le choix : ce n'est pas une preuve de consentement.
- **IAB TCF** : si votre CMP expose `__tcfapi`, la chaîne TCF est jointe aux conversions (`gdpr`, `gdpr_consent`). Effinity est le fournisseur **402** de la liste IAB.

Les appels en attente ne vivent que sur la page : si le visiteur change de page sans répondre à un bandeau non bloquant, ils sont perdus. C'est voulu : sans choix, aucune donnée.

Dans l'aperçu GTM, la console indique chaque appel mis en attente ou envoyé, avec son adresse.

Effinity reçoit l'information et l'applique de son côté.

## Données personnelles

N'envoyez **jamais** d'e-mail, de nom, de téléphone ni d'adresse dans un paramètre. La balise ignore tout paramètre complémentaire autre que `payment`, `attrib` et `ref2` à `ref20`.

## Contrôler avant de publier

1. **Prévisualiser** (Preview) dans GTM, puis passer une commande de test.
2. Dans Tag Assistant, la balise Effinity doit être **Succeeded** (réussie). *Failed* (en échec) indique un identifiant ou un domaine invalide : la console du navigateur affiche la cause, précédée de `[Effinity]`.
3. Dans les outils de développement du navigateur (onglet Réseau, filtre `effi`) :
   - visite (ouvrez une page avec `?eff_cpt=…`) : `https://<domaine first-party>/servlet/effi.visit?id_compteur=…` ; le navigateur signale une erreur d'image sur cet appel, c'est normal (la réponse n'est pas une image) ;
   - vente : `https://<domaine first-party>/servlet/effi.revenue?id=660012345&ref=…&montant=…&monnaie=EUR…`.
4. Vérifiez que `montant` est bien hors taxe et hors frais de port.
5. Publiez seulement ensuite, et prévenez votre Performance Manager, qui contrôle la remontée de la commande de test.

## Paramètres envoyés

| Paramètre | Source par défaut | Balise |
| --- | --- | --- |
| `id` | identifiant(s) annonceur | toutes |
| `ref` | `ecommerce.transaction_id` | vente, lead |
| `montant` | `value − tax − shipping` | vente |
| `monnaie` | `ecommerce.currency`, sinon `EUR` | vente |
| `voucher` | `ecommerce.coupon` | vente |
| `cart_detail` | `ecommerce.items` (id, nom, prix, marque, quantité, catégorie) | vente |
| `newcustomer` | champ de la balise (1 ou 0) | vente, lead, Container Tag |
| `consent_performance` / `consent_ads` | mode Consentement ou variable de la CMP | conversions / visite et Container Tag |
| `gdpr`, `gdpr_consent` | `__tcfapi` | conversions |
| `origin`, `tag_v` | `gtm`, version du modèle | conversions |

## Support

Votre Performance Manager, ou une *issue* sur ce dépôt.

## Développement (équipe Effinity)

`template.tpl` est assemblé depuis `src/` (`python3 src/build.py`, tests locaux par `node src/harness.js`). Parcours d'une modification jusqu'à une nouvelle version dans la galerie : [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Apache 2.0, voir [LICENSE](LICENSE).
