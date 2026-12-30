import * as Location from "expo-location";

const messages = {
  undetermined: "Location access has not been requested.",
  denied: "Allow FreightIQ to use your location in Settings.",
  services: "Turn on Location Services on your device and try again.",
  temporary: "FreightIQ couldn't get your location yet. Please try again.",
};

export class LocationIssue extends Error {
  constructor(readonly reason: keyof typeof messages) {
    super(messages[reason]);
  }
}

type Options = {
  signal: AbortSignal;
  accuracy: Location.Accuracy;
  prompt: boolean | "ifUndetermined";
  permissionOnly?: boolean;
  onPermission?: (granted: boolean) => void;
};

function check(signal: AbortSignal) {
  if (signal.aborted) throw new Error("Location lookup cancelled");
}

// The OS permission sheet belongs to the driver. Only time out the GPS lookup.
async function currentFix({ signal, accuracy }: Options) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void;
  const limit = new Promise<never>((_, reject) => {
    cancel = () => reject(new LocationIssue("temporary"));
    timer = setTimeout(cancel, 15000);
    signal.addEventListener("abort", cancel);
  });
  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({ accuracy, mayShowUserSettingsDialog: false }),
      limit,
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel!);
  }
}

export async function foregroundLocation(options: Options & { permissionOnly: true }): Promise<undefined>;
export async function foregroundLocation(options: Options & { permissionOnly?: false }): Promise<Location.LocationObject>;
export async function foregroundLocation(options: Options) {
  const { signal, onPermission } = options;
  let prompted = false;
  const delays = [0, 1000, 3000];
  for (const [attempt, delay] of delays.entries()) {
    check(signal);
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    check(signal);
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      check(signal);
      if (permission.status === "undetermined" && options.prompt === false) {
        throw new LocationIssue("undetermined");
      }
      // iOS can report denied while device-wide services are off.
      const enabled = await Location.hasServicesEnabledAsync();
      check(signal);
      if (!enabled) {
        if (attempt === delays.length - 1) throw new LocationIssue("services");
        continue;
      }
      if (!prompted && permission.canAskAgain &&
          (permission.status === "undetermined" || (options.prompt === true && !permission.granted))) {
        prompted = true;
        permission = await Location.requestForegroundPermissionsAsync();
        check(signal);
      }
      if (permission.status === "denied") {
        onPermission?.(false);
        throw new LocationIssue("denied");
      }
      if (!permission.granted) continue;
      onPermission?.(true);
      if (options.permissionOnly) return;
      const fix = await currentFix(options);
      check(signal);
      return fix;
    } catch (error) {
      check(signal);
      // A timeout already waited for a fix. Avoid stacking pending native requests.
      if (error instanceof LocationIssue) throw error;
    }
  }
  throw new LocationIssue("temporary");
}
