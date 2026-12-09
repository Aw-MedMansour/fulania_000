# Architecture rules

- Username-only authentication maps normalized identifiers to the existing synthetic email domain for compatibility with existing accounts; signup succeeds only when Cloud Auth returns a session.
- Use the shared BrandLogo component for platform branding and global CSS semantic tokens for its appearance, so all pages use the same official image and theme.
- Keep platform media inside its homepage section and use only supplied screenshots for Studio, to avoid fictional product demonstrations.
- Display supplied Studio screenshots through the shared gallery with lazy-loaded images and accessible enlargement dialogs, so real interfaces remain inspectable on small screens.
- Enforce chat quotas atomically through the service-only database function before any paid search or AI call; the browser only reads status, so reloading or parallel requests cannot reset counters.
- Chat requires a verified signed-in user; the edge function rejects guests with 401 before any quota or AI call, so no anonymous spending is possible.- The app MCP server requires Supabase OAuth (auth.oauth.issuer with the direct project issuer) because every tool spends AI credits; never revert it to public.
- Books download only when `is_published` is true (admins bypass); public dictionary_v2 reads exclude `propose` entries so unreviewed words stay admin-only.
