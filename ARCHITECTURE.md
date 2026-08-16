# GDR Architecture

## 1. System overview

Global Distribution Runtime (GDR) is a Next.js App Router application that presents an interactive command-and-control workspace over a hierarchical operational ontology. The browser owns the live node graph, selection, panel state, generated snapshot metadata, and mutations produced by the AI terminal. The server provides a narrow Gemini proxy and a deterministic no-key fallback.

The application currently has no database, authentication layer, background worker, cross-session persistence, or user account system. Reloading the page restores the initial ontology from `lib/ontology.ts`.

```mermaid
flowchart LR
    Operator[Operator] --> Dashboard[Dashboard shell]
    Dashboard --> C2[C2Provider]
    C2 --> Tree[Tree navigation]
    C2 --> Sphere[Operation sphere]
    C2 --> Inspector[Inspector]
    C2 --> Terminal[Terminal]
    Sphere --> Geo[Geographic projection]
    Sphere --> Digital[Digital projection]
    Sphere --> Physical[Physical projection]
    Sphere --> Ontology[Ontology projection]
    Sphere --> Knowledge[Knowledge Space projection]
    Terminal -->|POST JSON| API[/api/gemini/chat]
    API -->|API key present| Gemini[Google Gemini]
    API -->|API key absent| Offline[Offline response]
    API -->|token required| Auth[HERMES_API_TOKEN auth]
    Gemini --> Normalize[Response normalization]
    Offline --> Normalize
    Auth --> Normalize
    Normalize --> Terminal
    Terminal -->|validated actions| C2
```

## 2. Runtime boundaries

### Browser boundary

`app/page.tsx` is a client component and mounts `C2Provider` around the dashboard. It owns top-level presentation state such as the active projection and whether the tree, inspector, or terminal is open. `C2Provider` owns operational state shared by those surfaces.

Browser-owned state includes:

- The current `Record<string, NodeData>` hierarchy.
- The active node ID.
- Overlay opacity.
- Command palette and shortcut modal visibility.
- Node logs, metrics, statuses, and snapshot artifacts created during the session.
- Projection-specific UI state such as digital layout and zoom.
- Terminal conversation and local command history.

### Server boundary

`app/api/gemini/chat/route.ts` is the only server-side AI boundary. It:

1. Parses and validates the request.
2. Enforces model and payload limits.
3. Returns a local offline response when no API key exists.
4. Sends the current hierarchy and conversation to Gemini when configured.
5. Requests structured JSON output.
6. Normalizes the response and drops malformed or unsupported actions.

The server never executes C2 actions. It returns proposed actions to the browser, where they are validated again and executed by `C2Provider`.

`app/health/route.ts` exposes `GET /health` as a shallow production liveness check. It returns a non-cacheable JSON response from the Next.js server process and intentionally avoids Gemini, browser-owned state, and ontology mutation paths.

### Build/deployment boundary

Next.js produces a standalone server because `next.config.ts` sets `output: "standalone"`. After `next build`, the Bun `postbuild` lifecycle invokes `scripts/prepare-standalone.mjs`. That script copies `.next/static` and, when present, `public/` into `.next/standalone` so the packaged server can serve browser assets.

Production starts with:

```powershell
node .next/standalone/server.js
```

The `bun run start` script runs that command with the Bun runtime in this checkout.

## 3. Application composition

```text
app/layout.tsx
└── app/page.tsx
    └── C2Provider
        └── GDRDashboardContent
            ├── TimeSyncOverlay
            ├── OperationSphere
            │   ├── GeoMapOverlay
            │   ├── DigitalDataFlowPaths
            │   ├── NodeHeartbeatRing / LiveEkgWaveform
            │   ├── PhysicalHardwareView
            │   ├── OntologyGraphView
            │   └── KnowledgeSpaceView
            ├── TreeNav              (dynamic import)
            ├── Inspector            (dynamic import; Recharts)
            ├── TerminalChatbox      (dynamic import; React Markdown)
            ├── CommandBar
            └── KeyMapModal
```

The tree, inspector, and terminal are dynamically imported because they are closed on first paint. This keeps Recharts and React Markdown out of the initial client bundle.

## 4. Domain model

### `NodeData`

`lib/ontology.ts` defines the primary domain object:

```ts
type NodeData = {
  id: string;
  label: string;
  type: string;
  status: NodeStatus;
  metrics: Record<string, string | number>;
  logs: string[];
  parentId: string | null;
  childrenIds: string[];
  description?: string;
  geo?: GeoLocation;
  artifacts?: NodeArtifact[];
  physicalSpec?: PhysicalSpec;
};
```

Supported statuses are:

- `ONLINE`
- `OFFLINE`
- `STANDBY`
- `SYNCED`
- `FLOWING`
- `EXECUTING`
- `STABLE`

