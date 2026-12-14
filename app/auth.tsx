import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  type TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppTextField } from "@/components/ui/app-text-field";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { signInScrollDelta } from "@/utils/sign-in-scroll";
import { friendlyAuthError } from "@/utils/auth-errors";
import {
  authenticateForAppLock,
  getAppLockCapability,
  setAppLockEnabled,
  type AppLockCapability,
} from "@/utils/app-lock";
import { supabase } from "@/utils/supabase";

export default function AuthScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [error, setError] = useState("");
  const [biometricCapability, setBiometricCapability] = useState<AppLockCapability | null>(null);
  const [useBiometrics, setUseBiometrics] = useState(false);

  useEffect(() => {
    void getAppLockCapability().then(setBiometricCapability);
  }, []);

  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const emailInput = useRef<TextInput>(null);
  const passwordInput = useRef<TextInput>(null);
  const biometricSwitch = useRef<Switch>(null);
  const reducedMotion = useReducedMotion();

  const revealSignIn = useCallback(() => {
    if (!Keyboard.isVisible()) return;
    const input = emailInput.current?.isFocused() ? emailInput.current : passwordInput.current;
    if (!input?.isFocused()) return;
    scroll.current?.getNativeScrollRef()?.measureInWindow((_, top, _width, height) => {
      input.measureInWindow((_x, inputY) => {
        biometricSwitch.current?.measureInWindow((_left, y, _w, size) => {
          if (!Keyboard.isVisible() || !input.isFocused() || !size) return;
          const delta = signInScrollDelta(height, inputY - top, y + size - top, Spacing.sm);
          if (Math.abs(delta) < 1) return;
          scroll.current?.scrollTo({ y: Math.max(0, offset.current + delta), animated: !reducedMotion });
        });
      });
    });
  }, [reducedMotion]);

  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidShow", revealSignIn);
    return () => subscription.remove();
  }, [revealSignIn]);

  function validateEmail(): string | null {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter your email.");
      return null;
    }
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return null;
    }
    return normalizedEmail;
  }

  async function signIn() {
    setHasAttemptedSubmit(true);
    const normalizedEmail = validateEmail();
    if (!normalizedEmail) return;
    if (!password) {
      setError("Enter your password.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      Keyboard.dismiss();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (signInError) {
        setError(friendlyAuthError(signInError));
        return;
      }

      if (useBiometrics && data.user) {
        const capability = biometricCapability ?? (await getAppLockCapability());
        if (!capability.available) {
          Alert.alert(
            "Signed in",
            `${capability.label} is not available on this device, so App Lock was not enabled.`,
          );
          return;
        }

        const authentication = await authenticateForAppLock(capability.label);
        if (authentication.success) {
          await setAppLockEnabled(data.user.id, true);
        } else {
          Alert.alert(
            "Signed in",
            `${capability.label} was not confirmed, so App Lock was not enabled. You can turn it on later in Profile settings.`,
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          ref={scroll}
          onLayout={revealSignIn}
          onScroll={(event) => { offset.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          contentContainerStyle={styles.container}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
        >
          <AppCard contentStyle={styles.card} surface="surface">
            <Text style={[styles.eyebrow, { color: colors.accentStrong }]}>FreightIQ account</Text>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Welcome back
            </Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              Sign in to keep your driver intel connected to you.
            </Text>

            <AppTextField
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              ref={emailInput}
              onFocus={revealSignIn}
              label="Email"
              onChangeText={(value) => {
                setEmail(value);
                setError("");
                setHasAttemptedSubmit(false);
              }}
              placeholder="you@example.com"
              returnKeyType="next"
              textContentType="emailAddress"
              value={email}
            />

            <AppTextField
              autoCapitalize="none"
              autoComplete="current-password"
              ref={passwordInput}
              onFocus={revealSignIn}
              label="Password"
              onChangeText={(value) => {
                setPassword(value);
                setError("");
                setHasAttemptedSubmit(false);
              }}
              onSubmitEditing={() => void signIn()}
              returnKeyType="go"
              secureTextEntry={!showPassword}
              textContentType="password"
              trailingAction={{
                accessibilityLabel: showPassword ? "Hide password" : "Show password",
                icon: showPassword ? "passwordVisible" : "passwordHidden",
                onPress: () => setShowPassword((value) => !value),
              }}
              value={password}
            />

            {hasAttemptedSubmit && error ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.status, { color: colors.danger }]}
              >
                {error}
              </Text>
            ) : null}

            <AppButton
              loading={loading}
              onPress={() => void signIn()}
              size="compact"
              style={styles.actionButton}
              variant="primary"
            >
              Sign In
            </AppButton>

            <View style={styles.accountActions}>
              <View style={[styles.biometricRow, { borderColor: colors.border }]}>
                <View style={styles.biometricCopy}>
                  <Text style={[styles.biometricLabel, { color: colors.textPrimary }]}>
                    Use{" "}
                    {biometricCapability?.label ??
                      (Platform.OS === "ios" ? "Face ID" : "biometrics")}{" "}
                    after signing in
                  </Text>
                  <Text style={[styles.biometricHint, { color: colors.textSecondary }]}>
                    Unlock FreightIQ without entering your password again.
                  </Text>
                </View>
                <Switch
                  ref={biometricSwitch}
                  accessibilityLabel={`Use ${biometricCapability?.label ?? "biometrics"} after signing in`}
                  accessibilityState={{
                    checked: useBiometrics,
                    disabled: biometricCapability ? !biometricCapability.available : true,
                  }}
                  disabled={!biometricCapability?.available}
                  ios_backgroundColor={colors.border}
                  onValueChange={setUseBiometrics}
                  thumbColor={
                    Platform.OS === "android"
                      ? useBiometrics ? colors.textOnAccent : colors.textPrimary
                      : undefined
                  }
                  trackColor={{
                    false: Platform.OS === "android" ? colors.disabled : colors.border,
                    true: colors.accent,
                  }}
                  value={useBiometrics}
                />
              </View>
              <AppButton
                onPress={() => router.push("./forgot-password")}
                size="compact"
                variant="tertiary"
              >
                Forgot Password?
              </AppButton>
              <AppButton
                onPress={() => router.push("./create-account")}
                size="compact"
                style={[styles.actionButton, { borderColor: colors.accentStrong }]}
                variant="secondary"
              >
                Create Account
              </AppButton>
            </View>
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xl,
  },
  card: { padding: Spacing.lg, gap: Spacing.md },
  eyebrow: {
    ...Typography.operationalLabel,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  title: { ...Typography.screenTitle },
  body: { ...Typography.body },
  status: { ...Typography.supporting },
  actionButton: { alignSelf: "center", borderRadius: 24, maxWidth: "100%" },
  accountActions: { gap: Spacing.sm },
  biometricRow: {
    alignItems: "center",
    borderBottomWidth: 1,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: Spacing.md,
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
  },
  biometricCopy: { flex: 1, gap: Spacing.xs },
  biometricLabel: { ...Typography.buttonLabel },
  biometricHint: { ...Typography.supporting },
});
