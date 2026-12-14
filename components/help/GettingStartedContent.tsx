import { HelpGuide } from "@/components/help/HelpGuide";

const sections = [
  {
    id: "profile",
    title: "Set Up Your Profile",
    body: "Add your driver name and tractor type on the Profile tab. FreightIQ uses your equipment information to keep your contributions useful to other drivers.",
  },
  {
    id: "search",
    title: "Find the Customer",
    body: "Search by business, address, city, or driver. All groups the useful matches, while Stops, Cities, and Drivers narrow the results. You can also move the map and tap Show Stops to load FreightIQ stops in that area.",
  },
  {
    id: "preview",
    title: "Review Core Intel",
    body: "Tap a stop to open its preview card. Check Truck Fit, Delivery Type, Back In, and Delivery Zone before deciding whether the stop works for your truck.",
  },
  {
    id: "deliveryZone",
    title: "Review Delivery Zone",
    body: "Tap Show DZ when a Delivery Zone is saved. It marks the truck-accessible place to park, unload, or check in—not necessarily the customer’s street address.",
  },
  {
    id: "finish",
    title: "Navigate and Contribute",
    body: "Tap Navigate when you are ready to go. After the delivery, use Edit Intel or Add Missing Core Intel to share anything the next driver should know.",
  },
];

export default function GettingStartedContent() {
  return (
    <HelpGuide
      title={"Getting Started"}
      intro={
        "Use FreightIQ before you arrive to understand the stop, find the delivery point, and avoid surprises."
      }
      sections={sections}
    />
  );
}
