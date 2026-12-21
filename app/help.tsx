import { Stack } from "expo-router";
import { HelpGuide } from "@/components/help/HelpGuide";

export default function HelpScreen({ fromSettings = false }: { fromSettings?: boolean }) {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <HelpGuide fromSettings={fromSettings} />
    </>
  );
}
