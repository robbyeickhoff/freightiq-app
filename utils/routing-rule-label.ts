import { abbreviateAddress } from "./address-display";
import { routeCorrectionReasons, type RouteCorrectionReason } from "./route-correction-evidence";

// Display only. A shared street must cover a majority of the changed stops.
export function routingRuleLabel(addresses: string[], reasons: RouteCorrectionReason[]) {
  const parts = addresses.map(address => (address ?? "").split(/[,\n]/).map(part => part.trim()).filter(Boolean));
  const cities = parts.map(row => row.at(-2));
  const city = parts.length && parts.every(row => row.length >= 3 && /^[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?$/i.test(row.at(-1)!)) &&
    cities.every(value => value?.toLowerCase() === cities[0]?.toLowerCase()) ? cities[0] : undefined;
  const streets = parts.map(row => {
    const line = row.find(value => /^\d+[a-z]?\s+/i.test(value));
    return line && abbreviateAddress(line).replace(/^\d+[a-z]?\s+/i, "").replace(/\s+(?:(?:ste|suite|unit|apt)\b|#).*$/i, "");
  });
  const street = streets.find(name => name && streets.filter(other =>
    other?.toLowerCase() === name.toLowerCase()).length > streets.length / 2);
  const areaLabel = [street, city].filter(Boolean).join(" · ");
  const reasonLabel = reasons.map(reason => reason === "road-flow" ? "Road flow"
    : reason === "right-turn" ? "Right turns" : routeCorrectionReasons[reason]).join(" · ");
  return { areaLabel, reasonLabel };
}
