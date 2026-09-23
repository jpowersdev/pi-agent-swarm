# Agent swarm web

A private Foldkit chat UI for the `pi-agent-swarm` session API. The frontend uses a Vite development proxy for `/api`, so the browser never connects directly to PostgreSQL or Effect Cluster.

From the monorepo root, run the backend and web app in separate terminals:

```sh
nix develop path:. --command pnpm api
pnpm web:dev
```

Open <http://127.0.0.1:5173/>. Start a conversation, send a prompt, watch live assistant messages and tool activity, or abort. The API supplies authoritative history projected from Pi's JSONL on refresh; SSE frames are ephemeral. The current UI is local-only and has no production static hosting or authentication.

Checks: `pnpm --filter web format`, `pnpm web:check`.
