# FreightIQ Core and Contact Intel

Status: approved December 10, 2026. Physical-device acceptance is pending.

## Map preview

- Give every saved FreightIQ stop a one-tap Core Intel entry beside the four-field summary. Keep the entry visible for incomplete and completed stops.
- View/Edit Intel opens Stop Intel. Saved · View continues to open the saved Delivery Zone directly.
- Return from Core Intel to the same open preview using Back to Map. Return from Core Intel opened in Stop Intel using Back to Intel.

## Core Intel

- Rename Quick Intel to Core Intel. Retain Truck Fit, Delivery Zone, Delivery Type and Back In.
- Move the existing Delivery Zone card here from Stop Intel. Show its map, View DZ and Edit DZ when saved, and Set Delivery Zone when absent. Retain current offline viewing and edit permissions.
- Viewing, setting or editing a zone from Core Intel returns to that editor and preserves its unsaved fields. Keep the zone's existing save behavior distinct from saving the other core fields.

## Stop Intel

- Keep the operational summary and its Core Intel entry. Replace the Delivery Zone card below it with Contact / Check-In.
- Show saved business contact and check-in information in a compact card. Use Add Contact when empty and Edit when populated. Open the existing fields inline with their own Save and Cancel. Keep phone validation and shared Intel privacy checks. Saving or canceling this card leaves the driver on the same Stop Intel page.
- Move the contact editor out of Additional Intel. Preserve existing report ownership, storage and other report fields when saving contact changes.

## Completion counts

- Verify the multi-profile case separately. The map currently counts a Mixed Truck Fit as present. The Stop Intel editor only inherits a shared value when one choice has a clear lead. Keep edit selections distinct from the shared summary.
- Leave completion-count behavior unchanged in this build.

## Acceptance

- On iPhone and Pixel, open Core Intel in one tap from both complete and incomplete saved-stop previews. Check back navigation to the original entry point.
- Test saved and missing Delivery Zones and verify returning from view or edit retains unfinished core edits.
- Add, edit, cancel and reopen contact/check-in information without entering Additional Intel. Verify other report fields and existing shared-Intel safeguards.
- Check the same stop with its contributor account and with a second account, including a shared consensus and conflicting reports.
- Keep yesterday's phone-review checklist available. Production builds remain on hold.
