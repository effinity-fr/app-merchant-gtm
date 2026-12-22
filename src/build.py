"""Assemble template.tpl (modèle GTM Effinity) à partir de code.js et tests.yaml."""
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / "template.tpl"
thumb = (HERE / "logo.b64").read_text().strip().replace("\\u003d", "=")


def text(name, label, help_, **kw):
    p = {"type": "TEXT", "name": name, "displayName": label, "simpleValueType": True, "help": help_}
    p.update(kw)
    return p


def when(*conds):
    return [{"paramName": n, "paramValue": v, "type": "EQUALS"} for n, v in conds]


SALE = ("eventType", "sale")
LEAD = ("eventType", "lead")
PAGE = ("eventType", "page")
AUTO = ("eventType", "auto")

info = {
    "type": "TAG",
    "id": "cvt_temp_public_id",
    "version": 1,
    "securityGroups": [],
    "displayName": "Effinity",
    "categories": ["AFFILIATE_MARKETING", "CONVERSIONS", "ANALYTICS"],
    "brand": {"id": "brand_dummy", "displayName": "Effinity", "thumbnail": thumb},
    "description": "Effinity affiliate tracking: visits, Container Tag, sales and leads. Stops on an invalid advertiser ID. "
                   "Several IDs, Consent Mode and IAB TCF (vendor 402).",
    "containerContexts": ["WEB"],
}

