# BOOM backend

This is the backend implementation of the architecture in `instruction/architecture/README.md`. It targets .NET 10 and keeps the API host, application use cases, domain entities, and PostgreSQL/AI adapters in separate projects.

## Projects

- `BOOM_WebApi`: HTTP and WebSocket endpoints, request handling, dependency injection, and the hosted pipeline worker.
- `Application/BOOM_PART.UseCase`: Parts query and DTO.
- `Application/BOOM_PIPELINE.UseCase`: submission workflow, HardGuard, deterministic costing, mutation, and application ports.
- `Domain`: framework-independent database/domain entities.
- `Infrastructure/DatabaseContext`: EF Core PostgreSQL context, migration, repository, store, and AI adapter.

## Build and run

From `backend/BOOM_HACKATHON_BACKEND`:

```sh
dotnet restore
dotnet build
dotnet run --project BOOM_WebApi
```

The API listens on `http://localhost:5130` when launched with the checked-in profile. Swagger is available in Development at `/swagger`.

Configure PostgreSQL with `ConnectionStrings__DbContext`, for example:

```sh
export ConnectionStrings__DbContext='Host=localhost;Database=boom;Username=postgres;Password=<local-secret>'
```

The initial migration creates the ten tables documented in `instruction/architecture/data/database-schema.md`. Apply migrations before using database-backed routes. One option is to start the host with `Database__ApplyMigrationsOnStartup=true`; migrations are not applied automatically by default.

Keep the OpenAI API key in the repository-root `.env` file, which Git ignores. On a fresh checkout, copy the root `.env.example` to `.env` and set `OpenAI__API_KEY`. Use `KEY=value` entries, `#` comments, and optional double quotes around values. The backend finds the nearest `.env` by walking up from its executable directory and loads it before creating ASP.NET configuration. Existing process environment variables take precedence. Restart the backend after editing `.env`; the file is not copied into build or publish outputs.

The OpenAI model remains in `OpenAI:MODEL` in `BOOM_WebApi/appsettings.json`, which defaults to `gpt-6.2-sol`. Override it with `OpenAI__MODEL` in `.env` or the process environment. Configure the base URL, timeouts, and mock fallback through the other `OpenAI__*` keys. Deployed environments can supply `OpenAI__API_KEY` directly without a `.env` file.

Without a provider key, the pipeline uses deterministic semantic and investigation fallbacks. Set `use_cached_ai: true` on a JSON submission to explicitly bypass provider calls. Provider failures use deterministic fallback only when that provider's `UseMockFallback` setting is enabled.

## API routes

- `GET /Parts?partId=&name=&partType=` — list parts with optional filters.
- `GET /api/health` — API and AI configuration status.
- `GET /api/scenarios` — checked-in scenario catalog.
- `POST /api/scenarios/mutate` — validate and mutate a baseline BOM.
- `POST /api/submissions` — create a JSON submission or multipart CSV submission; responds `202` with `submission_id` and `ws_url`.
- `GET /api/submissions/{id}` — read pipeline state.
- `POST /api/submissions/{id}/decision` — finance decision (`APPROVE` or `REJECT`, with `actor`).
- `GET /api/audit-logs` — finance audit entries.
- `GET /ws/pipeline/{id}` — WebSocket pipeline events.

Pipeline creation persists a queued state and returns immediately. A hosted worker runs HardGuard, semantic review, costing, optional variance investigation, and transitions successful submissions to `AWAITING_FINANCE`.

## Multipart CSV format

Send `baseline` and `proposed` as CSV files, plus `submitted_by` and optional `title`, `department`, `change_notes`, and `materiality_threshold_pct` form fields. Each file is limited to 2 MB and 5,000 records. The required header columns are:

```text
node_id,parent_node_id,part_id,revision,type,uom,qty_per
```

Use one stable `node_id` per BOM node and leave `parent_node_id` empty for the single root. Repeat a node row to include multiple routing operations; each operation uses `op_seq`, `op_name`, `setup_time_min`, `run_time_min`, `machine_time_min`, `labor_rate_per_hr`, and `machine_rate_per_hr`. Other supported columns include `part_name`, `scrap_rate`, `unit_price`, `standard_lot_size`, `material_spec`, `notes`, `work_center`, `labor_headcount`, `labor_overhead_pct`, warehouse profile columns prefixed `warehouse_`, and logistics columns such as `freight_mode`, `freight_cost_per_shipment`, `shipment_lot_size`, `customs_duty_pct`, `insurance_cost_per_unit`, and `origin_region`. Numeric values use invariant-culture decimal notation.

## Current security and deployment boundary

The API currently has no authentication scheme or endpoint authorization policy, matching the inspected architecture documentation. Protect finance decisions and other routes at a trusted gateway until an application identity and authorization contract is selected. Database migrations, provider data-retention policies, and production secret storage must be configured for the deployment environment.

## EFCore

dotnet ef migrations add InitialCreate --project Infrastructure\DatabaseContext\DatabaseContext.csproj --startup-project BOOM_WebApi\BOOM_WebApi.csproj --context MainDatabaseContext
dotnet ef database update --project Infrastructure\DatabaseContext\DatabaseContext.csproj --startup-project BOOM_WebApi\BOOM_WebApi.csproj --context MainDatabaseContext
