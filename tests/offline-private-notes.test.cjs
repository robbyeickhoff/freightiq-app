const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const ts = require('typescript');

const compiled = ts.transpileModule(fs.readFileSync('utils/offline-private-notes.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup() {
  const { subtle } = webcrypto;
  const settings = { allowUnlock: true, prompts: 0 };
  const copy = new Map();
  const keys = new Map();
  const storage = {
    getItem: async (id) => copy.get(id),
    setItem: async (id, value) => copy.set(id, value),
    removeItem: async (id) => copy.delete(id),
  };
  const secureStore = {
    isAvailableAsync: async () => true,
    canUseBiometricAuthentication: () => true,
    setItemAsync: async (id, value, options) => {
      assert.equal(options.requireAuthentication, true);
      keys.set(id, value);
    },
    deleteItemAsync: async (id) => keys.delete(id),
    getItemAsync: async (id, options) => {
      assert.equal(options.requireAuthentication, true);
      settings.prompts++;
      if (!settings.allowUnlock) throw Error('Unlock cancelled');
      return keys.get(id);
    },
  };
  const crypto = {
    AESEncryptionKey: {
      generate: async () => {
        const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
        return { key, encoded: async () => Buffer.from(await subtle.exportKey('raw', key)).toString('base64') };
      },
      import: async (value) => subtle.importKey('raw', Buffer.from(value, 'base64'), 'AES-GCM', false, ['decrypt']),
    },
    AESSealedData: { fromCombined: (value) => Buffer.from(value, 'base64') },
    aesEncryptAsync: async (bytes, { key }, { additionalData }) => {
      const iv = webcrypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, bytes);
      return { combined: async () => Buffer.concat([iv, Buffer.from(ciphertext)]).toString('base64') };
    },
    aesDecryptAsync: async (bytes, key, { additionalData }) => new Uint8Array(await subtle.decrypt({
      name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData,
    }, key, bytes.subarray(12))),
  };
  const modules = {
    '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
    'expo-secure-store': secureStore,
    'expo-crypto': crypto,
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (id) => modules[id], TextEncoder, TextDecoder });
  return { api: exports, copy, keys, settings };
}

const noOp = async () => {};
const note = { stop_id: 'dock', note: 'Private gate code 🔒 8271' };

test('only encrypted note data is persisted and the correct account must authenticate', async () => {
  const { api, copy, keys, settings } = setup();
  await api.replaceOfflinePrivateNotes('driver', async () => [note], noOp);
  assert.equal(copy.size, 1);
  assert.equal(keys.size, 1);
  assert.ok(![...copy.values(), ...keys.values()].some((value) => value.includes(note.note)));
  assert.equal(await api.unlockOfflinePrivateNote('someone-else', 'dock'), null);
  assert.equal(settings.prompts, 0);
  settings.allowUnlock = false;
  await assert.rejects(api.unlockOfflinePrivateNote('driver', 'dock'), /cancelled/);
  settings.allowUnlock = true;
  assert.equal(await api.unlockOfflinePrivateNote('driver', 'dock'), note.note);
});

test('note invalidation keeps other stops and sign-out removes ciphertext and key', async () => {
  const { api, copy, keys } = setup();
  await api.replaceOfflinePrivateNotes('driver', async () => [note, { stop_id: 'yard', note: 'Side gate' }], noOp);
  await api.invalidateOfflinePrivateNote('driver', 'dock');
  assert.equal(await api.unlockOfflinePrivateNote('driver', 'dock'), null);
  assert.equal(await api.unlockOfflinePrivateNote('driver', 'yard'), 'Side gate');
  await api.clearOfflinePrivateNotesForOtherAccount(null);
  assert.equal(await api.unlockOfflinePrivateNote('driver', 'yard'), null);
  assert.equal(copy.size + keys.size, 0);
});

test('download removal cancels a pending refresh before it can save a copy', async () => {
  const { api, copy, keys } = setup();
  let finish;
  let didStart;
  const started = new Promise((resolve) => { didStart = resolve; });
  const pending = api.replaceOfflinePrivateNotes('driver', () => new Promise((resolve) => {
    finish = resolve;
    didStart();
  }), noOp);
  await Promise.race([started, pending]);
  const removal = api.clearOfflinePrivateNotes();
  finish([note]);
  await assert.rejects(pending, /cancelled/);
  await removal;
  assert.equal(copy.size + keys.size, 0);
});
