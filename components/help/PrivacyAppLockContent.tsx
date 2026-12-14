import { HelpGuide } from "@/components/help/HelpGuide";

const sections = [
  {
    id: "enable",
    title: "Turn On App Lock",
    body: "Turn on Face ID, Touch ID, or a strong Android biometric from the sign-in screen or Profile › Settings › App Lock. Your normal FreightIQ account still controls your account and data.",
  },
  {
    id: "timing",
    title: "Choose When It Locks",
    body: "FreightIQ always asks for device unlock after a full restart. For background use, choose 10, 30, or 60 minutes, or choose Only after FreightIQ restarts. Thirty minutes is recommended for delivery work.",
  },
  {
    id: "private",
    title: "Use Locked Personal Intel",
    body: "Open a stop and choose Create or Unlock Personal Intel for gate codes or notes meant only for you. Each opening requires device unlock. The note belongs to your account and is never added to shared Driver Intel.",
  },
  {
    id: "warning",
    title: "Understand Privacy Warnings",
    body: "When a shared report appears to contain a gate code, password, or access PIN, FreightIQ warns you before saving. Review the report, move the flagged text into your locked note, or choose Share Anyway when the information truly belongs in the shared report.",
  },
] as const;

export default function PrivacyAppLockContent() {
  return (
    <HelpGuide
      title={"Privacy & App Lock"}
      intro={
        "Protect FreightIQ on this device and keep personal stop details separate from shared Driver Intel."
      }
      sections={sections}
    />
  );
}
