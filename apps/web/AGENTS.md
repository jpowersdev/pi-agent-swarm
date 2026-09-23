# Agent Development Notes

This is a Foldkit app. Read [`FOLDKIT.md`](./FOLDKIT.md) before writing any code in this project. It covers the architecture, the APIs, and the conventions the project is built on.

Foldkit owns `FOLDKIT.md` and replaces it whole on upgrade. This file is yours. Anything you want an agent to know about this project goes below, where an upgrade won't touch it.

`FOLDKIT.md` reads the line below to decide whether it has already offered to vendor the Foldkit source. Leave it in place.

subtree_prompted: false

## Project Notes

- Read `../../README.md` (Session API and Foldkit chat UI) before changing conversation behavior. The server owns Pi JSONL and projects `/sessions/:id/history`; the browser renders that projection and treats SSE as ephemeral.
- Keep `src/domain/session.ts` aligned with the HTTP schemas in `../../src/SessionApi.ts` and the live frames in `../../src/SessionEvents.ts`. Browser requests stay relative to `/api` through the Vite proxy.