The initial graph is rooted at `earth` and drills through regional, city, facility, workstation, environment, repository, runtime, actor, event, and execution nodes. Parent/child references are stored in both directions for efficient navigation and rendering.

### Health derivation

`lib/health.ts` derives display health rather than storing a second health field:

- Critical: `OFFLINE` or more than 50 dropped events.
- Warning: `STANDBY`, latency over 100 ms, or load over 85 percent.
- Healthy: all other states.

This derived result controls heartbeat, badge, ring, and glow styling.

### Snapshot artifacts

`components/c2/SnapshotUtility.ts` creates a 1280 by 720 PNG data URL in the browser. The artifact is attached to the active node in memory with projection, timestamp, dimensions, and summary metadata. Snapshots are visual simulations generated on a canvas; they are not server-side screenshots or persisted files.

## 5. State and mutation model

`C2Provider` exposes state and mutations through `useC2()`.

```mermaid
flowchart TD
    UI[UI event or terminal action] --> Normalize[Validate and normalize]
    Normalize --> Pure[Pure mutation helper]
    Pure -->|rejected| Message[Return exact failure message]
    Pure -->|accepted| Commit[Commit nodesRef and React state]
    Commit --> Render[Re-render consumers]
```

`nodesRef` and `activeNodeIdRef` mirror React state. They allow multiple actions returned in one AI response to observe mutations from earlier actions in that same sequence.

Pure helpers in `lib/c2Actions.ts` provide:

- Node status normalization.
- Action shape normalization.
- Metric-record validation.
- Node ID sanitization.
- Safe node creation.
- Recursive subtree deletion and parent-link repair.

The root node cannot be deleted. Creating a node requires an existing parent and a unique sanitized ID. Deleting an active node returns focus to `earth`.

## 6. Projection architecture

`OperationSphere` accepts the complete node map, active node ID, selection callback, and optional externally controlled projection.

### Geographic

`GeoMapOverlay` renders prebuilt tactical views at global, continental, Pacific Northwest, Portland, and facility scales. It derives the visible level from the selected node and its geographic metadata. Map style and manual zoom offset remain local to the component.

### Digital

The digital view renders the active node, parent, and children as either a radial or Cartesian grid layout. `DigitalDataFlowPaths` draws animated parent, child, and sibling connections from calculated node positions. Zoom is constrained to 0.5 through 1.8.

### Physical

The physical projection renders rack, blade, power, cooling, and hardware information from `physicalSpec` and node metrics. It is a visualization of node metadata, not a hardware-control interface.

### Ontology

The ontology projection renders relationship cards and hierarchical context from the same `NodeData` graph used by every other view.

### Knowledge Space

The Knowledge Space projection renders a curated, non-sensitive discovery layer that links records back to live ontology nodes. It is loaded only when requested, preserving the base dashboard's initial-load behavior. Content in `lib/knowledge.ts` is curated metadata with no authority over live node state.

No projection owns or mutates an independent copy of the ontology.

## 7. Terminal and AI flow

### Local commands

`TerminalChatbox` handles these commands without calling the API:

- `/help`
- `/nodes`
- `/select <nodeId>`
- `/clear` or `/cls`

Other prompts are sent to `/api/gemini/chat` with conversation history, selected node, full node state, and selected model.

### Request contract

```ts
type ChatRequest = {
  messages: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  currentNodeId?: string;
  nodesState?: Record<string, NodeData>;
  model?: string;
};
```

Limits enforced by the route:

- 1 to 50 messages.
- Maximum 10,000 characters per message.
- Maximum 250,000 characters for serialized node state.
- Model must be in the server allowlist.
- Optional `HERMES_API_TOKEN` authentication: if the environment variable is set, requests must include `Authorization: Bearer <token>`.
- Rate limit: `HERMES_CHAT_RATE_LIMIT_PER_MINUTE` requests per minute per IP (default 30).
- Server-side Gemini timeout: `HERMES_GEMINI_TIMEOUT_MS` milliseconds (default 20000).

Accepted model IDs are currently:

- `gemini-3.7-flash`
- `gemini-3.5-flash`
- `gemini-3.1-pro-preview`
- `gemini-3.1-flash-lite`

### Response contract

```ts
type GeminiTerminalResponse = {
  text: string;
  actions: Array<{
    type: string;
    payload: Record<string, unknown>;
  }>;
};
```

Accepted action types:

