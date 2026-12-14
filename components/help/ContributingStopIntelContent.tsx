import { HelpGuide } from "@/components/help/HelpGuide";

const sections = [
  {
    id: "quickIntel",
    title: "Add Core Intel",
    body: "Tap Add Missing Core Intel or Edit Intel from the preview card. Quick Intel lets you add Truck Fit, Delivery Type, Back In, and Delivery Zone without opening the full report. Existing answers are already filled in.",
  },
  {
    id: "partial",
    title: "Save What You Know",
    body: "Partial saves are okay. Choose only the answers you know, then tap Save Quick Intel. FreightIQ updates the completion status so another driver can add the missing pieces later.",
  },
  {
    id: "deliveryZone",
    title: "Set the Delivery Zone",
    body: "Tap Set DZ and place the marker where a truck should actually park, unload, or check in. Save the point, then return to Quick Intel or the preview card. Use Edit DZ later if the delivery point needs to move.",
  },
  {
    id: "additional",
    title: "Add Additional Driver Intel",
    body: "On the Stop Intel screen, tap Add Additional Intel or Edit Additional Intel. Add the delivery side, best approach, contact or check-in process, and driver notes when those details will help someone arrive prepared.",
  },
  {
    id: "save",
    title: "Save and Update Your Report",
    body: "FreightIQ displays Unsaved changes after you edit a saved report. Tap Save Report Changes before leaving. Keep the report factual, current, and limited to information another driver needs for the delivery. If FreightIQ spots wording that may contain a gate code, password, or access PIN, you can review it, move it to Locked Personal Intel, or deliberately share it anyway.",
  },
];

export default function ContributingStopIntelContent() {
  return (
    <HelpGuide
      title={"Contributing Stop Intel"}
      intro={
        "Add the essentials first, then share any delivery details that will save the next driver time or trouble."
      }
      sections={sections}
    />
  );
}
