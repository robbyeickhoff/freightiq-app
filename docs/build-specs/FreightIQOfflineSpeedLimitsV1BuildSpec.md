# FreightIQ Offline Speed Limits V1

Status: approved December 9, 2026. Production builds remain on hold.

## Driver behavior

- Show verified speed limits during active guidance on iPhone and Android, including in areas with no cell service.
- Include verified segments intersecting the downloaded route corridor when the driver uses Download Offline. Keep installed speed data available across app restarts. Preserve usable saved data if a refresh fails. Remove the route's saved speed data when its offline download is removed.
- Match the vehicle to the verified road segment and travel direction using on-device location. Require a confident match before showing the FreightIQ value. Within confirmed coverage, the FreightIQ value can replace a blank or stale Mapbox value. Elsewhere retain normal provider behavior.
- Reuse the navigation speed-limit display and leave route calculation and stop completion unchanged.

## Data

Use a versioned catalog of verified road segments and keep source, verification date, direction, posted limit and road geometry with each entry. Prepare CO 62 as the first candidate. Use CDOT's published westbound zone boundaries for the initial candidate. Confirm whether those same boundaries apply eastbound before enabling eastbound coverage. A public, read-only catalog can deliver later verified corrections without a new app build. Production data publication and deployment require separate approval.

The [CDOT highway inventory](https://data.colorado.gov/Transportation/Highways-in-Colorado/phvc-rwei), route 062A, gives these reference points for the reported westbound changes:

| Transition | CDOT reference point | Latitude | Longitude |
| --- | ---: | ---: | ---: |
| 60 to 55 mph | 9.401 | 38.106088 | -107.943951 |
| 55 to 50 mph | 6.247 | 38.090766 | -107.997177 |
| 50 to 55 mph | 4.021 | 38.068675 | -108.025204 |

The original catalog used CDOT reference point 6.247 for the westbound 55 to 50 mph transition. Bundled revision 2 moves that boundary 0.3 mile earlier and the 50 to 55 boundary 0.1 mile earlier based on the December 10 westbound field test. The 60 to 55 boundary stays at 9.401. The field notes were approximate and helped identify which transitions to look up. The coordinates represent CDOT's published zone boundaries. The reported 40 mph area near Placerville is outside this candidate until verified.

## Verification

- Test offline start after restart, both directions, entering and leaving verified coverage, and transitions between verified segments.
- Confirm that a nearby road, an ambiguous match, and an uncertain boundary do not pick up a FreightIQ speed limit.
- Check that a verified value replaces stale and missing Mapbox values during guidance. Check that normal Mapbox behavior resumes outside coverage.
- Exercise offline download, failed refresh and removal. Run physical checks on the iPhone and Pixel before a production build.
