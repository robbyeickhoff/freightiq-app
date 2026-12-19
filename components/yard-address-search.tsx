import { TextInput } from "@/components/ui/text-input";
import { useEffect, useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import * as Location from "expo-location";

import { AppButton } from "@/components/ui/app-button";
import { displayRouteEndpointAddress } from "@/utils/address-display";
import { Spacing, Typography } from "@/constants/theme";
import { useTodayRoute } from "@/context/todays-route-context";
import { useAppTheme } from "@/context/theme-context";
import { searchYardAddresses, type YardLocation } from "@/utils/home-base-yard";

export function YardAddressSearch({ onSelect, initialSelection, label = "Search Home Base address", disabled = false }: {
  onSelect: (yard: YardLocation | null) => void;
  initialSelection?: YardLocation | null;
  disabled?: boolean;
  label?: string;
}) {
  const { colors } = useAppTheme();
  const { route } = useTodayRoute();
  const fallback = route.stops.find(stop => Number.isFinite(stop.lat) && Number.isFinite(stop.lng));
  const [nearby, setNearby] = useState<{ lat: number; lng: number }>();
  const lat = nearby?.lat ?? fallback?.lat;
  const lng = nearby?.lng ?? fallback?.lng;
  const [query, setQuery] = useState(initialSelection?.label ?? "");
  const [selected, setSelected] = useState(Boolean(initialSelection));
  const [results, setResults] = useState<YardLocation[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void Location.getForegroundPermissionsAsync().then(async ({ granted }) => {
      if (!granted) return;
      const position = await Location.getLastKnownPositionAsync({ maxAge: 60 * 60 * 1000 });
      if (active && position) setNearby({ lat: position.coords.latitude, lng: position.coords.longitude });
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (query.trim().length < 3 || selected) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setMessage("Searching…");
      const proximity = lat !== undefined && lng !== undefined ? { lat, lng } : undefined;
      void searchYardAddresses(query.trim(), controller.signal, { proximity }).then(matches => {
        if (controller.signal.aborted) return;
        setResults(matches);
        setMessage(matches.length ? "" : "No addresses found. Try adding the city or ZIP code.");
      }).catch(() => {
        if (!controller.signal.aborted) setMessage("Couldn’t search addresses. Check your connection.");
      });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, selected, lat, lng]);

  return (
    <View style={{ gap: Spacing.xs }}>
      {selected ? (
        <View style={{ gap: Spacing.xs, padding: Spacing.sm, borderWidth: 1,
          borderColor: colors.border, borderRadius: 10, backgroundColor: colors.surfaceElevated }}>
          <Text style={{ ...Typography.supporting, color: colors.textPrimary }}>
            {displayRouteEndpointAddress(query)}
          </Text>
          <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start" }}
            disabled={disabled} onPress={() => {
              setSelected(false);
              setQuery("");
              onSelect(null);
            }}>
            Change Address
          </AppButton>
        </View>
      ) : <TextInput accessibilityLabel={label} value={query} editable={!disabled}
        placeholder={label} placeholderTextColor={colors.textSecondary}
        autoCorrect={false} returnKeyType="done" onSubmitEditing={Keyboard.dismiss}
        onChangeText={value => {
          setQuery(value);
          setResults([]);
          setMessage("");
          onSelect(null);
        }}
        style={{ ...Typography.supporting, color: colors.textPrimary, padding: Spacing.sm,
          borderWidth: 1, borderColor: colors.border, borderRadius: 10 }} />}
      {results.map(yard => (
        <Pressable key={`${yard.label}:${yard.lat}:${yard.lng}`} accessibilityRole="button"
          style={({ pressed }) => ({ padding: Spacing.sm, borderWidth: 1, borderColor: colors.border,
            borderRadius: 10, backgroundColor: pressed ? colors.accentMuted : colors.surfaceElevated })}
          disabled={disabled} onPress={() => {
            setSelected(true);
            setQuery(yard.label);
            setResults([]);
            setMessage("");
            Keyboard.dismiss();
            onSelect(yard);
          }}><Text style={{ ...Typography.supporting, color: colors.textPrimary }}>{displayRouteEndpointAddress(yard.label)}</Text></Pressable>
      ))}
      {message ? <Text accessibilityLiveRegion="polite" style={{ ...Typography.supporting, color: colors.textSecondary }}>{message}</Text> : null}
    </View>
  );
}
