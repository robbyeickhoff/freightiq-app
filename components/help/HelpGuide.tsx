import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { router } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useHelpGuideStyles } from "@/components/help/use-help-guide-styles";
import { AppIcon } from "@/components/ui/app-icon";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { Borders, Radius, Spacing } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";

type HelpGuideProps = {
  title: string;
  intro: string;
  sections: readonly { id: string; title: string; body: ReactNode }[];
};

export function HelpGuide({ title, intro, sections }: HelpGuideProps) {
  const [expandedSection, setExpandedSection] = useState("");
  const styles = useHelpGuideStyles();
  const scroll = useRef<ScrollView>(null);
  const reveal = useDisclosureScroll((y, animated) => scroll.current?.scrollTo({ y, animated }));

  const { colors } = useAppTheme();

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <DestinationBackButton
        label="Back to Help Center"
        chevronColor={colors.accent}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/help"))}
      />
      <ScrollView
        ref={scroll}
        onLayout={reveal.onLayout}
        onScroll={reveal.onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={reveal.cancel}
        contentContainerStyle={styles.content}
      >
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
        <Text style={styles.helperText}>{intro}</Text>

        <View
          style={[
            layout.card,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          {sections.map(({ id, title, body }, index) => {
            const expanded = expandedSection === id;
            return (
              <View
                key={id}
                onLayout={(event) => reveal.layout(id, event)}
                style={index > 0 && [layout.divider, { borderTopColor: colors.border }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={title}
                  accessibilityState={{ expanded }}
                  onPress={() => {
                    reveal.toggle(id, expanded);
                    setExpandedSection(expanded ? "" : id);
                  }}
                  style={({ pressed }) => [
                    layout.row,
                    (expanded || pressed) && { backgroundColor: colors.accentMuted },
                  ]}
                >
                  <Text style={[styles.stepTitle, layout.title]}>{title}</Text>
                  <AppIcon
                    name="chevronRight"
                    size={24}
                    color={colors.accentStrong}
                    style={{ transform: [{ rotate: expanded ? "-90deg" : "90deg" }] }}
                  />
                </Pressable>
                {expanded && (
                  <View style={layout.answer}>
                    {typeof body === "string" ? <Text style={styles.step}>{body}</Text> : body}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const layout = StyleSheet.create({
  card: { borderWidth: Borders.thin, borderRadius: Radius.large, overflow: "hidden" },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  title: { flex: 1 },
  answer: { padding: Spacing.md },
});
