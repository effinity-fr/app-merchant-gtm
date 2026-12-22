// Effinity - modèle de balise GTM (web)
// Visite (script Analytics), Container Tag, vente et lead.
const callInWindow = require('callInWindow');
const copyFromDataLayer = require('copyFromDataLayer');
const copyFromWindow = require('copyFromWindow');
const decodeUriComponent = require('decodeUriComponent');
const encodeUriComponent = require('encodeUriComponent');
const getType = require('getType');
const getUrl = require('getUrl');
const injectScript = require('injectScript');
const isConsentGranted = require('isConsentGranted');
const JSON = require('JSON');
const logToConsole = require('logToConsole');
const makeNumber = require('makeNumber');
const makeString = require('makeString');
const Math = require('Math');
const sendPixel = require('sendPixel');
const templateStorage = require('templateStorage');

const VERSION = '1.1.0';
const DEFAULT_TRACKING_DOMAIN = 'track.effiliation.com';
const MAX_URL_LENGTH = 7500;
const DIGITS = '0123456789';
const DOMAIN_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789.-';
const CUSTOM_KEYS = ['payment', 'attrib', 'ref2', 'ref3', 'ref4', 'ref5', 'ref6', 'ref7', 'ref8', 'ref9', 'ref10',
  'ref11', 'ref12', 'ref13', 'ref14', 'ref15', 'ref16', 'ref17', 'ref18', 'ref19', 'ref20'];

const log = (message) => {
  logToConsole('[Effinity] ' + message);
};

const isBlank = (value) => value === undefined || value === null || makeString(value).trim() === '';

const pick = (value, fallback) => isBlank(value) ? fallback : value;

const onlyChars = (text, allowed) => {
  if (text.length === 0) return false;
  for (let i = 0; i < text.length; i++) {
    if (allowed.indexOf(text.charAt(i)) < 0) return false;
  }
  return true;
};

// Identifiants annonceur : 9 chiffres, séparés par des virgules.
// Une variable vide, « undefined » ou non numérique bloque la balise (aucun appel).
const parseIds = (raw) => {
  const parts = makeString(isBlank(raw) ? '' : raw).split(',');
  const ids = [];
  for (let i = 0; i < parts.length; i++) {
    const id = parts[i].trim();
    if (id === '') continue;
    if (id.length !== 9 || !onlyChars(id, DIGITS)) return {ids: [], invalid: id};
    if (ids.indexOf(id) < 0) ids.push(id);
  }
  return {ids: ids, invalid: ids.length === 0 ? '(vide)' : null};
};

const trackingDomain = () => {
  const domain = makeString(pick(data.trackingDomain, DEFAULT_TRACKING_DOMAIN)).trim().toLowerCase();
  const valid = onlyChars(domain, DOMAIN_CHARS) && domain.indexOf('.') > 0 &&
    domain.charAt(0) !== '.' && domain.charAt(domain.length - 1) !== '.' && domain.charAt(0) !== '-';
  return valid ? domain : null;
};

const toNumber = (value) => {
  if (isBlank(value)) return undefined;
  const n = makeNumber(makeString(value).trim().split(',').join('.'));
  return (getType(n) === 'number' && n === n) ? n : undefined;
};

const round2 = (n) => Math.round(n * 100) / 100;

const flag = (value) => {
  if (isBlank(value)) return undefined;
  const v = makeString(value).trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'yes' || v === 'oui' || v === 'granted') return '1';
  if (v === '0' || v === 'false' || v === 'no' || v === 'non' || v === 'denied') return '0';
  return undefined;
};

const addParam = (pairs, key, value) => {
  if (isBlank(value)) return;
  pairs.push(key + '=' + encodeUriComponent(makeString(value)));
};

// Consentement de l'internaute : '1' s'il a accepté, '0' s'il a refusé, undefined tant qu'il n'a pas choisi.
// 1. Variable de la CMP (consentOverride) : vide tant que l'internaute n'a pas choisi.
// 2. Mode Consentement de Google, seulement si la case dit que le site pose un refus par défaut :
//    sans état posé, isConsentGranted répond « accordé », ce qui ne prouve rien.
// Tant que le choix n'est pas connu, aucun appel ne part : ils attendent le choix (voir pending).
const consentValue = () => {
  const forced = flag(data.consentOverride);
  if (forced !== undefined) return forced;
  if (data.useConsentMode) return isConsentGranted('ad_storage') ? '1' : '0';
  return undefined;
};