| Action | Purpose |
| --- | --- |
| `SELECT_NODE` | Change active focus to an existing node. |
| `UPDATE_STATUS` | Set a node to a supported status. |
| `UPDATE_METRICS` | Merge validated string/number telemetry. |
| `ADD_LOG` | Add a bounded log entry. |
| `CREATE_NODE` | Add a validated child under an existing parent. |
| `DELETE_NODE` | Delete a non-root node and its descendants. |
| `EXECUTE_DIAGNOSTIC` | Record a deterministic diagnostic result. |

The API normalizes model output once. `executeAction` validates it again before changing state. Unsupported actions are reported as rejected rather than counted as successful.

### Offline behavior

When `GEMINI_API_KEY` is missing, the route returns HTTP 200 with a local terminal message and an empty action list. This keeps the UI usable for local development and demonstrations without transmitting data externally.

## 8. Keyboard and interaction model

Global shortcuts are implemented in `app/page.tsx`. Single-key shortcuts are ignored while focus is in an input, textarea, or editable element.

| Shortcut | Result |
| --- | --- |
| `Ctrl/Cmd + K` or `/` | Open command palette. |
| `?` | Toggle shortcut guide. |
| `1` or `G` | Geographic projection. |
| `2` or `D` | Digital projection. |
| `3` or `P` | Physical projection. |
| `4` or `O` | Ontology projection. |
| `T` | Toggle hierarchy tree. |
| `I` | Toggle inspector. |
| `C` or backtick | Toggle terminal. |
| `S` | Capture snapshot artifact. |
| `R` | Reset the ontology. |
| `Escape` | Close menus and global modals. |

The command palette also exposes node selection, projection changes, panel toggles, snapshots, opacity controls, reset, and shortcut help.

## 9. Styling system

The app uses Tailwind CSS 4 with theme variables declared in `app/globals.css`. Core tokens cover:

- Void, obsidian, card, hover, and structural surfaces.
- Amber, emerald, indigo, blue, and red operational states.
- Primary, secondary, and muted text.
- Sans and monospace font families supplied by `next/font`.

`Plus Jakarta Sans` is the primary UI face and `JetBrains Mono` is used for terminal and telemetry surfaces. Shared utilities include `panel-bg`, `glass-panel`, and `border-structural`.

## 10. Validation and tests

The current unit suite runs with Bun test so it works in this Bun-managed checkout without requiring a separate Node installation.

`tests/c2Actions.test.ts` verifies:

- Recursive subtree deletion.
- Parent-link repair.
- Duplicate and missing-parent rejection.
- Status and action normalization.
- Unsupported-action rejection.

`tests/geminiResponse.test.ts` verifies:

- The offline response contract.
- Unsupported model-action filtering.

`tests/healthRoute.test.ts` verifies:

- `GET /health` returns 200 with expected JSON shape.
- Response includes `Cache-Control: no-store`.

`tests/geminiRoute.test.ts` verifies:

- Request validation (messages, node state size, model allowlist).
- Optional `HERMES_API_TOKEN` authentication.
- Rate limiting behavior.
- Request size guards.
- Timeout configuration.
- Offline fallback when `GEMINI_API_KEY` is absent.

TypeScript, ESLint, Bun audit, and the production build form the rest of the validation gate.

## 11. Current constraints and extension points

Current constraints:

- All operational mutations disappear on reload.
- There is no authentication or authorization boundary.
- The full serialized node graph is included in AI requests.
- Snapshots are kept as in-memory data URLs.
- The geographic layer is a purpose-built visualization rather than a general map provider.
- Tests focus on critical pure logic; component and end-to-end coverage are limited.

Natural extension points:

- Add persistence behind a repository/service boundary while keeping `C2Provider` as the UI adapter.
- Add authentication and action authorization before enabling shared or remote mutation.
- Version the action contract if external agents begin producing actions.
- Add component and browser tests for projections, shortcuts, and terminal execution.
- Split larger projection implementations into separately loaded modules if the initial bundle grows.
- Introduce a typed server-side node summary if the hierarchy exceeds the current request limit.

Any such change should preserve the validation layers and pure mutation helpers described above.

## UI integration boundaries

The mature UI layer is intentionally decomposed from the runtime core:

- lib/projections.ts owns the shared projection union used by UI, artifacts, and snapshots.
- lib/knowledge.ts contains sanitized curated metadata; it has no authority over live node state.
- KnowledgeSpaceView and MiniMap are presentation modules wired to the stable C2Provider.
- C2Provider owns bounded transient UI state: search focus, recent navigation traces, and browser-session layout snapshots.
- lib/health.ts exposes independent connectivity health and resource-pressure signals. Resource pressure must not change health classification.
- Layout pinning and resource-load writes stay behind validated C2 context methods and the terminal action allowlist.

Do not import DGR2's API route, build configuration, state provider, or synthetic telemetry stream. Keep the production API contract, request validation, dynamic imports, and DGR's valid SVG coordinate strategy authoritative.