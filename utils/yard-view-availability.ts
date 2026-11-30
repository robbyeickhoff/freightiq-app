import Constants from "expo-constants";
import { Platform } from "react-native";
import FreightIQ3DYardViewModule from "@/modules/freightiq-3d-yard-view/src/FreightIQ3DYardViewModule";

export function supportsYardView3D(): boolean {
  const enabled = Platform.OS === "ios" ? Constants.expoConfig?.extra?.enable3DYardViewIOS :
    Platform.OS === "android" ? Constants.expoConfig?.extra?.enable3DYardViewAndroid : false;
  if (Platform.OS !== "ios" && Platform.OS !== "android") return false;
  const nativeConfigured = FreightIQ3DYardViewModule.is3DConfigured;
  return typeof nativeConfigured === "boolean" ? nativeConfigured : enabled === true;
}
