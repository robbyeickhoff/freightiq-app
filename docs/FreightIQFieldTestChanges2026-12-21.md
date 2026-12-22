# December 21 · FreightIQ field checks

Keep today’s working route intact. Use a separate test import when parked. Record the build number and result for each phone as checks are completed.

## Town spelling · Live on the server

Use a fresh lookup on the installed app. Recheck Stop List may reuse the previous map result.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Import 555 Chipeta Dr, Ridgeway, CO 81432. With one precise Ridgway result and all other details verified, expect Address located without a town warning. Check the pin and the original spelling in Edit. | Pending | Pending |
| Try the correctly spelled Ridgway as a control. Confirm the same location. | Pending | Pending |
| With a town typo and a conflicting ZIP, uncertain house number or multiple possible locations, confirm FreightIQ never silently picks a conflicting pin. | Pending | Pending |
| Keep the directional safeguard. If 600 N Pinecrest Dr, Ouray, CO 81427 returns 600 Pinecrest Dr, expect Street direction missing and a driver choice. | Pending | Pending |
| If 556 Badger Trl S returns both directions, verify South appears first, North warns, and neither is automatically chosen. | Pending | Pending |

## Combined shipments · Requires an updated app

| Check | iPhone | Pixel |
| --- | --- | --- |
| Import two shipments for CIE Gallery, 738 Main St and 738 Main Street, Ouray. Verify one stop retains both shipments and shows “2 shipments combined · 1 stop” in light blue in dark mode and darker blue in light mode. | Pending | Pending |
| Compare with a stop requiring a choice. The attention warning keeps its gold/orange color. For a combined stop needing review, the count stays blue and the warning stays separate. Saved stops keep their green status. | Pending | Pending |

## Smart Sequence Phase 1 · Local changes, phone checks pending

- Both development bundles, TypeScript, targeted lint and 42 sequence tests passed. No live submission or store release.
- On iPhone and Pixel, open Order Changes and tap “What do these choices mean?” Verify the first-use cards, readable text, and Android Back where applicable.

- First-use explanations for Save for Me, Send for Review and Today Only. Check cancel returns without acting and the explanation remains accessible later.
- Offer “Also save this preference for me” when sending for review, selected by default. Check both choices, partial failures and duplicate prevention.
- With a test draft, verify retrying a failed send keeps the opt-out. If only the personal save fails, retry it without resending. Reasons alone should never offer a personal save.
