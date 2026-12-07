import { SafeAreaView } from "react-native-safe-area-context";

import { HomeBaseForm } from "@/components/home-base-form";
import { useAppTheme } from "@/context/theme-context";
import { useTodayRoute } from "@/context/todays-route-context";
import { useRouteLearningPilotAccess } from "@/utils/use-route-learning-pilot-access";

export default function HomeBaseScreen() {
  const { colors } = useAppTheme();
  const { userId } = useTodayRoute();
  const canUseLearningPilot = useRouteLearningPilotAccess(userId);

  if (!__DEV__ && !canUseLearningPilot) return null;
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <HomeBaseForm userId={userId} />
    </SafeAreaView>
  );
}
