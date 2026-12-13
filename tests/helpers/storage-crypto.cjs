// Use Expo's real AES-GCM implementation and emulate the native input check
// observed on the Pixel. The WebCrypto implementation alone accepts both.
function storageCrypto(compile, platform) {
  const aes = name => compile("node_modules/expo-crypto/src/aes/" + name + ".ts");
  const deps = {
    expo: { NativeModule: class {}, registerWebModule: Module => new Module() },
    "expo-modules-core": { CodedError: Error },
    "./aes.types": aes("aes.types")({}),
    "./web-utils": aes("web-utils")({}),
  };
  const crypto = aes("index")({ ...deps, "./ExpoCryptoAES": aes("ExpoCryptoAES.web")(deps) });
  if (platform === "android") {
    const fromCombined = crypto.AESSealedData.fromCombined;
    crypto.AESSealedData.fromCombined = (value, config) => {
      if (typeof value === "string") throw new TypeError("Android requires bytes");
      return fromCombined(value, config);
    };
  }
  const sealedData = compile("utils/sealed-data-v1.ts")({
    "expo-crypto": crypto,
    "react-native": { Platform: { OS: platform } },
  });
  return { "expo-crypto": crypto, "./sealed-data-v1": sealedData };
}

module.exports = { storageCrypto };
