import AsyncStorage from "@react-native-async-storage/async-storage";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { Stack, usePathname, useRouter } from "expo-router";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, DeviceEventEmitter, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";

import { StopSyncStatus } from "@/components/stop-sync-status";
import { migrateStopIntel } from "@/utils/stop-intel-storage";
import { AppLockGate } from "@/components/app-lock-gate";
import {
  NavigationPreferenceProvider,
  useNavigationPreference,
} from "@/context/navigation-preference-context";
import { AppThemeProvider, useAppTheme } from "@/context/theme-context";
import { TodayRouteProvider } from "@/context/todays-route-context";
import { clearInvalidStoredSession, isInvalidStoredSessionError } from "@/utils/auth-session";
import {
  DEFAULT_APP_LOCK_BACKGROUND_TIMEOUT_MS,
  getAppLockBackgroundTimeout,
  getAppLockEnabled,
  subscribeToAppLockBackgroundTimeout,
  subscribeToAppLockPreference,
  type AppLockBackgroundTimeout,
} from "@/utils/app-lock";
import { supabase } from "@/utils/supabase";
import { clearOfflinePrivateNotes, clearOfflinePrivateNotesForOtherAccount } from "@/utils/offline-private-notes";
import {
  installDevDrivingAlertCleanup,
  drivingAlertStatus,
  readDrivingAlerts,
  refreshDrivingSnapshot,
  selectedDrivingCondition,
  stopPriorDrivingAccount,
} from "@/utils/operations-driving-alerts";
import "@/utils/operations-driving-alert-task";

Notifications.setNotificationHandler({
  handleNotification: async (notification) => ({
    shouldShowBanner:
      notification.request.content.data?.drivingAlertsEnded === true ||
      (notification.request.content.data?.drivingAlert === true &&
        notification.request.content.data?.conditionId !== selectedDrivingCondition()),
    shouldShowList: true,
    shouldPlaySound:
      notification.request.content.data?.drivingAlert === true &&
      notification.request.content.data?.conditionId !== selectedDrivingCondition(),
    shouldSetBadge: false,
  }),
});

const completedProfileKey = (userId: string) => `freightiq:verified-profile:v1:${userId}`;

const ONBOARDING_SEEN_KEY = "freightiq:onboarding-seen:v1";

export const unstable_settings = {
  anchor: "(tabs)",
};

function HomeArrivalNotice() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = DeviceEventEmitter.addListener("freightiq:arrived-home", () => {
      clearTimeout(timer);
      setVisible(true);
      timer = setTimeout(() => setVisible(false), 3000);
    });
    return () => { listener.remove(); clearTimeout(timer); };
  }, []);
  return visible ? (
    <View pointerEvents="none" style={{ position: "absolute", alignSelf: "center", top: top + 82, maxWidth: "92%",
      backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
      borderRadius: 28, paddingHorizontal: 24, paddingVertical: 14 }}>
      <Text accessibilityRole="alert" style={{ color: colors.textPrimary, fontSize: 16, fontWeight: "600", textAlign: "center" }}>Arrived at Home Base</Text>
    </View>
  ) : null;
}

