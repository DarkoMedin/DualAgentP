# Using this repo on GitHub

Welcome to Dual-Agent Forge. This guide is for visitors browsing the repository on GitHub.

## What it is
Two agents (Proposer + Critic) collaborate: proposer drafts code, critic reviews/tests, and both converse via streaming SSE. A cyberpunk React frontend and Node/Express + OpenAI backend run together in Docker.

## Run with Docker (recommended)
```bash
git clone <this-repo>
cd <repo>
docker-compose up -d --build
```
- UI: http://localhost:4174
- API: http://localhost:8080
- Paste your OpenAI API key in the UI, then click “Talk to Agents”.

## Run without Docker
- Server: `cd server && npm install && npm run dev`
- Client: `cd client && npm install && VITE_API_URL=http://localhost:8080 npm run dev`

## API surface
- `GET /api/health` – sanity check.
- `POST /api/exchange/stream` – SSE multi-round run. Headers: `x-api-key: <your-key>`. Body: `{ prompt, previousCode?, maxRounds?, targetScore? }`.

## UI tips
- “Talk to Agents” starts streaming rounds until the critic scores >= target or rounds are exhausted.
- “Save history” downloads the current timeline + recent runs as JSON.
- Timeline shows prompt, proposer, critic, and tests in order; live auto-scroll keeps the newest turn visible.

## Safety and keys
No keys are stored server-side. The UI sends your key as `x-api-key`. If you prefer env-based keys, you can adapt `server/src/index.js` to read `process.env.OPENAI_API_KEY`.

## Issues / PRs
- Bug reports: include OS, Node/Docker versions, repro steps, and logs.
- PRs: keep changes scoped; add a short summary and test notes.
