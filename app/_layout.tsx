import { traceNavigation } from "@/utils/navigation-trace";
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
import { temporaryServerStatus } from "@/utils/offline-session";
import { readProtectedDriverId, startupRecovery, supabase } from "@/utils/supabase";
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

function rejectedAccount(error: import("@supabase/supabase-js").AuthError | null) {
  return error && !isAuthRetryableFetchError(error) && (
    isInvalidStoredSessionError(error) || error.status === 401 || error.status === 403 ||
    error.code === "user_not_found" || error.code === "session_not_found"
  );
}

function profileAccessDenied(error: unknown) {
  return !!error && typeof error === "object" && "status" in error &&
    (error.status === 401 || error.status === 403);
}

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
  useEffect(() => {
    traceNavigation("startup");
    const state = AppState.addEventListener("change", value => {
      if (value === "active") traceNavigation("foreground");
      else if (value === "inactive" || value === "background") traceNavigation(value);
    });
    const warning = AppState.addEventListener("memoryWarning", () => traceNavigation("memory-warning"));
    return () => { state.remove(); warning.remove(); };
  }, []);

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
  const authRevision = useRef(0);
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
    async (userId: string): Promise<"(tabs)" | "setup-profile"> => {
      const { data: profile, error, status } = await supabase
        .from("profiles")
        .select("username, tractor_type")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        if (status === 401 || status === 403)
          await AsyncStorage.removeItem(completedProfileKey(userId)).catch(() => {});
        throw Object.assign(error, { status });
      }

      const hasCompleteProfile = Boolean(
        profile?.username?.trim() && profile?.tractor_type?.trim(),
      );
      const route = hasCompleteProfile ? "(tabs)" : "setup-profile";

      const profileKey = completedProfileKey(userId);
      const saveProfileStatus = hasCompleteProfile
        ? AsyncStorage.setItem(profileKey, "true")
        : AsyncStorage.removeItem(profileKey);
      await saveProfileStatus.catch(() => undefined);

      return route;
    },
    [],
  );

  useEffect(() => {
    let mounted = true;

    async function resolveInitialRoute() {
      try {
        // Share one budget across all three network reads. Local storage and
        // App Lock must still complete, regardless of connection speed.
        const deadline = Date.now() + 3000;
        const [onboardingValue, sessionResult, initialUrl] = await Promise.all([
          AsyncStorage.getItem(ONBOARDING_SEEN_KEY),
          startupRecovery.withinDeadline(startupRecovery.wait(supabase.auth.getSession()), deadline),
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

        const renewalOffline = !sessionResult || isAuthRetryableFetchError(sessionResult.error);
        if (sessionResult?.error && !renewalOffline) {
          if (!isInvalidStoredSessionError(sessionResult.error)) throw sessionResult.error;
          await clearInvalidStoredSession();
        }

        const userId = renewalOffline
          ? await readProtectedDriverId()
          : sessionResult?.data.session?.user.id;
        if (!userId) {
          if (!renewalOffline) {
            void clearOfflinePrivateNotesForOtherAccount(null).catch(() => {});
            await stopPriorDrivingAccount(null);
          }
          if (mounted) setInitialRouteName(onboardingValue === "true" ? "auth" : "onboarding");
          return;
        }

        const userRequest = renewalOffline ? null : supabase.auth.getUser();
        const verification = userRequest
          ? await startupRecovery.withinDeadline(userRequest, deadline)
          : null;
        if (!mounted) return;
        let pendingProfile: ReturnType<typeof routeSignedInUser> | null = null;
        let offline = !verification || isAuthRetryableFetchError(verification.error) ||
          (temporaryServerStatus(verification.error?.status) && !rejectedAccount(verification.error));
        let signedInRoute: "(tabs)" | "setup-profile" = "(tabs)";
        if (verification && !offline) {
          if (verification.error || verification.data.user?.id !== userId) {
            if (rejectedAccount(verification.error)) {
              await AsyncStorage.removeItem(completedProfileKey(userId)).catch(() => {});
              await clearInvalidStoredSession();
              void clearOfflinePrivateNotesForOtherAccount(null).catch(() => {});
            }
            await stopPriorDrivingAccount(null);
            if (mounted) setInitialRouteName(onboardingValue === "true" ? "auth" : "onboarding");
            return;
          }
          try {
            const profileRequest = routeSignedInUser(userId);
            const profileRoute = await startupRecovery.withinDeadline(profileRequest, deadline);
            if (profileRoute) signedInRoute = profileRoute;
            else {
              offline = true;
              pendingProfile = profileRequest;
            }
          } catch (error) {
            // An empty PostgREST code alone cannot establish a transport failure.
            if (!error || typeof error !== "object") throw error;
            const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
            const transport = !status && "code" in error && error.code === "";
            if (!transport && !temporaryServerStatus(status)) throw error;
            offline = true;
          }
        }
        if (offline && (await AsyncStorage.getItem(completedProfileKey(userId)) !== "true"
            || await readProtectedDriverId() !== userId)) {
          if (mounted) setInitialRouteName("auth");
          return;
        }
        const [appLockEnabled, appLockBackgroundTimeout] = await Promise.all([
          getAppLockEnabled(userId),
          getAppLockBackgroundTimeout(userId),
        ]);
        if (mounted) {
          if (offline && !startupRecovery.restore(userId)) {
            setInitialRouteName("auth");
            return;
          }
          offlineStartupUserIdRef.current = offline ? userId : null;
          void clearOfflinePrivateNotesForOtherAccount(userId).catch(() => {});
          appLockUserIdRef.current = userId;
          isAppLockEnabledRef.current = appLockEnabled;
          appLockBackgroundTimeoutRef.current = appLockBackgroundTimeout;
          setAppLockUserId(userId);
          setIsAppLockEnabled(appLockEnabled);
          setIsAppLocked(appLockEnabled);
          setInitialRouteName(signedInRoute);

          // A late refusal still ends local access. Never let an earlier
          // request redirect a different login or undo a newer recheck.
          if (offline && ((userRequest && !verification) || pendingProfile)) {
            const revision = authRevision.current;
            const stillWaiting = () => mounted && revision === authRevision.current &&
              offlineStartupUserIdRef.current === userId && startupRecovery.allowsLocalOwner(userId);
            if (userRequest && !verification) {
              void userRequest.then(async ({ data, error }) => {
                if (!stillWaiting()) return;
                if (error ? !rejectedAccount(error) : data.user?.id === userId) return;
                offlineStartupUserIdRef.current = null;
                setInitialRouteName("auth");
                if (rejectedAccount(error)) {
                  void AsyncStorage.removeItem(completedProfileKey(userId)).catch(() => {});
                  await clearInvalidStoredSession();
                }
              }).catch(() => {});
            }
            if (pendingProfile) {
              void pendingProfile.then(route => {
                if (!stillWaiting()) return;
                offlineStartupUserIdRef.current = null;
                if (route === "setup-profile") setInitialRouteName(route);
              }).catch(error => {
                if (!stillWaiting() || !profileAccessDenied(error)) return;
                offlineStartupUserIdRef.current = null;
                setInitialRouteName("auth");
              });
            }
          }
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
      if (event === "SIGNED_OUT") traceNavigation("signed-out");
      if (event === "TOKEN_REFRESHED") traceNavigation("session-renewed");
      if (event === "SIGNED_IN" || event === "USER_UPDATED") traceNavigation("account-event");
      if (event === "SIGNED_IN" && session) {
        void clearOfflinePrivateNotesForOtherAccount(session.user.id).catch(() => {});
      }
      if (event === "SIGNED_OUT") {
        authRevision.current++;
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

      if (
        (event === "SIGNED_IN" || event === "USER_UPDATED") &&
        session &&
        pathname !== "/update-password"
      ) {
        // A renewal or account edit for the active driver is not a new login.
        // Keep guidance, App Lock and any pending offline verification intact.
        if (pathname !== "/auth" && session.user.id === appLockUserIdRef.current) return;

        const revision = ++authRevision.current;
        offlineStartupUserIdRef.current = null;
        setTimeout(() => {
          void (async () => {
            const [enabled, backgroundTimeout] = await Promise.all([
              getAppLockEnabled(session.user.id),
              getAppLockBackgroundTimeout(session.user.id),
            ]);
            if (revision !== authRevision.current) return;
            appLockUserIdRef.current = session.user.id;
            isAppLockEnabledRef.current = enabled;
            appLockBackgroundTimeoutRef.current = backgroundTimeout;
            setAppLockUserId(session.user.id);
            setIsAppLockEnabled(enabled);
            setIsAppLocked(false);
            void stopPriorDrivingAccount(session.user.id);
            const route = await routeSignedInUser(session.user.id);
            if (revision === authRevision.current)
              router.replace(route === "(tabs)" ? "/(tabs)/(map)" : "/setup-profile");
          })().catch(() => {
            if (revision === authRevision.current) router.replace("/auth");
          });
        }, 0);
      }
    });

    return () => {
      authSubscription.subscription.unsubscribe();
    };
  }, [initialRouteName, pathname, routeSignedInUser, router]);

  useEffect(() => {
    const id = offlineStartupUserIdRef.current;
    if (!id || id !== appLockUserId) return;
    let disposed = false;
    let busy = false;
    const current = () => !disposed && offlineStartupUserIdRef.current === id;
    const recheck = async () => {
      if (!current() || busy || AppState.currentState !== "active") return;
      busy = true;
      try {
        const { data, error } = await supabase.auth.getUser();
        if (!current() || isAuthRetryableFetchError(error)) return;
        if (error) {
          if (rejectedAccount(error)) {
            offlineStartupUserIdRef.current = null;
            void AsyncStorage.removeItem(completedProfileKey(id)).catch(() => {});
            router.replace("/auth");
            await clearInvalidStoredSession();
          }
          return;
        }
        if (data.user?.id !== id) return;
        const route = await routeSignedInUser(id);
        if (!current()) return;
        offlineStartupUserIdRef.current = null;
        if (route === "setup-profile") router.replace("/setup-profile");
      } catch (error) {
        if (current() && profileAccessDenied(error)) {
          offlineStartupUserIdRef.current = null;
          router.replace("/auth");
        }
        // Keep temporary failures pending for the next foreground check.
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void recheck(), 30_000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void recheck();
    });
    return () => {
      disposed = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [appLockUserId, routeSignedInUser, router]);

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
