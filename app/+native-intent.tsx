// Cold-launch Island links refer to a native session from a previous process.
// Enter normal startup instead of racing its cover with a navigation redirect.
let focusedNavigationScreens = 0;

export function preserveFocusedNavigation() {
  focusedNavigationScreens++;
  return () => { focusedNavigationScreens--; };
}

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  try {
    const url = new URL(path, "mfi://app");
    const navigationPath = url.hostname === "active-navigation"
      ? "/active-navigation" : url.pathname;
    if ((url.protocol === "mfi:" || url.protocol === "mfi-dev:") &&
        navigationPath === "/active-navigation" &&
        url.searchParams.get("fromLiveActivity") === "1") {
      if (initial) return "/";
      // iOS already foregrounds the app. Dispatching this bare URL again would
      // overwrite the destination parameters on the existing guidance screen.
      if (focusedNavigationScreens > 0) return "";
    }
  } catch {
    // Leave unrelated/malformed links to the router's existing handling.
  }
  return path;
}
