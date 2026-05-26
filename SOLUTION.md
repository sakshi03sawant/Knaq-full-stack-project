# Knaq — IoT Alert Triage & Resolution Solution Documentation

This document answers all design, architecture, and technology questions related to our submission for the Full-Stack IoT Alert Triage & Resolution System.

---

## 1. Storage Choice & Schema Reasoning

We selected **SQLite** via **Prisma ORM** as our storage engine.

### Rationale:
- **Zero Configuration**: SQLite is entirely file-based, making it highly portable. It works out of the box during development, testing, and inside Docker containers without needing to run an external database server (like Postgres or MySQL).
- **Type Safety**: Prisma generates precise TypeScript definitions from our schema, reducing database-querying bugs.
- **Compound Modeling**: Since Knaq handles two distinct data access patterns (high-volume time-series readings and transactional triage updates), we modeled them in relational tables:
  1. `Reading`: Append-only rows recording raw values and breach flags.
  2. `Alert`: Transformed transactional rows tracking human workflows, assignees, and resolution descriptors.
  3. `TimelineEvent`: History tracking that links directly to alerts.
  4. `MessageHash`: Tracks processed message hashes to prevent duplication.

### Timestamps Note:
Prisma 7 was configured with `Int` representations for all timestamps instead of standard JavaScript `BigInt` to bypass `JSON.stringify` serialization limitations without writing complex custom serializers. Because epoch milliseconds safely fit within the `Number.MAX_SAFE_INTEGER` bounds (up to ~year 287396), standard JavaScript numbers are fully correct and safe.

---

## 2. Ingest, Validation, & Flagging

We implemented a robust ingestion process in `api/src/ingest.ts` which handles the following edge cases:

- **Malformed Messages**: If a message lacks `device_id`, `message_type`, or has a null/undefined timestamp, it is flagged as malformed, logged, and skipped.
- **Timestamp Normalization**: Some timestamps in `sensor_messages.json` were passed as ISO strings (e.g., `"2026-02-11T10:30:00Z"`). We parse both numeric epochs and ISO strings, converting them to epoch milliseconds.
- **Duplicate Prevention**: We calculate a SHA-256 hash of the normalized JSON payload (sorted keys, lowercase strings) for every message. We query the `MessageHash` table before insertion; if the hash exists, it is ignored. This ensures zero data duplication even on script restart.
- **Expected Reading Types**: Telemetry fields are validated against the device's registered `reading_types` array. Unexpected input names log warnings (e.g., `Device ELV-002 received unexpected reading type: temperature`).
- **Threshold Ingestion**: If a reading value exceeds `${input_name}_high` or falls below `${input_name}_low`, we:
  1. Flag the reading (`is_breached: true`).
  2. Automatically instantiate a corresponding `Alert` in the `new` status.
  3. Avoid alert queue spam by checking if an active alert (`new` or `acknowledged`) of that type already exists for the device.
- **Recovery Linkage**: When a `recovery` message arrives, we search for the most recent active alert for that device and alert type and append a `TimelineEvent` to it. The alert remains open for human verification but shows the recovery status automatically.

---

## 3. API Design & Correctness

### Multi-Tenancy
We implemented a Bearer Auth token system. At startup, the API seeds 6 users across 3 companies (Brookfield Properties, Hines, Mitsui Fudosan) with static tokens (e.g., `token-alice`, `token-david`).
An authentication middleware (`authenticateToken`) intercepts requests:
- Resolves the token to a user profile.
- Restricts all listing queries (`GET /alerts`, `GET /devices`, `GET /users`) to the user's company (e.g., `where: { company: user.company }`).
- Prevents cross-tenant actions. For example, assigning an alert to a user in a different company returns `400 Bad Request`.

### Timezone Correctness
For `GET /devices/:id/readings?start=<ISO>&end=<ISO>`, we:
1. Lookup the device timezone (e.g., `America/New_York` or `Asia/Tokyo`).
2. Parse the local timezone start and end ISO parameters into UTC epoch milliseconds using `luxon`.
3. Filter readings based on the UTC range.
4. Convert UTC timestamps back to the device's local offset before responding, returning both raw millisecond timestamps and ISO-8601 strings.

