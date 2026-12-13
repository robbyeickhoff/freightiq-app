# Public form spam protection

Approved December 12, 2026 for local implementation and isolated testing only. This amends
the Contact, Early Access and Founding Driver website specifications for submission limits,
validation, browser origins and safe errors. No launch, production writes or real email tests.

- Keep public access without login or CAPTCHA. Accept browser submissions from the apex and
  www HTTPS FreightIQ sites. Keep existing fields, topics, recipients and request categories.
- Independently protect application saves and notification sends. In each form and at each
  step, allow three per normalized email in 15 minutes and 30 overall in 10 minutes. A normal
  application uses one allowance at each step. These rolling limits are shared across workers.
- Preserve anonymous insert-only access, save before notifying, distinguish saved requests
  from failures, and never expose provider details or secrets. No enrollment or mobile changes.
- Verify exact boundaries, expiry, privileges, blocked origins, validation, provider failures
  and the normal flow with local database and fake email. Run website regression checks.
- Require separate release approval for database, functions and website, and separate
  permission for a live submission. No changes to other security or app work.
