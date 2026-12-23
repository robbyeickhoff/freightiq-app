import type { AppIconName } from "@/components/ui/app-icon";
import { hasEmbeddedNavigation } from "@/utils/embedded-navigation";

export type HelpTopic = {
  title: string;
  icon: AppIconName;
  steps: [heading: string, answer: string][];
  lessons: [label: string, anchor: string][];
};

const sequencing = __DEV__ || process.env.EXPO_PUBLIC_ROUTE_LEARNING_PILOT === "1";
const manifest = __DEV__ || process.env.EXPO_PUBLIC_MANIFEST_INTAKE === "1";
const restrictions = __DEV__ || process.env.EXPO_PUBLIC_FREIGHTIQ_STOP_RESTRICTION_TEST === "1";
const rules = process.env.EXPO_PUBLIC_SEQUENCE_AI === "1";

export const topics = {
  setup: {
    title: "Set Up FreightIQ",
    icon: "profile",
    steps: [
      [
        "Start with your truck",
        "Open Profile, enter your driver name, choose your tractor type, then tap Save Profile. If you’re making changes later, tap Update Profile.",
      ],
      [
        "Make it yours",
        "Open Profile → Settings to change Appearance, choose Driving Alerts, or turn on App Lock.",
      ],
      [
        "Try your first stop",
        "On Map, search for a customer. Check the address, Truck Fit and Delivery Zone before adding the stop to your route.",
      ],
      [
        "Need help?",
        "Go to Profile → Settings → Contact Support. Tell us what you tapped and what happened. Leave gate codes and other private details out of screenshots.",
      ],
    ],
    lessons: [["Setting Up FreightIQ", "setting-up-freightiq"]],
  },
  home: {
    title: "Home Base",
    icon: "home",
    steps: [
      [
        "Save your terminal",
        "Open Profile → Settings → Home Base → Set Home Base. Search for the address, select the right result, then tap Save Home Base. It’s saved on this phone.",
      ],
      [
        "Change or remove it",
        "Tap Change Address. Pick a replacement and save it, or tap Remove Home Base and confirm. Cancel leaves your saved address alone.",
      ],
      [
        "Plan your day",
        "In Smart Sequence, choose Home Base under Starting point to plan from your terminal. The suggested order ends at your last delivery.",
      ],
      [
        "Head back",
        hasEmbeddedNavigation
          ? "On Today’s Route, choose Navigate to Home Base. Guidance ends when you arrive. Any unfinished stops stay on your route."
          : "On Today’s Route, choose Navigate to Home Base to get directions back to your terminal.",
      ],
    ],
    lessons: [["Setting Up FreightIQ", "setting-up-freightiq"]],
  },
  route: {
    title: "Build a Route",
    icon: "route",
    steps: [
      [
        "Add stops",
        "Open a saved stop on the map and tap Add to Route. Or open the Route tab and tap + to search for a stop.",
      ],
      [
        "Put stops in order",
        "On Today’s Route, hold a stop number and drag it into place. You can also tap the number and choose Move Up One Spot or Move Down One Spot.",
      ],
      [
        "Start Route",
        hasEmbeddedNavigation
          ? "Compare time and distance in Route Preview. When there’s more than one route, tap the line or card you prefer. Tap Start Navigation."
          : "Tap Start Route, then Navigate on your next stop. Return to Today’s Route to manage deliveries.",
      ],
      [
        "Check finished deliveries",
        "Open Completed Stops to review a delivery or add Intel. Clear Today’s Route only when you’re done with the list.",
      ],
    ],
    lessons: [["Build a Route", "build-route"]],
  },
  manifest: {
    title: "Import Manifest",
    icon: "manifest",
    steps: [
      [
        "Before you start",
        "Use only pages you’re authorized to share. When you tap Read Manifest, FreightIQ sends a copy of each selected page to OpenAI to read delivery details. Open the privacy details on the import screen to learn more.",
      ],
      [
        "Add pages",
        "Open Route → Import Manifest → Add Manifest Photos. Take or choose a clear photo of each page. Tap Read Manifest while connected. If a page is flagged, tap Verify This Page → Confirm Page only after checking that every delivery is listed.",
      ],
      [
        "Check the matches",
        "Expand any stop marked Needs attention. Compare the name, street number, direction and unit. A saved FreightIQ stop includes driver Intel when available. An address match identifies a location.",
      ],
      [
        "Fix a mistake",
        "Tap Edit, correct the details and tap Save and find location. Use Merge only for entries that belong to the same delivery stop.",
      ],
      [
        "Add the stops",
        "Review the list and tap Add to Today’s Route. Choose Add to Current Route to keep existing stops. Replace Current Route switches to the new list.",
      ],
      [
        "Interrupted?",
        "On the same phone, open Manifest draft · Review from Today’s Route. Reconnect to finish reading pages. Removing the import or signing out clears the draft.",
      ],
    ],
    lessons: [["Import a Manifest", "import-manifest"]],
  },
  sequence: {
    title: "Smart Sequence",
    icon: "filter",
    steps: [
      [
        "Choose your first and last deliveries",
        "Open Smart Sequence on Today’s Route. With Home Base as your starting point, you can pick your first delivery, your last delivery, or both. Leave either on Let FreightIQ choose if you’re unsure.",
      ],
      [
        "Review the suggestion",
        "Tap Optimize My Route, then View Stop Order. Compare with Current Order shows what changed. Tap Apply Order or Use This Order when you’re satisfied.",
      ],
      [
        "Adjust the order",
        "Move stops to fit your day. Tap Done, then open a section in Order Changes to explain why. Choose Today Only for a one-time change.",
      ],
      ...(rules
        ? [
            [
              "Remember a preference",
              "Choose the reasons that apply and tap Draft a Rule. Check the order and wording. Save for Me remembers it on this phone. Send for Review suggests it for other drivers and saves a personal copy by default. Uncheck the box to send it without saving a copy.",
            ] as [string, string],
          ]
        : []),
    ],
    lessons: [
      ["Optimize Your Route", "smart-sequence"],
      ...(rules
        ? [["Teach FreightIQ Your Preferences", "smart-sequence-2"] as [string, string]]
        : []),
    ],
  },
  navigation: {
    title: "Navigate & Complete Stops",
    icon: "navigation",
    steps: [
      [
        "Follow the route",
        "Tap the top turn card to see upcoming directions. Tap again to close. Switch between heading-up and north-up with the orientation button. Tap the recenter arrow after moving the map.",
      ],
      [
        "Adjust your plan",
        "While parked, expand the bottom trip card. View Route shows your stops. Add Stop makes the new stop your next destination. Complete it to return to the remaining stops.",
      ],
      [
        "Finish a delivery",
        "Arrived means you’ve reached the stop. Tap Complete Stop in the trip card after the delivery is finished. FreightIQ moves it to Completed Stops and advances to the next stop.",
      ],
      [
        "Come back later",
        "With other deliveries remaining, tap Skip for Now to move this delivery behind them. It stays on Today’s Route.",
      ],
      [
        "Edit your route",
        "Tap End Navigation to leave guidance and keep your route. Make changes on Today’s Route, then tap Start Route when you’re ready to continue.",
      ],
      [
        "Resume after an interruption",
        "If navigation is interrupted while your route is still active, tap Resume to continue where you left off.",
      ],
      [
        "Spot a map problem?",
        "Use Report a Map Issue in the trip card. For a temporary road condition, open Operations Board instead.",
      ],
    ],
    lessons: [["Navigate and Complete a Route", "navigate-route"]],
  },
  offline: {
    title: "Offline Access",
    icon: "download",
    steps: [
      [
        "Download today’s route",
        "While you have service, tap Download Offline on Today’s Route. Wait for Offline Ready. If you see Update Needed after a change, open the download and tap Update Download.",
      ],
      [
        "Save stops in an area",
        "Move the map to the area you need. Tap the gear to open Map Tools → Save Stops for Offline. You can keep up to 50 stops on this phone. Simply viewing stops doesn’t save them.",
      ],
      [
        "Check what’s saved",
        "Open Map Tools → Manage Offline Stops to refresh or remove copies. Check when a stop was saved. Its Delivery Zone, Core Intel and Driver Reports may have changed since then.",
      ],
      [
        "When service drops",
        "Saved copies can be read-only. Removing a route download leaves separately managed stops on your phone.",
      ],
      [
        "Review saved edits",
        "If a change is waiting to sync, reconnect. If another driver changed the same information, compare both versions. Keep Server Version discards your pending edit. Apply My Change replaces the fields shown with your values.",
      ],
    ],
    lessons: [["Offline Stop Access", "offline-stop-access"]],
  },
  find: {
    title: "Find & Create Stops",
    icon: "search",
    steps: [
      [
        "Search",
        "Enter a business, address, city or driver name on Map. Tap All for grouped results, or choose Stops, Cities or Drivers to narrow the list. You can switch city and driver results between a list and a map.",
      ],
      [
        "Browse nearby",
        "Move the map and tap Show Stops. Tap a numbered cluster or zoom in to separate nearby pins. Tap a pin to check the name, address and Driver Reports.",
      ],
      [
        "Create a missing stop",
        "Check for an existing stop first. Center the orange crosshair on the customer’s location and tap +. Verify the business name and address, then tap Create Stop.",
      ],
    ],
    lessons: [["Create a Stop and Add Intel", "tutorial"]],
  },
  map: {
    title: "Map Tools",
    icon: "map",
    steps: [
      [
        "Find yourself",
        "Tap the location arrow to center the map on your position. The blue marker shows you. The orange crosshair marks the spot you’ve selected.",
      ],
      [
        "Check the approach",
        "Switch to Satellite to look for driveways, docks and room to turn. Switch back to Standard for the street map.",
      ],
      [
        "Control the pins",
        "Tap Show Stops to load stops in the visible area. Hide Stops clears the pins without deleting any stops.",
      ],
      [
        "Save an area",
        "Tap the gear to open Map Tools. Choose Save Stops for Offline or Manage Offline Stops.",
      ],
    ],
    lessons: [["Using Map Tools", "using-map-tools"]],
  },
  intel: {
    title: "Stop Intel & Delivery Zones",
    icon: "deliveryZone",
    steps: [
      [
        "Check Core Intel",
        "Truck Fit shows the longest common trailer drivers report can access the stop. Delivery Type tells you how freight is unloaded. Back In tells you whether drivers usually back into position.",
      ],
      [
        "Find the delivery point",
        "Tap a saved Delivery Zone in the map preview or View DZ in Stop Intel. The blue truck pin marks where to park, unload or check in. This can be around the corner from the street address.",
      ],
      ["Look around", "When available, tap 3D to inspect the area around a Delivery Zone."],
      [
        "Compare reports",
        "Read Driver Reports for the approach, check-in instructions and delivery side. Check which report best matches your equipment. Use Report an Issue to flag a problem.",
      ],
    ],
    lessons: [["Using Map Tools", "using-map-tools"]],
  },
  contribute: {
    title: "Add or Update Intel",
    icon: "contributingIntel",
    steps: [
      [
        "Share the basics",
        "On the map preview, tap Add Core Intel or Edit Core Intel. In Stop Intel, look for Add Missing Core Intel if the report is incomplete. Answer what you know, then tap Save Intel.",
      ],
      [
        "Mark the delivery point",
        "Tap Set Delivery Zone. Place the marker where a truck should park, unload or check in. Check the position and tap Save Delivery Zone.",
      ],
      [
        "Share more detail",
        "Open Add Additional Intel or View or Edit Additional Intel. Include the best approach, delivery side, contact or check-in instructions. Tap Post My Report for a new report or Save Report Changes for an edit.",
      ],
      [
        "Keep sensitive details private",
        "If you see This may be private, tap Review Report or Use Locked Note. After saving a private note, review the remaining shared text before posting.",
      ],
    ],
    lessons: [
      ["Create a Stop and Add Intel", "tutorial"],
      ["Additional Intel", "additional-intel"],
    ],
  },
  restricted: {
    title: "Restricted Roads",
    icon: "blocked",
    steps: [
      [
        "Mark a section",
        "In the stop’s Additional Intel, find Best Approach → Mark a Restricted Road. Tap both ends of the section and choose Find Roads.",
      ],
      [
        "Check the road",
        "Choose the road at the first pin. Confirm the same road at the other pin if asked. Tap Trace Selected Road and check the highlighted section.",
      ],
      [
        "Share it",
        "Tap Preview Approach, then Save Road Section. The marking is shared with other drivers for this stop.",
      ],
      [
        "Review a marking",
        "Open Review Restricted Road or Review Restricted Roads. Use Mark Again or Remove My Section on your own markings. Other drivers’ sections are view-only.",
      ],
      [
        "During navigation",
        "Start guidance again to load new markings. FreightIQ tries to avoid marked sections, but a route can still use one. Watch for warnings and follow posted restrictions even if no alert appears.",
      ],
    ],
    lessons: [["Mark a Restricted Road", "restricted-road"]],
  },
  operations: {
    title: "Operations Board",
    icon: "operations",
    steps: [
      [
        "Check your area",
        "Open Operations and choose an area. Filter Active Conditions by category. Tap View Map to see pinned reports. Area-wide reports may only appear on the board.",
      ],
      [
        "Report a condition",
        "If you have posting access, tap Report a Condition. Choose the area and category, describe what’s happening, and set an expiration. Add a pin for closures, construction and temporary hazards.",
      ],
      [
        "Review before posting",
        "For delivery access or customer notices, choose a stop or map location. Check for similar active reports. Tap Post Update, or Post Anyway only if your report is different.",
      ],
      [
        "Still there?",
        "Choose Yes if the reported condition remains, No if it has cleared, or Dismiss if you can’t tell. One No can mark it Possibly cleared. A second driver can confirm it’s clear.",
      ],
      [
        "Manage reports",
        "Use My Updates to edit or resolve your posts. Use Report to flag another driver’s outdated, inaccurate or inappropriate update.",
      ],
    ],
    lessons: [["Operations Board", "operations-board"]],
  },
  alerts: {
    title: "Driving Alerts",
    icon: "drivingAlerts",
    steps: [
      [
        "Turn on alerts",
        "Open Operations and tap Turn On. Confirm how long you want alerts. FreightIQ can warn you as you approach a reported condition with a map location in a category you’ve selected.",
      ],
      [
        "Choose categories",
        "Open Profile → Settings → Driving Alerts to choose categories and change the default duration. You can also manage alerts from Today’s Route or the navigation trip card.",
      ],
      [
        "Check an alert",
        "Open the condition to read it, or tap Mark All Read. Opening Operations alone doesn’t clear unread alerts.",
      ],
      [
        "Turn off alerts",
        "Tap Turn Off on the Operations board to end a session early. Background alerts use more battery. Android shows an ongoing notification while the service is active.",
      ],
      [
        "Missed an alert?",
        "Check your location and notification permissions, signal, session and categories. Driver reports and warnings can be incomplete. Follow posted signs and official road information.",
      ],
    ],
    lessons: [["Driving Alerts", "driving-alerts"]],
  },
  lock: {
    title: "App Lock",
    icon: "lock",
    steps: [
      [
        "Protect the app",
        "Open Profile → Settings → App Lock. Use Face ID or Touch ID on iPhone, or a supported strong biometric on Android.",
      ],
      [
        "Choose when to lock",
        "Pick 10, 30 or 60 minutes in the background, or Only after FreightIQ restarts. With App Lock on, a full restart always requires unlocking.",
      ],
    ],
    lessons: [["Setting Up FreightIQ", "setting-up-freightiq"]],
  },
  personal: {
    title: "Locked Personal Intel",
    icon: "privacy",
    steps: [
      [
        "Save a gate code",
        "Open Stop Intel and find Locked Personal Intel. Tap Create Locked Note, unlock with your device, enter the details and tap Save Locked Note.",
      ],
      [
        "Read or change a note",
        "Tap Unlock Personal Intel. Each opening requires a biometric check, even when the app is already open. Your note belongs to your account and stays out of shared Driver Intel.",
      ],
      [
        "Move sensitive text",
        "If FreightIQ warns you while posting a shared report, tap Use Locked Note. Save the note, then review your shared report separately. Share Anyway leaves the information visible to other drivers.",
      ],
    ],
    lessons: [["Locked Personal Intel", "locked-personal-intel"]],
  },
} satisfies Record<string, HelpTopic>;

export type TopicId = keyof typeof topics;
export type HelpGroup = { title: string; ids: TopicId[] };

export const groups: HelpGroup[] = [
  { title: "Getting Started", ids: ["setup", "home"] },
  { title: "Today’s Route", ids: ["route", "manifest", "sequence", "navigation", "offline"] },
  { title: "Map & Stop Intel", ids: ["find", "map", "intel", "contribute", "restricted"] },
  { title: "Operations", ids: ["operations", "alerts"] },
  { title: "Privacy & Security", ids: ["lock", "personal"] },
];

export function available(id: TopicId) {
  switch (id) {
    case "navigation":
      return hasEmbeddedNavigation;
    case "restricted":
      return restrictions;
    case "manifest":
      return manifest;
    case "home":
    case "sequence":
      return sequencing;
    default:
      return true;
  }
}
