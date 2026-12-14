import { HelpGuide } from "@/components/help/HelpGuide";
import { hasEmbeddedNavigation } from "@/utils/embedded-navigation";

const sections = [
  {
    id: "add",
    title: "Add Stops",
    body: "Open a saved FreightIQ stop and tap Add to Route. You can also open Today’s Route, tap + or Add Stop, then search for another saved stop.",
  },
  {
    id: "open",
    title: "Open Today’s Route",
    body: "Tap Route in the main tab bar. Today’s Route shows your upcoming stops in the order you will run them.",
  },
  {
    id: "order",
    title: "Put Stops in Order",
    body: "Hold a stop number and drag it into place. You can also tap the number and choose Move Earlier or Move Later. Your changes save automatically.",
  },
  {
    id: "start",
    title: "Start the Route",
    body: hasEmbeddedNavigation
      ? "Tap Start Route. In Route Preview, compare the estimated time and distance. Tap a route on the map or its card, then tap Start Navigation. Sometimes only one route is available."
      : "Tap Start Route to begin your saved route. Tap Navigate on the next stop to open directions in your selected navigation app. Return to Today’s Route to manage your stops.",
  },
  ...(hasEmbeddedNavigation
    ? [
        {
          id: "addDuringNavigation",
          title: "Add a Stop While Navigating",
          body: "Expand the bottom trip card and tap Add Stop. A stop added during navigation becomes your immediate destination. After you complete it, FreightIQ returns to the remaining stops in your route.",
        },
      ]
    : []),
];

export default function BuildRouteContent() {
  return (
    <HelpGuide
      title={"Build a Route"}
      intro={"Save today’s stops, put them in your preferred order, and start when you are ready."}
      sections={sections}
    />
  );
}
