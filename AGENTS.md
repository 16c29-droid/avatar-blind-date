<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- No accounts: the browser keeps a random token in localStorage and sends it to every server function; the server maps it to a player. Why: the owner wants no sign-up, and anonymous auth is not allowed.
- Dating tables have RLS on with no policies; only server functions in `src/lib/dating.functions.ts` (admin client in `dating.server.ts`) touch them, after checking the token and room membership. Why: without sign-in, RLS cannot tell players apart.
- Realtime is data-free `ping` broadcasts on public topics `room:<roomId>` and `queue:<playerId>`, sent by DB triggers; clients refetch through server functions. The exceptions are two client-to-client events on `face:<roomId>`: `expr`, which carries only the expression numbers listed in `src/lib/expression.ts`, and `rtc`, which carries WebRTC signalling (a random session number, SDP, ICE). Never put chat, profile or camera image data in a broadcast, and never send a player id to the other player. Why: public topics can be joined by anyone who knows the name.
- The only camera video that leaves the device is the canvas stream built in `src/components/FaceLink.tsx`: every detected face is painted over in the same task that draws the frame, and frames without a face are blanked. Never add the raw camera track to the peer connection. Why: faces stay hidden until the selfie reveal.
- Pairing and O/X writes go through the SQL functions `join_queue` and `submit_choice`. Why: they must be atomic.
- `@mediapipe/tasks-vision` loads only through `import()` inside an effect (`src/components/FaceLink.tsx`), and `WASM_URL` there carries the installed package version. Why: the library is browser-only and its wasm must match the JS.
