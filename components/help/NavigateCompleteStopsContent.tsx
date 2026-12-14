import { HelpGuide } from "@/components/help/HelpGuide";

const sections = [
  {
    id: "guidance",
    title: "Follow Guidance",
    body: "The map shows turn-by-turn directions. Green dots mark route stops, and the current-road name appears above the trip card when available.",
  },
  {
    id: "directions",
    title: "See Upcoming Turns",
    body: "Tap the top turn card to expand the upcoming directions. Scroll through the steps, then tap the card again to close them. On iPhone, you can also tap Close.",
  },
  {
    id: "map",
    title: "Map Direction and Recenter",
    body: "Tap the map orientation button to switch between heading-up, where your direction of travel points toward the top of the screen, and north-up, where north stays at the top. If you move the map, tap the recenter arrow to return to your location and resume following.",
  },
  ...(__DEV__ || process.env.EXPO_PUBLIC_FREIGHTIQ_STOP_RESTRICTION_TEST === "1"
    ? [
        {
          id: "restrictedRoad",
          title: "Mark a Restricted Road",
          body: "Open the stop’s Intel and go to Additional Intel. Under Best Approach, tap Mark a Restricted Road. On the map, tap both ends of the section, then tap Find Roads. Choose the road once; FreightIQ selects the matching road at the other pin when it can identify it. If needed, confirm the same road for the other pin. Tap Trace Selected Road. Check the highlighted section, tap Preview Approach, then Save Road Section.\n\nTo review sections later, tap Review Restricted Road (or Review Restricted Roads) and choose a section. Your own sections offer Mark Again to replace the marking and Remove My Section to remove it. Other drivers’ sections are view-only. Tap Mark Another Road Section to add a separate marking, even if it overlaps an existing one.\n\nWhen starting fresh navigation to this stop, FreightIQ tries to avoid the marked section and gives one warning that the route may still use it. A small amber warning appears as you approach a turn onto the marked section or get near it. Marking a road does not prevent navigation from starting or continuing. If the saved marking cannot be read, FreightIQ warns you at startup, but a nearby-road warning may be unavailable.\n\nSaved sections are shared for this stop across phones and with other drivers. Only the creator can edit or remove their section; removing it leaves everyone else’s markings intact. Navigation loads shared markings when guidance to the stop begins. If they cannot be refreshed, it warns that saved markings may be out of date or unavailable. If a section changes while guidance is already running, end navigation and start again to load the updated markings.",
        },
      ]
    : []),
  {
    id: "alerts",
    title: "Start or Stop Driving Alerts",
    body: "When you start a route, FreightIQ shows whether Driving Alerts are on and when they end. You can keep the current setting, change the duration, or turn alerts on or off. During navigation, expand the bottom trip card to start or stop Driving Alerts. These alerts notify you about mapped road and delivery conditions. Voice directions use the separate speaker control on the map.",
  },
  {
    id: "arrive",
    title: "Arrival Is Not Completion",
    body: "FreightIQ marks Arrived when navigation detects that you reached the stop. Arrived does not complete the delivery or remove the stop from your route.",
  },
  {
    id: "complete",
    title: "Complete the Stop",
    body: "Expand the trip card and tap Complete Stop only after the delivery is finished. FreightIQ moves that stop to Completed and advances to the next stop.",
  },
  {
    id: "skip",
    title: "Skip for Now",
    body: "Expand the trip card and tap Skip for Now to move the current stop behind the other upcoming stops. The stop stays on Today’s Route.",
  },
  {
    id: "resume",
    title: "Resume Navigation",
    body: "If you leave guidance, open Today’s Route and tap Resume. To stop driving guidance but keep the route for editing, expand the trip card and tap End Navigation.",
  },
  {
    id: "intel",
    title: "Open Intel After Completion",
    body: "In Today’s Route, find Completed and tap the stop name or address. You can view or add Intel without changing the stop back to upcoming.",
  },
];

export default function NavigateCompleteStopsContent() {
  return (
    <HelpGuide
      title={"Navigate and Complete Stops"}
      intro={
        "Follow FreightIQ guidance and keep control of each stop from arrival through completion."
      }
      sections={sections}
    />
  );
}
