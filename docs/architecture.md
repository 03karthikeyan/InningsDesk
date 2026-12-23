# InningsDesk – System Architecture

## 1. Architectural Principles

1. **Event-sourced scoring integrity** — `BallEvent` documents are the single source of truth. `Innings` totals and `MatchState` snapshots are deterministically derived and recoverable by replaying the event log.
2. **Backend-authoritative calculations** — Official runs, wickets, legal deliveries, overs, extras, strike rotation, run rates, targets, and results are computed exclusively in the Node.js scoring engine.
3. **Integer legal balls** — Overs are never stored as floating-point decimals (avoiding `1.5 + 0.1 = 1.6` bugs). Legal balls are stored as integers (`legalBalls`) and formatted at display time (`Math.floor(n/6).${n%6}`).
4. **Idempotency & concurrency safety** — Every delivery request carries a client-generated `idempotencyKey` with a unique MongoDB index. Only one active scorer session is permitted per match at a time.
5. **Thin controllers, isolated domain logic** — Routes handle wiring, middleware handles validation/auth/errors, controllers coordinate HTTP/socket boundaries, and services hold domain rules and persistence.

## 2. Deployment Topology

```text
Browser (Mobile / Desktop)
   │
   ├── HTTPS (Static SPA) ──────────► Vercel (React + Vite)
   │
   ├── REST (/api/v1/*) ────────────► Render (Node.js + Express)
   └── WebSocket (/socket.io/*) ────► Render (Socket.IO Server)
                                            │
                                            ▼
                                      MongoDB Atlas
```

## 3. Core Data Models (Phase 2)

| Model | Purpose | Key Indexes |
| --- | --- | --- |
| `User` | Admin & Scorer accounts with bcrypt password hashes | `email` (unique) |
| `Match` | Teams, players, format, overs, toss, tennis-ball rules, status, `publicId`, assigned scorer | `publicId` (unique), `status`, `matchDate` |
| `Innings` | Batting/bowling team refs, cached totals, legal balls, extras breakdown, status | `(matchId, inningsNumber)` (unique) |
| `BallEvent` | Immutable delivery record with sequence number, batter/bowler IDs, runs, extras, wicket, commentary, `idempotencyKey` | `(inningsId, sequence)` (unique), `(matchId, idempotencyKey)` (unique) |
| `MatchState` | Latest projected live state snapshot for fast public reads & socket sync | `matchId` (unique) |
| `MatchCorrection` | Auditable log of every undo and edit operation with actor, reason, before/after state | `(matchId, createdAt)` |

## 4. API Surface (Versioned `/api/v1`)

- **System**: `GET /api/v1/health`
- **Auth** *(Phase 2)*: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/refresh`
- **Matches** *(Phase 3)*: `POST /matches`, `GET /matches`, `GET /matches/:id`, `PATCH /matches/:id`, `POST /matches/:id/start`, `POST /matches/:id/end`
- **Players** *(Phase 3)*: `GET /matches/:id/players`, `POST /matches/:id/players`, `PATCH /matches/:id/players/:playerId`
- **Scoring** *(Phase 4–5)*: `POST /matches/:id/innings/start`, `POST /matches/:id/score`, `POST /matches/:id/undo`, `POST /matches/:id/correct`, `POST /matches/:id/change-bowler`, `POST /matches/:id/change-striker`, `POST /matches/:id/end-innings`, `GET /matches/:id/scorecard`
- **Public** *(Phase 6–8)*: `GET /public/matches/live`, `GET /public/matches/:publicId`, `GET /public/matches/:publicId/scorecard`, `GET /public/matches/:publicId/commentary`

Standard response envelope:

```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": {},
  "meta": {}
}
```

## 5. Real-Time Protocol (Socket.IO – Phase 7)

- Room naming: `match:<publicId>` for public viewers, `match:<matchId>:scorer` for authorized scoring coordination.
- Server-emitted events only for official state changes:
  - `match:snapshot` — full authoritative snapshot upon join/reconnect
  - `match:ball` — new delivery event + updated `MatchState`
  - `match:correction` — undo/edit update + recomputed state
  - `match:innings_changed` — innings transition
  - `match:ended` — final result
- Public viewers never emit official score mutations.

## 6. Design System Tokens

| Token | Hex | Usage |
| --- | --- | --- |
| Primary Green | `#173D30` | Primary actions, scoreboard header, active brand accents |
| Secondary Green | `#245744` | Hover states, secondary scoreboard surfaces |
| Accent Lime | `#B9E889` | Live indicator highlights, high-contrast dark-surface accents |
| Main Background | `#F5F7F4` | Light-theme canvas |
| Dark Background | `#101B17` | Dark-theme canvas |
| Primary Text | `#18251F` | Primary readable text (light theme) |
| Secondary Text | `#738078` | Muted labels and metadata |
| Border | `#E2E8E3` | Crisp structural dividers |
| Success | `#16875B` | Completed / healthy / wicket-free positive feedback |
| Danger | `#D94343` | Wickets, destructive actions, error states |

Typography uses `Inter` with `font-variant-numeric: tabular-nums` for every numeric score, over, rate, and table column.

## 7. Security Baseline

- Helmet HTTP headers
- Explicit CORS allowlist shared between Express and Socket.IO
- Request body size limits (`1mb`)
- Global and auth-specific rate limiting
- Strict Zod validation on `body`, `query`, and `params`
- Centralized error handler that suppresses stack traces in production
- MongoDB Atlas with least-privilege credentials and env-only secrets
