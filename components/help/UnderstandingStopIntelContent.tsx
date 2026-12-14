import { HelpGuide } from "@/components/help/HelpGuide";

const sections = [
  {
    id: "core",
    title: "Core Intel",
    body: "Core Intel answers four operational questions: the longest Truck Fit, the Delivery Type, whether you Back In, and whether a Delivery Zone is saved. The completion status shows how many of those four items are available.",
  },
  {
    id: "truckFit",
    title: "Truck Fit, Delivery Type & Back In",
    body: "Truck Fit reports the longest common trailer length that can reasonably access the stop. Delivery Type describes how freight is unloaded: Dock, Forklift, or Liftgate. Back In tells you whether the usual delivery requires backing into position.",
  },
  {
    id: "deliveryZone",
    title: "Delivery Zone",
    body: "The Delivery Zone marks the truck-accessible delivery point. It may show the dock, unloading area, parking area, or check-in point rather than the customer’s front door. Use View DZ or Show DZ to inspect it on the map.",
  },
  {
    id: "additional",
    title: "Additional Driver Intel",
    body: "Additional Driver Intel can explain where to deliver from, the best approach, contact or check-in instructions, and useful driver notes. These details add context without replacing the four Core Intel items.",
  },
  {
    id: "reports",
    title: "Driver Reports",
    body: "Driver Reports show what other drivers contributed about the stop. Compare reports when conditions or instructions differ, and use the most current information that matches your equipment and delivery.",
  },
];

export default function UnderstandingStopIntelContent() {
  return (
    <HelpGuide
      title={"Understanding Stop Intel"}
      intro={
        "FreightIQ separates the information you need immediately from the details that help you plan the delivery."
      }
      sections={sections}
    />
  );
}
