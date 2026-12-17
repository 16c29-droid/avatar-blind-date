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
- Realtime is data-free `ping` broadcasts on public topics `room:<roomId>` and `queue:<playerId>`, sent by DB triggers; clients refetch through server functions. The one exception is the client-to-client `expr` event on `face:<roomId>`, which carries only the seven expression numbers from `src/lib/expression.ts`. Never put chat, profile or camera image data in a broadcast, and never send a player id to the other player. Why: public topics can be joined by anyone who knows the name.
- Pairing and O/X writes go through the SQL functions `join_queue` and `submit_choice`. Why: they must be atomic.
- `@mediapipe/tasks-vision` loads only through `import()` inside `startFaceTracker` (`src/lib/face-tracker.ts`, called from effects), and `WASM_URL` there carries the installed package version. A build with `VITE_MEDIAPIPE_BASE` loads the wasm and model from that path instead of the CDN (used by `local-server/`). Why: the library is browser-only and its wasm must match the JS.
- Live2D files (model, Cubism Core, patched renderer) live in `public/live2d/`, which is git-ignored, and load as globals in `src/components/Live2DAvatar.tsx`. Why: both models' terms forbid re-uploading their files, and Cubism Core is Live2D's proprietary code. Build them on each machine with `python3 scripts/setup-live2d.py` (see the script); where they are missing the app hides the Live2D characters (`src/lib/live2d-availability.ts`).
