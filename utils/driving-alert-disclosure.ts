import type { DrivingAlertDuration } from "./operations-driving-alert-evaluation";

export function drivingAlertDisclosure(hours?: DrivingAlertDuration) {
  const duration = hours ? `for up to ${hours} hours` : "for the duration you choose";
  return `FreightIQ uses your precise location in the background to send Driving Alerts about nearby road and delivery conditions, even when your screen is locked or you use another app. These checks run on this phone ${duration}. You can turn off Driving Alerts at any time.`;
}
