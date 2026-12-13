import { usePathname } from "expo-router";
import { useEffect, useState } from "react";

// Keep normal tab switches and stop previews warm. Once guidance covers the
// tabs, release their native maps until the owner returns to the foreground.
export function useMapSuspension(focused: boolean) {
  const guiding = usePathname() === "/active-navigation";
  const [suspended, setSuspended] = useState(false);
  useEffect(() => {
    if (focused) {
      setSuspended(false);
      return;
    }
    if (!guiding || suspended) return;
    // Let the navigation transition finish before removing the outgoing map.
    const timer = setTimeout(() => setSuspended(true), 500);
    return () => clearTimeout(timer);
  }, [focused, guiding, suspended]);
  return suspended && !focused;
}
