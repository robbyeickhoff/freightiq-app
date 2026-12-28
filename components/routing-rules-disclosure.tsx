import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { AppButton } from "@/components/ui/app-button";
import type { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { AppIcon } from "@/components/ui/app-icon";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayStopName } from "@/utils/address-display";
import type { ConfirmedSequenceRule } from "@/utils/confirmed-sequence-rules";
import { deleteConfirmedSequenceRule, readConfirmedSequenceRules, setConfirmedSequenceRuleEnabled } from "@/utils/confirmed-sequence-rule-storage";

function ruleConditions(rule: ConfirmedSequenceRule) {
  if ("stopOrder" in rule) {
    const { approach, exit } = rule.stopOrder;
    const entry = approach ? "the same approach area" : "the start of the remaining route";
    const departure = exit ? "the same exit area" : "the end of the remaining route";
    return `Applies when these stops are between ${entry} and ${departure}.`;
  }
  if ("flow" in rule) return "Applies to routes through the same areas with the same approach and exit.";
  return "Applies when the route reaches these delivery areas from the same entry area.";
}

export function RoutingRulesDisclosure({ userId, loading = false, reveal }: {
  reveal: ReturnType<typeof useDisclosureScroll>;
  userId: string;
  loading?: boolean;
}) {
  const { colors } = useAppTheme();
  const text = { ...Typography.body, color: colors.textPrimary };
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rules, setRules] = useState<ConfirmedSequenceRule[]>([]);
  const [expandedId, setExpandedId] = useState<string>();
  const [ruleBusy, setRuleBusy] = useState(true);
  const [ruleError, setRuleError] = useState("");

  useEffect(() => {
    let current = true;
    readConfirmedSequenceRules(userId).then(values => {
      if (current) setRules(values);
    }).catch(() => {
      if (current) setRuleError("Couldn’t load your routing rules.");
    }).finally(() => {
      if (current) setRuleBusy(false);
    });
    return () => { current = false; };
  }, [userId]);

  async function editRules(change?: () => Promise<void>) {
    if (ruleBusy) return;

    setRuleBusy(true);
    setRuleError("");
    try {
      if (change) await change();
      const values = await readConfirmedSequenceRules(userId);
      setRules(values);
      setExpandedId(id => values.some(rule => rule.id === id) ? id : undefined);
    } catch {
      setRuleError(change ? "Couldn’t update your routing rules. Try again." : "Couldn’t load your routing rules.");
    } finally {
      setRuleBusy(false);
    }
  }

  const rulesLabel = rulesOpen ? "Hide My Routing Rules" : "My Routing Rules";
  return (
    <>
      <AppButton size="compact" variant="secondary"
        style={{ alignSelf: "center", borderColor: loading || ruleBusy ? colors.border : colors.accentStrong }}
        disabled={loading || ruleBusy}
        accessibilityState={{ expanded: rulesOpen }}
        onPress={() => {
          reveal.cancel();
          setExpandedId(undefined);
          setRulesOpen(!rulesOpen);
        }}>
        {!ruleError && !ruleBusy ? `${rulesLabel} (${rules.length})` : rulesLabel}
      </AppButton>
      {rulesOpen && ruleError ? (
        <View style={{ alignItems: "center", gap: Spacing.xs }}>
          <Text style={text} accessibilityLiveRegion="polite">{ruleError}</Text>
          <AppButton size="compact" variant="secondary" disabled={loading || ruleBusy}
            onPress={() => void editRules()}>Try Again</AppButton>
        </View>
      ) : null}
      {rulesOpen && !ruleError ? rules.length ? rules.map(rule => {
        const expanded = expandedId === rule.id;
        const names = rule.exampleOrder?.map(displayStopName);
        const title = rule.areaLabel || (names ? [names[0], names.at(-1)].join(" → ") : rule.text);
        const subtitle = rule.reasonLabel || (names ? rule.text : ruleConditions(rule));
        const key = "personal-rule-" + rule.id;
        return (
          <AppCard key={rule.id} onLayout={event => reveal.layout(key, event)} collapsable={false}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              disabled={loading || ruleBusy}
              onPress={() => {
                reveal.toggle(key, expanded);
                setExpandedId(expanded ? undefined : rule.id);
              }}
              style={{ padding: Spacing.sm, flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
              <View style={{ flex: 1, gap: Spacing.xs }}>
                <Text numberOfLines={2} style={{ ...text, fontWeight: "600" }}>{title}</Text>
                <Text numberOfLines={1} style={{ ...Typography.supporting, color: colors.textSecondary }}>{subtitle}</Text>
                <Text style={{ ...Typography.supporting, color: rule.enabled ? colors.success : colors.textSecondary }}>
                  {rule.enabled ? "Enabled" : "Disabled"}
                </Text>
              </View>
              <View style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}>
                <AppIcon name="chevronRight" size={18} color={colors.textSecondary} />
              </View>
            </Pressable>
            {expanded ? (
              <View style={{ padding: Spacing.sm, gap: Spacing.sm }}>
                {rule.exampleOrder ? (
                  <Text accessibilityRole="header" style={{ ...text, fontWeight: "600" }}>
                    {("stopOrder" in rule ? "" : "Example order · ") + rule.exampleOrder.map(displayStopName).join(" → ")}
                  </Text>
                ) : null}
                <Text style={text}>{rule.text}</Text>
                <Text style={{ ...text, color: colors.textSecondary }}>{ruleConditions(rule)}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                  <AppButton size="compact" variant="secondary" disabled={ruleBusy || loading}
                    onPress={() => void editRules(() => setConfirmedSequenceRuleEnabled(userId, rule.id, !rule.enabled))}>
                    {rule.enabled ? "Disable" : "Enable"}
                  </AppButton>
                  <AppButton size="compact" variant="secondary" disabled={ruleBusy || loading}
                    style={{ borderColor: ruleBusy || loading ? colors.border : colors.danger }}
                    textStyle={{ color: ruleBusy || loading ? colors.disabled : colors.danger }}
                    onPress={() => Alert.alert("Delete this rule?", "It will no longer affect your routes.", [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive",
                        onPress: () => void editRules(() => deleteConfirmedSequenceRule(userId, rule.id)) },
                    ])}>Delete</AppButton>
                </View>
              </View>
            ) : null}
          </AppCard>
        );
      }) : (
        <View style={{ alignItems: "center", gap: Spacing.xs, paddingHorizontal: Spacing.sm }}>
          <Text style={{ ...text, textAlign: "center" }} accessibilityLiveRegion="polite">
            {ruleBusy ? "Loading your routing rules…" : "You haven’t saved any routing rules yet."}
          </Text>
          {!ruleBusy ? (
            <Text style={{ ...text, color: colors.textSecondary, textAlign: "center" }}>
              You can save a rule after editing the order suggested by Smart Sequence.
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
}
