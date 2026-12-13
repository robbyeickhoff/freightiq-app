const fs = require("node:fs");
const { Buffer } = require("node:buffer");
const ts = require("typescript");
const assert = require("node:assert/strict");

function compile(path) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const script = new Function("exports", "require", "__DEV__", outputText);
  return modules => {
    const out = {};
    script(out, id => {
      assert.ok(id in modules, id);
      return modules[id];
    }, true);
    return out;
  };
}

const { storageCrypto } = require("./storage-crypto.cjs");
const encryption = compile("utils/manifest-encryption.ts");
const storage = compile("utils/manifest-storage.ts");

function phone(modules) {
  const keys = new Map();
  const secure = {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 12,
    getItemAsync: async k => keys.get(k) ?? null,
    setItemAsync: async (k, v, options) => {
      assert.equal(options.keychainAccessible, 12);
      assert.equal(options.requireAuthentication, false);
      assert.equal(Buffer.from(v, "base64").length, 32);
      assert.ok(k.startsWith("freightiq.manifest.v1."));
      keys.set(k, v);
    },
    deleteItemAsync: async k => { keys.delete(k); },
  };
  const restart = (platform = "ios") => storage({
    "./manifest-intake": { MANIFEST_MAX_PHOTOS: 8 },
    "./manifest-encryption": encryption({ ...storageCrypto(compile, platform), "expo-secure-store": secure }),
    ...modules,
  });
  return { keys, secure, restart, out: restart() };
}
module.exports = { phone, compile };
