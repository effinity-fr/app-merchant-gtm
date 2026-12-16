// Banc d'essai local : imite les API du bac à sable GTM pour jouer tests.yaml sur code.js.
// Ne remplace pas les tests de l'éditeur de modèles GTM (à relancer là-bas).
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const dir = __dirname;
const code = fs.readFileSync(path.join(dir, 'code.js'), 'utf8');
const yaml = fs.readFileSync(path.join(dir, 'tests.yaml'), 'utf8').split('\n');

// Lecteur minimal du format de tests.yaml
const scenarios = [];
let setup = '';
for (let i = 0; i < yaml.length; i++) {
  const line = yaml[i];
  let m;
  if ((m = line.match(/^- name: (.*)$/))) {
    scenarios.push({name: m[1], code: ''});
  } else if (line === '  code: |-') {
    const body = [];
    while (i + 1 < yaml.length && (yaml[i + 1].startsWith('    ') || yaml[i + 1] === '')) body.push(yaml[++i].slice(4));
    scenarios[scenarios.length - 1].code = body.join('\n');
  } else if (line === 'setup: |-') {
    const body = [];
    while (i + 1 < yaml.length && (yaml[i + 1].startsWith('  ') || yaml[i + 1] === '')) body.push(yaml[++i].slice(2));
    setup = body.join('\n');
  }
}

const getType = (v) => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;

let failures = 0;
// Comme dans GTM, la mémoire du modèle (templateStorage) persiste d'un scénario à l'autre.
const store = {};
for (const sc of scenarios) {
  const calls = {};
  const record = (name) => { calls[name] = (calls[name] || 0) + 1; };
  const mocks = {};
  const logs = [];
  const defaults = {
    callInWindow: () => undefined,
    copyFromDataLayer: () => undefined,
    copyFromWindow: () => undefined,
    encodeUriComponent: encodeURIComponent,
    getType,
    getUrl: () => '',
    decodeUriComponent: decodeURIComponent,
    injectScript: () => undefined,
    isConsentGranted: () => true,
    JSON,
    logToConsole: (m) => logs.push(m),
    makeNumber: Number,
    makeString: String,
    Math,
    queryPermission: () => true,
    sendPixel: () => undefined,
    templateStorage: null,
  };
  defaults.templateStorage = {getItem: (k) => store[k], setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; }};
  const req = (name) => {
    if (!(name in defaults)) throw new Error('API non simulée : ' + name);
    if (name === 'templateStorage') return mocks.templateStorage || defaults.templateStorage;
    if (typeof defaults[name] !== 'function' || name === 'Math' || name === 'JSON') return defaults[name];
    return (...args) => { record(name); return (mocks[name] || defaults[name])(...args); };
  };
  const mock = (name, fn) => { mocks[name] = fn; };
  const assertApi = (name) => ({
    wasCalled: () => assert.ok(calls[name] > 0, name + ' aurait dû être appelé'),
    wasNotCalled: () => assert.ok(!calls[name], name + ' n\'aurait pas dû être appelé'),
  });
  const assertThat = (actual) => ({
    isEqualTo: (expected) => assert.deepStrictEqual(actual, expected),
    isGreaterThan: (n) => assert.ok(actual > n, actual + ' devrait être > ' + n),
  });
  const runCode = (data) => {
    const d = Object.assign({}, data, {
      gtmOnSuccess: () => record('gtmOnSuccess'),
      gtmOnFailure: () => record('gtmOnFailure'),
    });
    new Function('require', 'data', code)(req, d);
  };
  try {
    new Function('mock', 'mockObject', 'assertApi', 'assertThat', 'runCode', 'fail',
      setup + '\n' + sc.code)(mock, mock, assertApi, assertThat, runCode, (m) => { throw new Error(m); });
    console.log('ok   ' + sc.name);
  } catch (e) {
    failures++;
    console.log('ÉCHEC ' + sc.name + '\n     ' + e.message.split('\n').join('\n     ') + '\n     journal : ' + logs.join(' | '));
  }
}
console.log(scenarios.length - failures + '/' + scenarios.length + ' scénarios réussis');
process.exit(failures ? 1 : 0);
