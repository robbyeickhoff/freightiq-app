import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { available, groups, topics, type HelpTopic, type TopicId } from "./help-topics";

function ResourceLink({
  label,
  path,
  lesson = false,
}: {
  label: string;
  path: string;
  lesson?: boolean;
}) {
  const { colors } = useAppTheme();
  const url = "https://freightiqapp.com/" + path;
  async function open() {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Couldn’t open " + label, "Open " + url + " in your browser.");
    }
  }
  return (
    <AppButton
      variant="tertiary"
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint="Opens in your browser"
      onPress={open}
      style={styles.link}
    >
      {!lesson && (
        <AppIcon
          name={path === "demos" ? "demos" : "gettingStarted"}
          color={colors.accent}
          size={22}
        />
      )}
      <Text style={[styles.label, { color: colors.accentStrong }]}>{label}</Text>
      <MaterialIcons name="open-in-new" size={18} color={colors.accentStrong} accessible={false} />
    </AppButton>
  );
}

function Answer({ topic }: { topic: HelpTopic }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.answer}>
      {topic.steps.map(([heading, answer]) => (
        <View key={heading}>
          <Text style={[styles.step, { color: colors.textPrimary }]}>{heading}</Text>
          <Text selectable style={[Typography.body, { color: colors.textSecondary }]}>
            {answer}
          </Text>
        </View>
      ))}
      <View style={[styles.divider, { borderColor: colors.border }]}>
        {topic.lessons.map(([label, anchor]) => (
          <ResourceLink
            key={anchor}
            label={"Tutorial · " + label}
            path={"learn#" + anchor}
            lesson
          />
        ))}
      </View>
    </View>
  );
}

type GuideProps = {
  fromSettings?: boolean;
  // Standalone guide routes remain usable from existing links.
  topicId?: TopicId;
};

export function HelpGuide({ fromSettings = false, topicId }: GuideProps) {
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState<TopicId | null>(null);
  const scroll = useRef<ScrollView>(null);
  const reveal = useDisclosureScroll((y, animated) => scroll.current?.scrollTo({ y, animated }));
  const back = topicId ? "Help Center" : fromSettings ? "Settings" : "Welcome";
  const line = [styles.divider, { borderColor: colors.border }];
  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <DestinationBackButton
        label={"Back to " + back}
        onPress={() => {
          if (router.canGoBack()) router.back();
          else
            router.replace(
              topicId ? "/help" : fromSettings ? "/(tabs)/profile/settings" : "/welcome",
            );
        }}
      />
      <ScrollView
        ref={scroll}
        onLayout={reveal.onLayout}
        onScroll={reveal.onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={reveal.cancel}
        contentContainerStyle={styles.content}
      >
        <Text
          accessibilityRole="header"
          style={[Typography.screenTitle, { color: colors.textPrimary }]}
        >
          {topicId ? topics[topicId].title : "Help Center"}
        </Text>
        {topicId ? (
          <AppCard bordered={false} contentStyle={styles.card}>
            <Answer topic={topics[topicId]} />
          </AppCard>
        ) : (
          <>
            {groups.map((group) => (
              <View key={group.title}>
                <Text
                  accessibilityRole="header"
                  style={[styles.heading, { color: colors.textSecondary }]}
                >
                  {group.title}
                </Text>
                <AppCard bordered={false} clipContent contentStyle={styles.card}>
                  {group.ids.filter(available).map((id, index) => {
                    const topic = topics[id];
                    const open = expanded === id;
                    return (
                      <View
                        key={id}
                        style={index > 0 && line}
                        onLayout={(event) => reveal.layout(id, event)}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={topic.title}
                          accessibilityState={{ expanded: open }}
                          onPress={() => {
                            reveal.toggle(id, open);
                            setExpanded(open ? null : id);
                          }}
                          style={({ pressed }) => [
                            styles.row,
                            pressed && { backgroundColor: colors.accentMuted },
                          ]}
                        >
                          <AppIcon name={topic.icon} size={22} color={colors.accent} />
                          <Text
                            style={[
                              styles.label,
                              { color: open ? colors.accentStrong : colors.textPrimary },
                            ]}
                          >
                            {topic.title}
                          </Text>
                          <AppIcon
                            name="chevronRight"
                            size={20}
                            color={colors.textSecondary}
                            style={open && styles.open}
                          />
                        </Pressable>
                        {open && <Answer topic={topic} />}
                      </View>
                    );
                  })}
                </AppCard>
              </View>
            ))}
            <View>
              <Text
                accessibilityRole="header"
                style={[styles.heading, { color: colors.textSecondary }]}
              >
                Learn by Watching &amp; Doing
              </Text>
              <AppCard bordered={false} contentStyle={styles.card}>
                <ResourceLink label="Practice & Learn" path="learn" />
                <View style={line}>
                  <ResourceLink label="Watch FreightIQ Demos" path="demos" />
                </View>
              </AppCard>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  heading: {
    ...Typography.operationalLabel,
    marginLeft: Spacing.sm,
    marginBottom: Spacing.xs,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  card: { paddingHorizontal: Spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    minHeight: 56,
    paddingVertical: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  link: { minHeight: 56, paddingHorizontal: 0, paddingVertical: Spacing.sm, gap: Spacing.sm },
  label: { ...Typography.body, fontWeight: "600", flex: 1 },
  open: { transform: [{ rotate: "90deg" }] },
  answer: { paddingTop: Spacing.xs, paddingBottom: Spacing.xs, gap: Spacing.md },
  step: { ...Typography.body, fontWeight: "700", marginBottom: Spacing.xxs },
});