function RootNavigator() {
  const pathname = usePathname();
  const startupPathnameRef = useRef(pathname);
  const router = useRouter();
  const { colorScheme, colors, isReady: isThemeReady } = useAppTheme();
  const { isReady: isNavigationPreferenceReady } = useNavigationPreference();
  const [initialRouteName, setInitialRouteName] = useState<string | null>(null);
  const [initialAndroidReferralCode, setInitialAndroidReferralCode] = useState<string | null>(null);
  const [startupRouteApplied, setStartupRouteApplied] = useState(false);
  const [startupRouteRequested, setStartupRouteRequested] = useState(false);
  const [appLockUserId, setAppLockUserId] = useState<string | null>(null);
  const [isAppLockEnabled, setIsAppLockEnabled] = useState(false);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [isAppContentCovered, setIsAppContentCovered] = useState(false);
  const [pendingAlert, setPendingAlert] = useState<{ conditionId?: string } | null>(null);
  const offlineStartupUserIdRef = useRef<string | null>(null);
  const appLockUserIdRef = useRef<string | null>(null);
  const isAppLockEnabledRef = useRef(false);
  const appLockBackgroundTimeoutRef = useRef<AppLockBackgroundTimeout>(
    DEFAULT_APP_LOCK_BACKGROUND_TIMEOUT_MS,
  );
  const backgroundStartedAtRef = useRef<number | null>(null);
  const navigationTheme = useMemo(() => {
    const baseTheme = colorScheme === "dark" ? DarkTheme : DefaultTheme;

    return {
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.textPrimary,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [colorScheme, colors]);

  const routeSignedInUser = useCallback(
    async (userId: string, replace = true): Promise<"(tabs)" | "setup-profile"> => {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("username, tractor_type")
        .eq("id", userId)
        .maybeSingle();

      if (error) throw error;

      const hasCompleteProfile = Boolean(
        profile?.username?.trim() && profile?.tractor_type?.trim(),
      );
      const route = hasCompleteProfile ? "(tabs)" : "setup-profile";

      const profileKey = completedProfileKey(userId);
      const saveProfileStatus = hasCompleteProfile
        ? AsyncStorage.setItem(profileKey, "true")
        : AsyncStorage.removeItem(profileKey);
      await saveProfileStatus.catch(() => undefined);
      if (replace) {
        router.replace(route === "(tabs)" ? "/(tabs)/(map)" : "/setup-profile");
      }

      return route;
    },
    [router],
  );

  useEffect(() => {
    let mounted = true;

    async function resolveInitialRoute() {
      try {
        const [onboardingValue, sessionResult, initialUrl] = await Promise.all([
          AsyncStorage.getItem(ONBOARDING_SEEN_KEY),
          supabase.auth.getSession(),
          Platform.OS === "android" ? Linking.getInitialURL() : Promise.resolve(null),
        ]);

        if (!mounted) return;

        if (initialUrl) {
          const parsedInitialUrl = Linking.parse(initialUrl);
          const referralCodeParam = parsedInitialUrl.queryParams?.referral_code;
          const referralCode = Array.isArray(referralCodeParam)
            ? referralCodeParam[0]
            : referralCodeParam;

          const initialRoute = parsedInitialUrl.path ?? parsedInitialUrl.hostname;

          if (initialRoute === "create-account" && referralCode) {
            setInitialAndroidReferralCode(referralCode.trim().toUpperCase().slice(0, 6));
          }
        }

        if (sessionResult.error) {
          if (isInvalidStoredSessionError(sessionResult.error)) {
            await clearInvalidStoredSession();
            void clearOfflinePrivateNotesForOtherAccount(null).catch(() => {});
            await stopPriorDrivingAccount(null);
            if (mounted) {
              setInitialRouteName(onboardingValue === "true" ? "auth" : "onboarding");
            }
            return;
          }

          throw sessionResult.error;
        }

        if (!sessionResult.data.session) {
          void clearOfflinePrivateNotesForOtherAccount(null).catch(() => {});
          await stopPriorDrivingAccount(null);
          setInitialRouteName(onboardingValue === "true" ? "auth" : "onboarding");
          return;
        }

        const storedUserId = sessionResult.data.session.user.id;
        void clearOfflinePrivateNotesForOtherAccount(storedUserId).catch(() => {});
        const userResult = await supabase.auth.getUser();
        let signedInRoute: "(tabs)" | "setup-profile";
        let userId = storedUserId;
        if (isAuthRetryableFetchError(userResult.error) &&
            await AsyncStorage.getItem(completedProfileKey(storedUserId)) === "true") {
          offlineStartupUserIdRef.current = storedUserId;
          signedInRoute = "(tabs)";
        } else if (userResult.error || !userResult.data.user) {
          await stopPriorDrivingAccount(null);
          if (isInvalidStoredSessionError(userResult.error)) {
            await clearInvalidStoredSession();
            void clearOfflinePrivateNotesForOtherAccount(null).catch(() => {});
          }
          if (mounted) {
            setInitialRouteName(onboardingValue === "true" ? "auth" : "onboarding");
          }
          return;
        } else {
          userId = userResult.data.user.id;
          try {
            signedInRoute = await routeSignedInUser(userId, false);
          } catch (error) {
            // PostgREST uses an empty code for transport failures. Server errors
            // and incomplete profiles still go through normal account checks.
            if (!(error && typeof error === "object" && "code" in error && error.code === "") ||
                await AsyncStorage.getItem(completedProfileKey(userId)) !== "true") throw error;
            offlineStartupUserIdRef.current = userId;
            signedInRoute = "(tabs)";
          }
        }
        const [appLockEnabled, appLockBackgroundTimeout] = await Promise.all([
          getAppLockEnabled(userId),
          getAppLockBackgroundTimeout(userId),
        ]);
        if (mounted) {
          appLockUserIdRef.current = userId;
          isAppLockEnabledRef.current = appLockEnabled;
          appLockBackgroundTimeoutRef.current = appLockBackgroundTimeout;
          setAppLockUserId(userId);
          setIsAppLockEnabled(appLockEnabled);
          setIsAppLocked(appLockEnabled);
          setInitialRouteName(signedInRoute);
        }
      } catch {
        if (mounted) {
          setInitialRouteName("auth");
        }
      }
    }

    void resolveInitialRoute();

    return () => {
      mounted = false;
    };
  }, [routeSignedInUser]);

  useEffect(() => {
    return subscribeToAppLockPreference((userId, enabled) => {
      if (userId !== appLockUserIdRef.current) return;
      isAppLockEnabledRef.current = enabled;
      setIsAppLockEnabled(enabled);
      if (!enabled) setIsAppLocked(false);
    });
  }, []);

  useEffect(() => {
    return subscribeToAppLockBackgroundTimeout((userId, timeout) => {
      if (userId !== appLockUserIdRef.current) return;
      appLockBackgroundTimeoutRef.current = timeout;
    });
  }, []);

  useEffect(() => installDevDrivingAlertCleanup(), []);

  useEffect(() => {
    // Don't block startup. Interrupted upgrades retry on the next launch and on access.
    void migrateStopIntel().catch(() => {
      if (__DEV__) console.warn("Stop Intel storage upgrade incomplete. Will retry.");
    });
  }, []);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      if (notification.request.content.data?.drivingAlertsEnded !== true) return;
      void supabase.auth.getSession().then(({ data }) => {
        if (data.session) return drivingAlertStatus(data.session.user.id);
      }).catch(() => {});
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void supabase.auth.getSession().then(({ data }) => {
          if (data.session?.user.id)
            void readDrivingAlerts(data.session.user.id).then((state) => {
              if (state.session) void refreshDrivingSnapshot(data.session!.user.id, true);
            });
        });
        const backgroundStartedAt = backgroundStartedAtRef.current;
        backgroundStartedAtRef.current = null;
        const backgroundTimeout = appLockBackgroundTimeoutRef.current;
        if (
          backgroundStartedAt !== null &&
          isAppLockEnabledRef.current &&
          backgroundTimeout !== "restart-only" &&
          Date.now() - backgroundStartedAt >= backgroundTimeout
        ) {
          setIsAppLocked(true);
        }
        setIsAppContentCovered(false);
        return;
      }

      if (isAppLockEnabledRef.current) setIsAppContentCovered(true);
      if (backgroundStartedAtRef.current === null) {
        backgroundStartedAtRef.current = Date.now();
      }
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const accept = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      if (data?.drivingAlert !== true) return;
      setPendingAlert({
        conditionId: typeof data.conditionId === "string" ? data.conditionId : undefined,
      });
    };
    accept(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(accept);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (
      !pendingAlert ||
      !startupRouteApplied ||
      !initialRouteName ||
      pathname === "/auth" ||
      pathname === "/onboarding" ||
      pathname === "/setup-profile" ||
      isAppLocked ||
      isAppContentCovered
    )
      return;
    let current = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!current || !data.session?.user.id) return;
      const state = await readDrivingAlerts(data.session.user.id);
      if (!current) return;
      const alert = state.unread.find((item) => item.id === pendingAlert.conditionId);
      router.push(
        alert
          ? ({
              pathname: "/(tabs)/operations/map",
              params: { alertId: alert.id, area: alert.areaSlug },
            } as never)
          : ("/(tabs)/operations" as never),
      );
      Notifications.clearLastNotificationResponse();
      setPendingAlert(null);
    });
    return () => {
      current = false;
    };
  }, [
    pendingAlert,
    startupRouteApplied,
    initialRouteName,
    isAppLocked,
    isAppContentCovered,
    pathname,
    router,
  ]);

  useEffect(() => {
    if (!initialRouteName) return;

    if (
      initialAndroidReferralCode &&
      (initialRouteName === "auth" || initialRouteName === "onboarding")
    ) {
      router.replace({
        pathname: "/create-account",
        params: { referral_code: initialAndroidReferralCode },
      });
      setStartupRouteRequested(true);
      setStartupRouteApplied(true);
      return;
    }

    const preserveCreateAccountLink =
      startupPathnameRef.current === "/create-account" &&
      (initialRouteName === "auth" || initialRouteName === "onboarding");
    const preserveStopLink =
      startupPathnameRef.current === "/stop" && initialRouteName === "(tabs)";

    if (preserveCreateAccountLink || preserveStopLink) {
      setStartupRouteRequested(true);
      setStartupRouteApplied(true);
      return;
    }

    const targetPath =
      initialRouteName === "(tabs)"
        ? "/(tabs)/(map)"
        : initialRouteName === "setup-profile"
          ? "/setup-profile"
          : initialRouteName === "onboarding"
            ? "/onboarding"
            : "/auth";

    router.replace(targetPath);
    setStartupRouteRequested(true);
  }, [initialAndroidReferralCode, initialRouteName, router]);

  const startupRouteMatches = useMemo(() => {
    if (!initialRouteName || !startupRouteRequested) return false;

    if (initialRouteName === "(tabs)") return pathname === "/";
    if (initialRouteName === "setup-profile") return pathname === "/setup-profile";
    if (initialRouteName === "onboarding") return pathname === "/onboarding";
    return pathname === "/auth";
  }, [initialRouteName, pathname, startupRouteRequested]);

  useEffect(() => {
    if (startupRouteMatches) setStartupRouteApplied(true);
  }, [startupRouteMatches]);

  useEffect(() => {
    if (!initialRouteName) return;

    const { data: authSubscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        void clearOfflinePrivateNotesForOtherAccount(session.user.id).catch(() => {});
      }
      if (event === "SIGNED_OUT") {
        void clearOfflinePrivateNotes().catch(() => {});
        offlineStartupUserIdRef.current = null;
        void stopPriorDrivingAccount(null);
        appLockUserIdRef.current = null;
        isAppLockEnabledRef.current = false;
        appLockBackgroundTimeoutRef.current = DEFAULT_APP_LOCK_BACKGROUND_TIMEOUT_MS;
        setAppLockUserId(null);
        setIsAppLockEnabled(false);
        setIsAppLocked(false);
        setIsAppContentCovered(false);
        router.replace("/auth");
        return;
      }

      if (event === "SIGNED_IN" && session?.user.id === offlineStartupUserIdRef.current) return;

      if (
        (event === "SIGNED_IN" || event === "USER_UPDATED") &&
        session &&
        pathname !== "/update-password"
      ) {
        setTimeout(() => {
          void (async () => {
            const [enabled, backgroundTimeout] = await Promise.all([
              getAppLockEnabled(session.user.id),
              getAppLockBackgroundTimeout(session.user.id),
            ]);
            appLockUserIdRef.current = session.user.id;
            isAppLockEnabledRef.current = enabled;
            appLockBackgroundTimeoutRef.current = backgroundTimeout;
            setAppLockUserId(session.user.id);
            setIsAppLockEnabled(enabled);
            setIsAppLocked(false);
            void stopPriorDrivingAccount(session.user.id);
            await routeSignedInUser(session.user.id);
          })().catch(() => router.replace("/auth"));
        }, 0);
      }
    });

    return () => {
      authSubscription.subscription.unsubscribe();
    };
  }, [initialRouteName, pathname, routeSignedInUser, router]);

  if (!initialRouteName || !isThemeReady || !isNavigationPreferenceReady) {
    return null;
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
      <Stack
        initialRouteName={initialRouteName}
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: "minimal",
          headerShadowVisible: true,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.textPrimary,
          headerTitleStyle: { fontWeight: "700" },
        }}
      >
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="setup-profile" options={{ headerShown: false }} />
        <Stack.Screen name="tractor-type" options={{ headerShown: false }} />
        <Stack.Screen name="report-stop-content" options={{ headerShown: false }} />
        <Stack.Screen name="import-manifest" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="create-account" options={{ headerShown: false }} />
        <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
        <Stack.Screen name="update-password" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="active-navigation" dangerouslySingular options={{ headerShown: false }} />
        <Stack.Screen name="navigation-operations" options={{ presentation: "transparentModal", headerShown: false }} />
        <Stack.Screen name="yard-view-3d" options={({ route }) => ({
          headerShown: false,
          presentation: (route.params as { fromGuidance?: string } | undefined)?.fromGuidance === "1"
            ? "transparentModal"
            : "card",
        })} />
        <Stack.Screen name="modal" options={{ presentation: "modal", title: "Modal" }} />
      </Stack>
      <StatusBar animated style={colorScheme === "dark" ? "light" : "dark"} />
      {!startupRouteApplied ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
        />
      ) : null}
      {isAppLockEnabled && isAppContentCovered && !isAppLocked ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.privacyCover, { backgroundColor: colors.background }]}
        />
      ) : null}
      {isAppLockEnabled && isAppLocked && appLockUserId ? (
        <AppLockGate onUnlock={() => setIsAppLocked(false)} userId={appLockUserId} />
      ) : null}
      </View>
      {startupRouteApplied && !isAppContentCovered && !isAppLocked ? <><StopSyncStatus /><HomeArrivalNotice /></> : null}
      </View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  privacyCover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
  },
});

export default function RootLayout() {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
      <AppThemeProvider>
        <NavigationPreferenceProvider>
          <TodayRouteProvider>
            <RootNavigator />
          </TodayRouteProvider>
        </NavigationPreferenceProvider>
      </AppThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
