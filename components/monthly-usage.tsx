import { useEffect, useState } from "react";
import { AppState, Text } from "react-native";
import { Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { remainingAllowance } from "@/utils/mobile-allowance";

export function MonthlyUsage({ userId, feature, identity, refreshKey }: {
  userId: string;
  feature: "manifest" | "sequence";
  identity: string;
  refreshKey: string;
}) {
  const { colors } = useAppTheme();
  const [display, setDisplay] = useState<{ scope: string; label: string }>();
  const scope = JSON.stringify([userId, feature, identity, refreshKey]);

  useEffect(() => {
    let request: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    function stop() {
      request?.abort();
      clearTimeout(timer);
    }
    async function refresh() {
      stop();
      setDisplay(undefined);
      request = new AbortController();
      const { signal } = request;
      const usage = await remainingAllowance(userId, feature, identity, signal).catch(() => null);
      if (signal.aborted || !usage) return;
      const unit = feature === "manifest" ? "imports" : "routes";
      const note = usage.included && feature === "sequence" ? " Reruns of this route are included." : "";
      setDisplay({ scope, label: `${usage.remaining} of ${usage.total} free ${unit} left this month.${note}` });
      // Bound long timers to fit native limits. The server determines the Denver reset.
      timer = setTimeout(refresh, Math.min(usage.resetSeconds, 86400) * 1000);
    }
    void refresh();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
      else stop();
    });
    return () => { listener.remove(); stop(); };
  }, [userId, feature, identity, scope]);

  if (display?.scope !== scope) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={{ ...Typography.supporting, color: colors.textSecondary }}>
      {display.label}
    </Text>
  );
}
