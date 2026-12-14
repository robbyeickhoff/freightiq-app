import { Stack } from "expo-router";
import React from "react";

import { useAppTheme } from "@/context/theme-context";

export default function ProfileLayout() {
  const { colors } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.background },
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: true,
        headerShown: false,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { fontWeight: "700" },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="home-base" options={{ headerShown: true, title: "Home Base" }} />
      <Stack.Screen name="settings" />
      <Stack.Screen name="driving-alerts" />
      <Stack.Screen
        name="refer-a-driver"
        options={{ headerShown: true, title: "Refer a Driver" }}
      />
      <Stack.Screen name="appearance" options={{ headerShown: true, title: "Appearance" }} />
      <Stack.Screen name="app-lock" />
      <Stack.Screen
        name="navigation-app"
        options={{ headerShown: true, title: "Navigation Preference" }}
      />
      <Stack.Screen name="help" />
      <Stack.Screen name="contact-support" />
      <Stack.Screen name="community-guidelines" />
      <Stack.Screen name="blocked-contributors" />
      <Stack.Screen name="recently-removed-stops" />
      <Stack.Screen name="report-content" />
      <Stack.Screen name="delete-account" />
      <Stack.Screen name="getting-started" />
      <Stack.Screen name="finding-stops" />
      <Stack.Screen name="build-a-route" />
      <Stack.Screen name="navigate-complete-stops" />
      <Stack.Screen name="understanding-stop-intel" />
      <Stack.Screen name="contributing-stop-intel" />
      <Stack.Screen name="using-the-map" />
      <Stack.Screen name="operations-board" />
      <Stack.Screen name="privacy-app-lock" />
    </Stack>
  );
}