// Repère du consentement dans les adresses mises en attente, remplacé par 1 ou 0 au choix.
const CONSENT_SLOT = 'EFFI_CONSENT';

// Chaîne TCF (fournisseur Effinity 402), lue une fois si la CMP expose __tcfapi.
const withTcf = (callback) => {
  if (!data.readTcf || getType(copyFromWindow('__tcfapi')) !== 'function') {
    callback(null);
    return;
  }
  let done = false;
  callInWindow('__tcfapi', 'addEventListener', 2, (tcData, success) => {
    if (done) return;
    done = true;
    if (success && tcData && !isBlank(tcData.listenerId)) {
      callInWindow('__tcfapi', 'removeEventListener', 2, () => {}, tcData.listenerId);
    }
    if (!success || !tcData) {
      callback(null);
      return;
    }
    callback({gdprApplies: tcData.gdprApplies, tcString: tcData.tcString});
  });
};

const addTcf = (pairs, tcf) => {
  if (!tcf) return;
  if (tcf.gdprApplies === false) {
    pairs.push('gdpr=0');
    return;
  }
  if (!isBlank(tcf.tcString)) {
    pairs.push('gdpr=1');
    addParam(pairs, 'gdpr_consent', tcf.tcString);
  }
};

// Commerce électronique GA4 (dataLayer.push({event: 'purchase', ecommerce: {...}})).
const readDataLayer = (key) => copyFromDataLayer(key, 2);

const ecommerce = () => {
  if (!data.readEcommerce) return {};
  const ec = readDataLayer('ecommerce');
  return getType(ec) === 'object' ? ec : {};
};

const items = (ec) => getType(ec.items) === 'array' ? ec.items : [];

const joinItems = (list, key) => {
  const values = [];
  list.forEach((item) => {
    if (getType(item) === 'object' && !isBlank(item[key])) values.push(makeString(item[key]));
  });
  return values.join(',');
};

// Montant hors taxe et hors frais de port.
const netAmount = (ec) => {
  if (data.amountMode === 'custom') return toNumber(data.amount);
  const value = toNumber(ec.value);
  if (value === undefined) return undefined;
  if (data.amountMode === 'value') return value;
  return value - (toNumber(ec.tax) || 0) - (toNumber(ec.shipping) || 0);
};

const amountParam = (ec) => {
  const amount = netAmount(ec);
  if (amount === undefined) {
    log('montant introuvable : la conversion part sans montant.');
    return undefined;
  }
  if (amount < 0) {
    log('montant négatif (' + amount + ') : la conversion part sans montant.');
    return undefined;
  }
  return makeString(round2(amount));
};

const cartDetail = (ec) => {
  const cart = [];
  items(ec).forEach((item) => {
    if (getType(item) !== 'object') return;
    cart.push({
      id: makeString(pick(item.item_id, '')),
      name: makeString(pick(item.item_name, '')),
      price: toNumber(item.price) || 0,
      brand: makeString(pick(item.item_brand, '')),
      quantity: toNumber(item.quantity) || 1,
      category: makeString(pick(item.item_category, ''))
    });
  });
  return cart.length > 0 ? JSON.stringify(cart) : undefined;
};

const addCustomParams = (pairs) => {
  if (getType(data.customParams) !== 'array') return;
  data.customParams.forEach((row) => {
    const key = makeString(pick(row.key, '')).trim().toLowerCase();
    if (CUSTOM_KEYS.indexOf(key) < 0) {
      log('paramètre personnalisé ignoré : « ' + key + ' » (autorisés : ' + CUSTOM_KEYS.join(', ') + ').');
      return;
    }
    addParam(pairs, key, row.value);
  });
};

