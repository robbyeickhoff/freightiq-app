import UsingTheMapContent from "@/components/help/UsingTheMapContent";
import { Stack } from "expo-router";

export default function UsingTheMapScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <UsingTheMapContent />
    </>
  );
}