params = [
    text("merchantIds", "Identifiant(s) annonceur / Advertiser ID(s)",
         "Identifiant Effinity à 9 chiffres (ex. 660012345). Plusieurs comptes sur le même site : séparez-les par des virgules "
         "(660012345,660054321), chaque compte reçoit le même appel. Une variable vide ou « undefined » bloque la balise : "
         "dans une table de correspondance, ne mettez pas de valeur par défaut.",
         alwaysInSummary=True,
         valueValidators=[{"type": "NON_EMPTY"},
                          {"type": "REGEX", "args": ["^\\s*\\d{9}(\\s*,\\s*\\d{9})*\\s*$"],
                           "errorMessage": "9 chiffres, séparés par des virgules s'il y en a plusieurs."}]),
    {
        "type": "SELECT", "name": "eventType", "displayName": "Type de balise / Tag type", "macrosInSelect": False,
        "selectItems": [
            {"value": "auto", "displayValue": "Automatique : suit les événements de la couche de données (une seule balise)"},
            {"value": "analytics", "displayValue": "Visite (toutes les pages)"},
            {"value": "page", "displayValue": "Container Tag (une balise par type de page)"},
            {"value": "sale", "displayValue": "Vente (page de confirmation de commande)"},
            {"value": "lead", "displayValue": "Lead (page de confirmation du formulaire)"},
        ],
        "simpleValueType": True, "defaultValue": "auto", "alwaysInSummary": True,
    },
    text("trackingDomain", "Domaine de tracking first-party / First-party tracking domain",
         "Sous-domaine délégué à Effinity par CNAME (ex. partner.example.com), sans https:// ni chemin. "
         "Reçoit la visite et les conversions (le Container Tag reste sur track.effiliation.com). Peut être une variable "
         "(par exemple une table de correspondance par pays). Vide : track.effiliation.com.",
         alwaysInSummary=True),
    {
        "type": "SELECT", "name": "pageType", "displayName": "Type de page / Page type", "macrosInSelect": True,
        "selectItems": [
            {"value": "home", "displayValue": "Accueil (home)"},
            {"value": "category", "displayValue": "Catégorie (category)"},
            {"value": "product", "displayValue": "Produit (product)"},
            {"value": "addcart", "displayValue": "Panier (addcart)"},
            {"value": "sale", "displayValue": "Confirmation de commande (sale)"},
            {"value": "form", "displayValue": "Formulaire (form)"},
            {"value": "lead", "displayValue": "Confirmation de lead (lead)"},
            {"value": "search", "displayValue": "Recherche (search)"},
            {"value": "generic", "displayValue": "Autre page (generic)"},
        ],
        "simpleValueType": True, "defaultValue": "home", "enablingConditions": when(PAGE),
    },
    {
        "type": "GROUP", "name": "autoGroup", "displayName": "Mode automatique", "groupStyle": "ZIPPY_OPEN",
        "enablingConditions": when(AUTO),
        "help": "Déclencheurs de la balise : All Pages, plus un déclencheur Événement personnalisé dont le nom "
                "reprend les événements de la table, en expression régulière (ex. ^(view_item|view_item_list|add_to_cart|search|purchase|generate_lead)$).",
        "subParams": [
            {
                "type": "SIMPLE_TABLE", "name": "eventMap", "displayName": "Correspondance des événements",
                "help": "Nom de l'événement de votre couche de données → action Effinity. Pré-remplie avec les "
                        "événements GA4 ; ajoutez une ligne par nom propre à votre site (ex. order_confirmed → Vente).",
                "simpleTableColumns": [
                    {"defaultValue": "", "displayName": "Événement", "name": "event", "type": "TEXT",
                     "valueValidators": [{"type": "NON_EMPTY"}]},
                    {"defaultValue": "sale", "displayName": "Action Effinity", "name": "action", "type": "SELECT",
                     "selectItems": [
                         {"value": "pageview", "displayValue": "Chargement de page (visite)"},
                         {"value": "product", "displayValue": "Page produit"},
                         {"value": "category", "displayValue": "Page catégorie"},
                         {"value": "addcart", "displayValue": "Ajout au panier"},
                         {"value": "search", "displayValue": "Recherche"},
                         {"value": "form", "displayValue": "Formulaire"},
                         {"value": "sale", "displayValue": "Vente"},
                         {"value": "lead", "displayValue": "Lead"},
                     ]},
                ],
                "defaultValue": [
                    {"event": "page_view", "action": "pageview"},
                    {"event": "view_item", "action": "product"},
                    {"event": "view_item_list", "action": "category"},
                    {"event": "add_to_cart", "action": "addcart"},
                    {"event": "search", "action": "search"},
                    {"event": "purchase", "action": "sale"},
                    {"event": "generate_lead", "action": "lead"},
                ],
                "newRowButtonText": "Ajouter un événement",
            },
            {"type": "CHECKBOX", "name": "useContainerTag", "simpleValueType": True, "defaultValue": True,
             "checkboxText": "Container Tag : un par page (page_type de la couche de données au chargement, "
                             "sinon view_item, view_item_list, add_to_cart, search, vente, lead)"},
        ],
    },
    {
        "type": "GROUP", "name": "saleGroup", "displayName": "Conversion", "groupStyle": "ZIPPY_OPEN",
        "enablingConditions": when(SALE) + when(LEAD) + when(AUTO),
        "subParams": [
            text("orderRef", "Référence de la commande ou du lead (ref)",
                 "Obligatoire. Vide : ecommerce.transaction_id de la couche de données."),
            {
                "type": "RADIO", "name": "amountMode", "displayName": "Montant HT hors frais de port (montant)",
                "radioItems": [
                    {"value": "net", "displayValue": "GA4 : value − tax − shipping",
                     "help": "Pour une couche de données où value comprend la TVA et les frais de port."},
                    {"value": "value", "displayValue": "GA4 : value (déjà HT et hors frais de port)"},
                    {"value": "custom", "displayValue": "Variable",
                     "subParams": [text("amount", "Montant HT hors frais de port", "Nombre, point ou virgule décimale.")]},
                ],
                "simpleValueType": True, "defaultValue": "net", "enablingConditions": when(SALE) + when(AUTO),
            },
            text("currency", "Devise (monnaie)", "Code ISO 4217. Vide : ecommerce.currency, sinon EUR.",
                 enablingConditions=when(SALE) + when(AUTO)),
            text("voucher", "Code promo (voucher)", "Vide : ecommerce.coupon.", enablingConditions=when(SALE) + when(AUTO)),
            {"type": "CHECKBOX", "name": "sendCart", "checkboxText": "Envoyer le détail du panier (cart_detail, depuis ecommerce.items)",
             "simpleValueType": True, "defaultValue": True, "enablingConditions": when(SALE) + when(AUTO)},
            {
                "type": "SIMPLE_TABLE", "name": "customParams", "displayName": "Paramètres complémentaires",
                "help": "payment, attrib, ref2 à ref20. Jamais de donnée personnelle (e-mail, nom, téléphone, adresse).",
                "simpleTableColumns": [
                    {"defaultValue": "", "displayName": "Paramètre", "name": "key", "type": "TEXT"},
                    {"defaultValue": "", "displayName": "Valeur", "name": "value", "type": "TEXT"},
                ],
                "newRowButtonText": "Ajouter un paramètre",
            },
        ],
    },
    {
        "type": "GROUP", "name": "pageGroup", "displayName": "Container Tag : paramètres de la page", "groupStyle": "ZIPPY_CLOSED",
        "enablingConditions": when(PAGE),
        "help": "Vides : lus dans l'ecommerce GA4 de la couche de données (items, transaction_id, coupon).",
        "subParams": [
            text("pageIdp", "Identifiant(s) produit (idp)", "Vide : item_id des items, séparés par des virgules."),
            text("pagePrix", "Prix (prix)", "Vide : price des items, séparés par des virgules."),
            text("pageQuantity", "Quantité(s) (quantity)", "Vide : quantity des items."),
            text("pageIdCat", "Identifiant de catégorie (idcat)", "Vide : item_list_id du premier item."),
            text("pageWordingCat", "Libellé de catégorie (wordingcat)", "Vide : item_category du premier item."),
            text("pageRef", "Référence de commande (ref)", "Vide : ecommerce.transaction_id."),
            text("pageRef2", "Référence complémentaire (ref2)", "Pages lead."),
            text("pageVoucher", "Code promo (voucher)", "Vide : ecommerce.coupon."),
            text("pageSearch", "Recherche (q)", "Pages de recherche : le terme recherché (search_term)."),
        ],
    },
    {
        "type": "GROUP", "name": "commonGroup", "displayName": "Client et consentement", "groupStyle": "ZIPPY_OPEN",
        "subParams": [
            text("newCustomer", "Nouveau client (newcustomer)", "1 : nouveau client, 0 : client existant. Vide : non transmis.",
                 enablingConditions=when(SALE) + when(LEAD) + when(PAGE) + when(AUTO)),
            {"type": "CHECKBOX", "name": "readEcommerce", "checkboxText": "Lire l'ecommerce GA4 de la couche de données",
             "simpleValueType": True, "defaultValue": True},
            {"type": "CHECKBOX", "name": "useConsentMode",
             "checkboxText": "Le site pose un refus par défaut dans le mode Consentement de Google (ad_storage lu)",
             "simpleValueType": True, "defaultValue": False,
             "help": "À cocher seulement si la CMP pose un état par défaut refusé (vérifiable dans l'onglet Consent de Tag Assistant) : sans état posé, Google répond « accordé ». Transmis en consent_ads (Analytics, Container Tag) et consent_performance (conversions)."},
            text("consentOverride", "Consentement imposé (variable de la CMP)",
                 "Variable qui vaut 1 ou 0 une fois le choix fait (true/false, granted/denied acceptés), vide tant que le visiteur n'a pas choisi. Prioritaire. Tant qu'aucun choix n'est connu, rien n'est envoyé : les appels attendent sur la page et partent avec 1 ou 0 au choix (déclencher aussi la balise sur l'événement du choix)."),
            {"type": "CHECKBOX", "name": "readTcf",
             "checkboxText": "Transmettre la chaîne IAB TCF (gdpr, gdpr_consent ; Effinity = fournisseur 402)",
             "simpleValueType": True, "defaultValue": True, "enablingConditions": when(SALE) + when(LEAD) + when(AUTO)},
        ],
    },
]