// Un appel est décrit par son type (visit, script, pixel) et son adresse, pour pouvoir attendre le choix.
// Exécute les appels, puis rend la main à GTM une seule fois. Aucun appel : succès.
const runCalls = (calls) => {
  runTasks(calls.map((call) => (ok, ko) => {
    if (call.kind === 'script') {
      injectScript(call.url, () => {
        log('Container Tag chargé : ' + call.url);
        ok();
      }, () => {
        log('Container Tag non chargé : ' + call.url);
        ko();
      });
      return;
    }
    // effi.visit répond un script vide (type JavaScript, nosniff) : appelé en image, le navigateur pose
    // les cookies de la réponse mais signale une erreur de chargement. Ce n'est pas un échec.
    sendPixel(call.url, () => {
      log((call.kind === 'visit' ? 'visite envoyée : ' : 'pixel envoyé : ') + call.url);
      ok();
    }, () => {
      if (call.kind === 'visit') {
        log('visite envoyée (réponse non image attendue) : ' + call.url);
        ok();
        return;
      }
      log('pixel non envoyé : ' + call.url);
      ko();
    });
  }));
};

const runTasks = (tasks) => {
  let pending = tasks.length;
  let failed = false;
  if (pending === 0) {
    data.gtmOnSuccess();
    return;
  }
  const finish = () => {
    pending--;
    if (pending > 0) return;
    if (failed) data.gtmOnFailure(); else data.gtmOnSuccess();
  };
  tasks.forEach((task) => task(finish, () => {
    failed = true;
    finish();
  }));
};

// Visite (ce que faisait le script an.js, décision du 10/12 : « an par pixel ») : quand l'adresse de la
// page porte eff_cpt, un pixel effi.visit part vers le domaine de tracking (first-party s'il est saisi).
// Le serveur traite l'appel comme avant (matrice, cookie unique, dépriorisation) et pose les cookies
// dans sa réponse. Un seul appel par page : id_compteur désigne déjà le programme.
const VISIT_PARAMS = [
  ['eff_sub1', 'effi_id'],
  ['eff_sub2', 'effi_id2'],
  ['eff_pid', 'prod_id'],
  ['eff_pcid', 'effi_pcid'],
  ['eff_pcuid', 'effi_pcuid'],
  ['eff_pr1', 'effi_param1']
];

// Paramètres de l'adresse de la page : la requête, sinon le fragment (#…), comme an.js.
const pageParams = () => {
  let raw = makeString(pick(getUrl('query'), ''));
  if (raw === '') raw = makeString(pick(getUrl('fragment'), ''));
  if (raw.charAt(0) === '?' || raw.charAt(0) === '#') raw = raw.substring(1);
  const params = {};
  raw.split('&').forEach((part) => {
    if (part === '') return;
    const i = part.indexOf('=');
    const key = i < 0 ? part : part.substring(0, i);
    const value = i < 0 ? '' : part.substring(i + 1);
    if (params[key] !== undefined) return;
    params[key] = makeString(pick(decodeUriComponent(value.split('+').join(' ')), ''));
  });
  return params;
};

const visitTasks = (consent, domain) => {
  if (makeString(pick(getUrl('host'), '')).indexOf('.appspot.') >= 0) return [];
  const params = pageParams();
  if (isBlank(params.eff_cpt)) {
    log('chargement de page sans eff_cpt dans l\'adresse : pas de visite à envoyer.');
    return [];
  }
  const pairs = [];
  addParam(pairs, 'id_compteur', params.eff_cpt);
  // Pas de w ni h (taille de la fenêtre) : la détection du cookie dropping se fait au clic (Sec-Fetch-*).
  VISIT_PARAMS.forEach((pair) => addParam(pairs, pair[1], params[pair[0]]));
  addParam(pairs, 'landingpage', getUrl());
  if (consent !== undefined) pairs.push('consent_ads=' + consent);
  pairs.push('origin=gtm');
  pairs.push('tag_v=' + VERSION);
  return [{kind: 'visit', url: 'https://' + domain + '/servlet/effi.visit?' + pairs.join('&')}];
};

const PAGE_PARAMS = {
  home: ['newcustomer'],
  category: ['idcat', 'wordingcat', 'idp', 'newcustomer'],
  product: ['idp', 'idcat', 'wordingcat', 'prix', 'newcustomer'],
  addcart: ['idp', 'prix', 'montant', 'quantity', 'newcustomer'],
  sale: ['idp', 'prix', 'montant', 'ref', 'quantity', 'voucher', 'newcustomer'],
  form: ['newcustomer'],
  lead: ['ref', 'ref2', 'newcustomer'],
  search: ['q', 'newcustomer'],
  generic: ['newcustomer']
};

