import { View } from "react-native";

import { HomeBaseForm } from "@/components/home-base-form";
import { SettingsDetail, SettingsHeading } from "@/components/ui/settings-detail";
import { Spacing } from "@/constants/theme";
import { useTodayRoute } from "@/context/todays-route-context";

export default function HomeBaseScreen() {
  const { userId } = useTodayRoute();

  if (!userId) return null;
  return (
    <SettingsDetail>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md }}>
        <SettingsHeading>Home Base</SettingsHeading>
      </View>
      <HomeBaseForm key={userId} userId={userId} showSummaryFirst />
    </SettingsDetail>
  );
}
