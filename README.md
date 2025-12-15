# Dual-Agent Forge

Cyberpunk UI where a proposer agent drafts code, a critic agent reviews and tests, and both converse live via streaming. Backend uses OpenAI (chat completions, SSE) and frontend is Vite/React.

## Stack
- Frontend: React + Vite (streaming SSE client, cyberpunk theme)
- Backend: Node/Express + OpenAI SDK
- Runtime: Docker + docker-compose

## Quick start (Docker)
1) Prereqs: Docker + Docker Compose.
2) From repo root: `docker-compose up -d --build`
3) Open UI: http://localhost:4174 (API: http://localhost:8080)
4) Paste your OpenAI API key in the UI field.
5) Click “Talk to Agents” (edit the prompt if you like). Streaming rounds run until critic score >= 95 or rounds are exhausted.

## Controls
- API key: required; sent as `x-api-key` header to the backend.
- Talk to Agents: starts a multi-round streamed exchange.
- Save history: exports current timeline + recent runs as JSON.
- Reset: clears prompt, active run state, and history lists in UI memory.

## Environment
- Backend expects OpenAI API key via `x-api-key` header (UI provides). If you prefer env-based keys, wire `OPENAI_API_KEY` in `server/src/index.js`.

## Development (optional)
- Server dev: `cd server && npm run dev` (port 8080)
- Client dev: `cd client && VITE_API_URL=http://localhost:8080 npm run dev` (port 5173 default)

## Notes
- Streaming endpoint: `POST /api/exchange/stream` (SSE) supports `maxRounds` and `targetScore`.
- Health: `GET /api/health`.
- Default sample prompt: logistic regression on Iris; change freely in the UI.
