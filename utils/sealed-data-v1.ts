import { AESSealedData } from "expo-crypto";
import { Platform } from "react-native";

// Expo Crypto 57 on Android requires bytes for fromCombined, but fromParts
// accepts Base64 natively. V1 stores the default 12-byte IV (exactly 16
// Base64 characters), then ciphertext and a 16-byte GCM tag. Split at that
// boundary so large manifest pages never need a decoded JS buffer.
export function sealedDataV1(combined: string): AESSealedData {
  if (Platform.OS !== "android") return AESSealedData.fromCombined(combined);
  const ivChars = 16;
  return AESSealedData.fromParts(combined.slice(0, ivChars), combined.slice(ivChars), 16);
}
