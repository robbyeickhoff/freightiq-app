import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

export const STOP_MARKER_ANCHOR = { x: 0.5, y: 46 / 48 };

// A familiar pin whose tip identifies the exact stop coordinate.
export function StopMapMarker({ color = "#15803d", small = false }: { color?: string; small?: boolean }) {
  return <View collapsable={false} style={{ width: small ? 20 : 36, height: small ? 27 : 48 }}>
    <Svg width="100%" height="100%" viewBox="0 0 36 48">
      <Path d="M18 46C15 41 2 28 2 18a16 16 0 1 1 32 0c0 10-13 23-16 28Z" fill={color} stroke="#111827" strokeWidth={2} />
      <Path d="M18 42C14 36 5 26 5 18a13 13 0 1 1 26 0c0 8-9 18-13 24Z" fill={color} stroke="white" strokeWidth={2} />
      <Circle cx={18} cy={18} r={5} fill="white" />
    </Svg>
  </View>;
}
// Shared approved Delivery Zone symbol.
export function DeliveryZoneMapMarker({ small = false }: { small?: boolean }) {
  return <View collapsable={false} style={{ width: small ? 20 : 36, height: small ? 27 : 48 }}>
    <Svg width="100%" height="100%" viewBox="0 0 36 48">
      <Path d="M18 46C15 41 2 28 2 18a16 16 0 1 1 32 0c0 10-13 23-16 28Z" fill="#2563eb" stroke="#111827" strokeWidth={2} />
      <Path d="M18 42C14 36 5 26 5 18a13 13 0 1 1 26 0c0 8-9 18-13 24Z" fill="#2563eb" stroke="white" strokeWidth={2} />
      <Rect x={8} y={12} width={12} height={10} rx={1} fill="white" />
      <Path d="M21 15h4l4 5v4h-8Z" fill="white" />
      <Path d="M23 16.5h1.5l2.5 3h-4Z" fill="#2563eb" />
      <Path d="M8 24h20" stroke="white" strokeWidth={2} />
      <Circle cx={12} cy={24} r={3} fill="white" />
      <Circle cx={25} cy={24} r={3} fill="white" />
      <Circle cx={12} cy={24} r={1.5} fill="#2563eb" />
      <Circle cx={25} cy={24} r={1.5} fill="#2563eb" />
    </Svg>
  </View>;
}
