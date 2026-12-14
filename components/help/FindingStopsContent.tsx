import { HelpGuide } from "@/components/help/HelpGuide";

const sections = [
  {
    id: "search",
    title: "Search FreightIQ",
    body: "Enter a business, address, city, or driver name. Use All to see grouped results, or choose Stops, Cities, or Drivers to focus the search. City and driver results open a list of matching stops that you can switch to a map without losing your results.",
  },
  {
    id: "browse",
    title: "Browse Stops in View",
    body: "Move and zoom the map, then tap Show Stops. FreightIQ loads the stops visible in that map area. Tap Hide Stops when you want a cleaner map.",
  },
  {
    id: "pins",
    title: "Open Pins and Clusters",
    body: "A numbered cluster contains several nearby stops. Tap it or zoom in to separate the pins. Tap an individual stop pin to open its preview card.",
  },
  {
    id: "preview",
    title: "Confirm the Stop",
    body: "Review the business name, address, Core Intel status, and available actions. Tap Reports to read driver reports or Navigate when you are ready to go.",
  },
  {
    id: "create",
    title: "Create a Missing Stop",
    body: "If the customer is not in FreightIQ, place the orange crosshair on the correct location, tap the plus control, and confirm Create Stop Here. Use the real business name and verify the address before saving.",
  },
];

export default function FindingStopsContent() {
  return (
    <HelpGuide
      title={"Finding Stops"}
      intro={
        "Search for a customer, browse FreightIQ stops on the map, or create a stop when one is missing."
      }
      sections={sections}
    />
  );
}
