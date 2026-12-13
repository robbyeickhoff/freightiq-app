# Secure mobile login storage

Approved December 12, 2026 for local implementation and testing. This is a separate
follow-up to Authentication V2 and Biometric Access V1. Supabase remains the session authority.

- Protect Supabase's persisted auth values on iOS and Android, including refreshed sessions.
  Keep existing account, local test and recording namespaces. Keep web behavior unchanged.
- Use the existing Expo Crypto and SecureStore modules. Encrypt the session with AES-GCM,
  bind it to its storage name, and store only the small encryption key in device-protected
  storage. Allow use after first unlock without extra biometric prompts.
- Migrate the existing login in place. Verify the key and decryption before replacing the
  old value. Serialize access, never write a plaintext fallback, and clear protected
  credentials on logout. Missing keys or damaged ciphertext cannot authorize access.
- Verify with synthetic existing sessions, offline reads, refresh, sign-out, restarts,
  interruption, and failure cases before testing the existing Dev login on a phone.
  Verify App Lock and driving alerts on devices before release.
- Excludes changes to the login UI, server, App Lock, route and manifest storage,
  background task behavior, signing, builds, distribution and deployment.