const containerTasks = (ids, consent, domain, page) => {
  const wanted = PAGE_PARAMS[page] || PAGE_PARAMS.generic;
  const ec = ecommerce();
  const list = items(ec);
  const first = list.length > 0 && getType(list[0]) === 'object' ? list[0] : {};
  const values = {
    idp: pick(data.pageIdp, joinItems(list, 'item_id')),
    prix: pick(data.pagePrix, joinItems(list, 'price')),
    quantity: pick(data.pageQuantity, joinItems(list, 'quantity')),
    idcat: pick(data.pageIdCat, pick(first.item_list_id, ec.item_list_id)),
    wordingcat: pick(data.pageWordingCat, pick(first.item_category, ec.item_list_name)),
    montant: (page === 'addcart' || page === 'sale') ? amountParam(ec) : undefined,
    ref: pick(data.pageRef, pick(data.orderRef, ec.transaction_id)),
    ref2: data.pageRef2,
    voucher: pick(data.pageVoucher, ec.coupon),
    q: pick(data.pageSearch, readDataLayer('search_term')),
    newcustomer: flag(data.newCustomer)
  };
  const pairs = ['page=' + encodeUriComponent(page)];
  if (consent !== undefined) pairs.push('consent_ads=' + consent);
  wanted.forEach((key) => addParam(pairs, key, values[key]));
  // Container Tag : toujours track.effiliation.com (scripts éditeurs), client first-party compris.
  return ids.map((id) => ({kind: 'script',
    url: 'https://' + DEFAULT_TRACKING_DOMAIN + '/ct/pt' + id + '.js?' + pairs.join('&')}));
};

const conversionTasks = (ids, consent, domain, type, tcf) => {
  const ec = ecommerce();
  const pairs = [];
  addParam(pairs, 'ref', pick(data.orderRef, ec.transaction_id));
  if (type === 'revenue') {
    addParam(pairs, 'montant', amountParam(ec));
    addParam(pairs, 'monnaie', pick(data.currency, pick(ec.currency, 'EUR')));
    addParam(pairs, 'voucher', pick(data.voucher, ec.coupon));
  }
  addParam(pairs, 'newcustomer', flag(data.newCustomer));
  addCustomParams(pairs);
  if (consent !== undefined) pairs.push('consent_performance=' + consent);
  addTcf(pairs, tcf);
  pairs.push('origin=gtm');
  pairs.push('tag_v=' + VERSION);
  if (isBlank(pick(data.orderRef, ec.transaction_id))) {
    log('référence absente (ref) : la conversion part, mais ne pourra pas être dédoublonnée.');
  }
  const cart = (type === 'revenue' && data.sendCart) ? cartDetail(ec) : undefined;
  return ids.map((id) => {
    const base = 'https://' + domain + '/servlet/effi.' + type + '?id=' + id + '&' + pairs.join('&');
    let url = base;
    if (cart) {
      url = base + '&cart_detail=' + encodeUriComponent(cart);
      if (url.length > MAX_URL_LENGTH) {
        log('panier trop long pour l\'URL : envoyé sans cart_detail.');
        url = base;
      }
    }
    return {kind: 'pixel', url: url};
  });
};

// Mode automatique : une seule balise, déclenchée au chargement des pages et sur les événements.
// Correspondance événement → action : table de la balise (pré-remplie avec GA4), sinon valeurs GA4.
const DEFAULT_EVENT_MAP = {
  'page_view': 'pageview',
  'view_item': 'product',
  'view_item_list': 'category',
  'add_to_cart': 'addcart',
  'search': 'search',
  'purchase': 'sale',
  'generate_lead': 'lead'
};
const ACTIONS = ['pageview', 'product', 'category', 'addcart', 'search', 'form', 'sale', 'lead'];

const eventMap = () => {
  if (getType(data.eventMap) !== 'array' || data.eventMap.length === 0) return DEFAULT_EVENT_MAP;
  const map = {};
  data.eventMap.forEach((row) => {
    const name = makeString(pick(row.event, '')).trim();
    const action = makeString(pick(row.action, '')).trim();
    if (name !== '' && ACTIONS.indexOf(action) >= 0) map[name] = action;
  });
  return map;
};

