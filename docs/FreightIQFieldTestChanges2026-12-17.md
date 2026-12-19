# December 17 · Tonight’s iPhone and Pixel checks

Use updated Dev with test stops. This morning’s owner builds predate these changes.

| Today’s Route | iPhone | Pixel |
| --- | --- | --- |
| Empty route shows Build today’s route without 0 of 0. Check both rounded buttons are centered at 75% width with full labels. Open Import Manifest above the orange Home Base button. Check Find Stops on Map. | Pending | Pending |
| With no stops, Home Base skips the keep or clear prompt. | Pending | Pending |
| Check an existing draft opens for review. Check the active route buttons still work. | Pending | Pending |
| Finish one stop, then try several. Check Route Complete, the count, and the collapsed Completed Stops row. | Pending | Pending |
| Expand, scroll, open a stop and try Undo. Complete again. Both bottom buttons stay in the same positions as on the empty screen. | Pending | Pending |
| Check any saved offline controls. Tap Clear Today’s Route, cancel and verify all stops remain. | Pending | Pending |
| On a completed route check Import Manifest, then Home Base. Verify Keep Route preserves stops. Try Clear Route only with disposable test stops. | Pending | Pending |

Mac simulator with sample data — checked empty, one, three and 15 stops, expanded list scrolling, fixed buttons and clear confirmation. Live navigation and import still need phone checks.

## Badger Trail · Address search

Use updated Dev and verify the manifest server has the new retry first. Keep the original manifest for comparison.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Search the map for 556 Badger. Check both North and South appear in Ridgway. Add Trl S and verify South is available with the right pin. | Pending | Pending |
| Import or recheck 556 BADGER TRL S, Ridgway, CO 81432. If the provider returns 556 S Badger Trl and 556 N Badger Trl, check South appears first, North warns about the different direction, and neither is picked automatically. | Pending | Pending |
| Tap North and cancel the warning. Choose South, recheck, and verify the address and pin in Today’s Route. | Pending | Pending |

## Keyboard dictation · Main Map and Add Stop

Use updated Dev. Repeat on both screens with Stops selected.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Say “Colorado Custom Fire Pits” with the keyboard mic. Wait for the saved stop, then tap the mic again without leaving the field. Expect one copy and the same stop. Repeat three times. | Pending | Pending |
| Clear with ×, dictate an address, stop the mic, then type a correction. Check repeated digits stay intact. Select a result and verify the field clears. | Pending | Pending |
| Select a result while dictating. Reopen search and check for leftover text. In Add Stop, switch to Cities, open a city’s list and go back. Verify the original query returns and is editable. | Pending | Pending |

## Dictation across the app

Use a test stop. Tap the mic to stop while still in each field. Expect one copy, an editable cursor and no keyboard jump.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Additional Intel — dictate delivery details, Best Approach and Driver Notes. Add a second phrase to existing text, type a correction, save and reopen. | Pending | Pending |
| Contacts — try a name and check-in notes. Type a phone number and verify formatting. Check a private note with repeated words or digits. | Pending | Pending |
| Dictate a new stop name, a manifest street correction and a Smart Sequence rule. Confirm the text and cancel test edits. | Pending | Pending |
| Try an Operations draft without sending. Check profile name, offline search and address search. Verify clear and restore where available. | Pending | Pending |

## Import review · Saved stop confirmation

| Check | iPhone | Pixel |
| --- | --- | --- |
| Tap a possible saved stop. Check the rounded comparison appears in the center, differences are highlighted and both actions are readable. Cancel, reopen, then confirm a known match. | Pending | Pending |

## Import review · Map search comparison

Use updated Dev and the matching test backend. These checks are pending until both are available.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Compare the map and import for a building with another tenant saved. Look for the saved stop first and a separate public address. Choose the address and recheck. Verify the tenant stays unlinked. | Pending | Pending |
| Expand a stop needing attention. Verify Retry Lookup is gone and Edit → Save and find location still works. | Pending | Pending |
| Tap Recheck Stop List with a mix of stops. Only unresolved addresses should search again, including ones with suggestions. Confirm saved stops, chosen map addresses and removed stops stay unchanged. | Pending | Pending |
| Recheck offline, then reconnect and recheck again. Verify previous choices survive the failure and a house-number warning still requires confirmation. | Pending | Pending |

## Smart Sequence · Review the final order

| Check | iPhone | Pixel |
| --- | --- | --- |
| Start with Firepits → Overland → Alpine → Cole. Finish with Alpine → Cole → Overland → Firepits. Repeat using different drags and a misplaced drop. Expect the same single comparison for stops 4–7. | Pending | Pending |
| Exclude Firepits, choose Better road flow and Right-turn advantage, then draft. Expect Alpine → Cole → Overland. Firepits stays on today’s route. | Pending | Pending |
| Choose Today Only without a reason or draft. Verify nothing is saved or sent. Undo all edits in a new run and expect no prompt. | Pending | Pending |
| Swap two separate pairs. Handle one section, go Back to Sequence and tap Done. Only the other section should return. | Pending | Pending |
| With the updated test database, swap two test stops. Try Save for Me and, on a separate run, Send for Review. Repeat with two stops in the same area and a longer route reduced to two by exclusions. Check Today Only still skips submission. | Pending | Pending |