def perm(public_id, param):
    return {"instance": {"key": {"publicId": public_id, "versionId": "1"}, "param": param},
            "clientAnnotations": {"isEditedByUser": True}, "isRequired": True}


def s(v):
    return {"type": 1, "string": v}


def b(v):
    return {"type": 8, "boolean": v}


def lst(*items):
    return {"type": 2, "listItem": list(items)}


def mp(keys, values):
    return {"type": 3, "mapKey": [s(k) for k in keys], "mapValue": values}


# Seul script injecté : le Container Tag, depuis track.effiliation.com. GTM n'accepte à l'import ni hôte
# générique (« https://*/ct/* ») ni joker sur l'extension (« https://*.com/ct/* »), et un droit vide
# n'autorise rien (aperçu du 30/11) ; le « * » final est obligatoire (« …/ct/ » n'autorise que ce chemin).
# La visite et les conversions partent en pixel (send_pixel « any ») vers le domaine first-party.
SCRIPT_URLS = ["https://track.effiliation.com/ct/*"]

permissions = [
    perm("logging", [{"key": "environments", "value": s("debug")}]),
    perm("inject_script", [{"key": "urls", "value": lst(*[s(u) for u in SCRIPT_URLS])}]),
    perm("get_url", [{"key": "urlParts", "value": s("any")}, {"key": "queriesAllowed", "value": s("any")}]),
    perm("send_pixel", [{"key": "allowedUrls", "value": s("any")}]),
    perm("read_data_layer", [{"key": "allowedKeys", "value": s("specific")},
                             {"key": "keyPatterns", "value": lst(s("event"), s("page_type"), s("search_term"), s("ecommerce"), s("ecommerce.*"))}]),
    perm("access_template_storage", []),
    perm("access_consent", [{"key": "consentTypes", "value": lst(
        mp(["consentType", "read", "write"], [s("ad_storage"), b(True), b(False)]))}]),
    perm("access_globals", [{"key": "keys", "value": lst(
        mp(["key", "read", "write", "execute"], [s("__tcfapi"), b(True), b(False), b(True)]))}]),
]

code = (HERE / "code.js").read_text()
tests = (HERE / "tests.yaml").read_text()

tpl = f"""___TERMS_OF_SERVICE___

By creating or modifying this file you agree to Google Tag Manager's Community
Template Gallery Developer Terms of Service available at
https://developers.google.com/tag-manager/gallery-tos (or such other URL as
Google may provide), as modified from time to time.


___INFO___

{json.dumps(info, indent=2, ensure_ascii=False)}


___TEMPLATE_PARAMETERS___

{json.dumps(params, indent=2, ensure_ascii=False)}


___SANDBOXED_JS_FOR_WEB_TEMPLATE___

{code.rstrip()}


___WEB_PERMISSIONS___

{json.dumps(permissions, indent=2, ensure_ascii=False)}


___TESTS___

{tests.rstrip()}


___NOTES___

Modèle Effinity v1.1.0 (remplace Effinity - Analytic Tag).
"""
OUT.write_text(tpl)
print("écrit", OUT, len(tpl), "octets")