// Un seul Container Tag par page (le panier excepté : un par ajout).
const containerOncePerPage = (page) => {
  if (page === 'addcart') return true;
  if (templateStorage.getItem('pt_page')) return false;
  templateStorage.setItem('pt_page', page);
  return true;
};

const autoTag = (ids, consent, domain, done) => {
  const event = makeString(pick(readDataLayer('event'), 'gtm.js'));
  const action = event === 'gtm.js' ? 'pageview' : eventMap()[event];
  const useContainer = data.useContainerTag !== false;
  let page;
  let conversionType;
  const analytics = action === 'pageview';
  if (analytics) {
    const declared = makeString(pick(readDataLayer('page_type'), '')).trim().toLowerCase();
    if (declared !== '') page = PAGE_PARAMS[declared] ? declared : 'generic';
  } else if (action === 'sale') {
    page = 'sale';
    conversionType = 'revenue';
  } else if (action === 'lead') {
    page = 'lead';
    conversionType = 'lead';
  } else if (action) {
    page = action;
  }
  let calls = analytics ? visitTasks(consent, domain) : [];
  if (useContainer && page) {
    if (containerOncePerPage(page)) {
      calls = calls.concat(containerTasks(ids, consent, domain, page));
    } else {
      log('événement « ' + event + ' » : Container Tag déjà envoyé sur cette page (' + templateStorage.getItem('pt_page') + ').');
    }
  }
  if (!conversionType) {
    if (calls.length === 0 && !page && !analytics) log('événement « ' + event + ' » : absent de la table de correspondance, rien à envoyer.');
    done(calls);
    return;
  }
  withTcf((tcf) => done(calls.concat(conversionTasks(ids, consent, domain, conversionType, tcf))));
};

// Appels gardés en attente du choix de consentement (même page). Au choix, ils partent avec 1 ou 0,
// avant ceux de l'événement en cours ; la balise doit donc aussi se déclencher au moment du choix.
const settle = (consent, calls) => {
  const waiting = templateStorage.getItem('pending') || [];
  if (consent === undefined) {
    templateStorage.setItem('pending', waiting.concat(calls));
    if (calls.length > 0) {
      log('consentement pas encore choisi : ' + calls.length + ' appel(s) mis en attente, aucun envoyé.');
    }
    data.gtmOnSuccess();
    return;
  }
  if (waiting.length > 0) {
    templateStorage.removeItem('pending');
    log('consentement choisi (' + consent + ') : ' + waiting.length + ' appel(s) en attente envoyé(s).');
  }
  runCalls(waiting.concat(calls).map((call) => ({kind: call.kind, url: call.url.split(CONSENT_SLOT).join(consent)})));
};

const parsed = parseIds(data.merchantIds);
if (parsed.invalid !== null) {
  log('identifiant annonceur invalide « ' + parsed.invalid + ' » : balise arrêtée, aucun appel. ' +
    'Attendu : 9 chiffres, séparés par des virgules s\'il y en a plusieurs.');
  data.gtmOnFailure();
} else {
  const consent = consentValue();
  const slot = consent === undefined ? CONSENT_SLOT : consent;
  const done = (calls) => settle(consent, calls);
  const eventType = pick(data.eventType, 'auto');
  const domain = trackingDomain();
  if (domain === null) {
    log('domaine de tracking invalide « ' + makeString(data.trackingDomain) + ' » : balise arrêtée. ' +
      'Attendu : un nom de domaine seul (partner.example.com), sans https:// ni chemin.');
    data.gtmOnFailure();
  } else if (eventType === 'auto') {
    autoTag(parsed.ids, slot, domain, done);
  } else if (eventType === 'analytics') {
    done(visitTasks(slot, domain));
  } else if (eventType === 'page') {
    done(containerTasks(parsed.ids, slot, domain, makeString(pick(data.pageType, 'generic'))));
  } else if (eventType === 'sale' || eventType === 'lead') {
    const type = eventType === 'sale' ? 'revenue' : 'lead';
    withTcf((tcf) => done(conversionTasks(parsed.ids, slot, domain, type, tcf)));
  } else {
    log('type de balise inconnu : ' + makeString(eventType));
    data.gtmOnFailure();
  }
}