---

## 4. Status Transition Enforcement

Status state transitions are enforced strictly on the server-side inside `api/src/server.ts` to maintain database integrity:
- **Acknowledge**: Allowed only if status is `new`. Transitions to `acknowledged`.
- **Assign**: Allowed in any non-terminal status (`new` or `acknowledged`).
- **Resolve**: Allowed only if status is `acknowledged`. Transitions to `resolved`.
- **Dismiss**: Allowed only if status is `new` or `acknowledged`. Transitions to `dismissed`.
- **Reopen**: Allowed only if status is `resolved` or `dismissed`. Transitions back to `acknowledged`.
- **Notes**: Custom note comments are allowed in any status.

If an invalid state transition is requested (e.g., trying to resolve an alert directly from `new` status), the server immediately rejects the request with `409 Conflict` and returning a detailed validation message.

---

## 5. Frontend Architecture & State Management

- **Server Cache (RTK Query)**: We use RTK Query for data fetching. Endpoints are cached and utilize cache invalidation tags (`providesTags` and `invalidatesTags`). For instance, executing `/resolve` invalidates the `Alert` and `Stats` tags, forcing automatic updates to the queue page and charts.
- **Client State (Redux Slice)**: We track client-side UI configurations (light/dark mode toggle and the current active user auth token) in a central `uiSlice.ts`.
- **Form Handling**: The Resolution form uses **Formik** and **Yup** validation, enforcing required fields (Resolution Type, Root Cause, Action Taken) and validating input formats (such as positive integers for time spent) before submission.
- **Tenant Switcher**: We placed a dropdown menu in the layout header that swaps the active Redux token. Changing users instantly updates the Bearer auth headers, triggering RTK Query refetches and showing the company-scoped view for the new user.

### Source of Truth & Update Strategy:
- **Server as the Source of Truth**: The server database remains the single source of truth for alert states to prevent state drift and to enforce the status transition state machine.
- **Pessimistic Updates with Cache Invalidation**: For all triage actions (`acknowledge`, `assign`, `resolve`, `notes`, `dismiss`, `reopen`), we utilize pessimistic updates. The UI waits for the server's HTTP confirmation before transitioning states or clearing forms. This is deliberate: because the server enforces strict transitions (e.g., returning `409 Conflict` if another operator acknowledges or resolves the alert first) and multi-tenancy constraints, an optimistic UI update could present incorrect states to the user if a request is rejected.
- **Auto-refetching**: When a mutation succeeds, RTK Query's tag invalidation automatically refetches the affected queries (`Alert` and `Stats`), updating the Queue and Analytics screens instantly.

---

## 6. Trade-offs & Future Improvements

### Trade-offs:
1. **SQLite Database**: While SQLite is perfect for development, a production system would utilize a robust distributed database (like PostgreSQL or TimescaleDB) to handle high-frequency time-series data.
2. **Synchronous Ingestion**: Ingestion is run as a single process. In production, this would be decoupled into a message broker (RabbitMQ/Kafka) and asynchronous worker nodes.

### If we had another week, we would:
1. **Implement Anomaly Detection**: Analyze recent reading trends to flag anomalies even when values are within threshold limits (e.g. erratic current spikes).
2. **Real-time updates**: Add WebSockets / Server-Sent Events (SSE) so new alerts pop up in the queue instantly without manual polling.

---

## 7. AI Tool Disclosure

I used AI tools such as ChatGPT, Claude, and Gemini as development assistants during the project. They were primarily used for brainstorming implementation approaches, reviewing architecture ideas, generating small boilerplate snippets, and accelerating repetitive tasks such as form validation patterns, Prisma model drafting, and UI component scaffolding.

All major engineering decisions - including the database schema design, ingestion pipeline behavior, duplicate-detection strategy, multi-tenant access control, timezone handling, API behavior, state-transition enforcement, and frontend integration - were implemented, validated, and refined manually.

AI tools helped speed up iteration and reduce repetitive coding overhead, but the final architecture, debugging, integration, and system behavior decisions were fully reviewed and owned by me.
