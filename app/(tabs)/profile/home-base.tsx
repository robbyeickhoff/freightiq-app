import { View } from "react-native";

import { HomeBaseForm } from "@/components/home-base-form";
import { SettingsDetail, SettingsHeading } from "@/components/ui/settings-detail";
import { Spacing } from "@/constants/theme";
import { useTodayRoute } from "@/context/todays-route-context";
import { useRouteLearningPilotAccess } from "@/utils/use-route-learning-pilot-access";

export default function HomeBaseScreen() {
  const { userId } = useTodayRoute();
  const canUseLearningPilot = useRouteLearningPilotAccess(userId);

  if (!__DEV__ && !canUseLearningPilot) return null;
  return (
    <SettingsDetail>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md }}>
        <SettingsHeading>Home Base</SettingsHeading>
      </View>
      <HomeBaseForm key={userId} userId={userId} showSummaryFirst />
    </SettingsDetail>
  );
}
