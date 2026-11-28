# Architecture rules

- Username-only authentication maps normalized identifiers to the existing synthetic email domain for compatibility with existing accounts; signup succeeds only when Cloud Auth returns a session.
- Use the shared BrandLogo component for platform branding and global CSS semantic tokens for its appearance, so all pages use the same official image and theme.
- Keep platform media inside its homepage section and use only supplied screenshots for Studio, to avoid fictional product demonstrations.
- Display supplied Studio screenshots through the shared gallery with lazy-loaded images and accessible enlargement dialogs, so real interfaces remain inspectable on small screens.
- Enforce chat quotas atomically through the service-only database function before any paid search or AI call; the browser only reads status, so reloading or parallel requests cannot reset counters.
- Identify member chat quotas by verified user ID and guest quotas by a server-signed expiring ticket backed by an HMAC of the gateway network address; this preserves guest counters across preview proxy connections without trusting browser-chosen identifiers.