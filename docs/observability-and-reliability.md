# Observability and reliability

Boutq exposes these machine-readable health endpoints:

- `GET /api/health/live` confirms that the Worker can serve requests. It performs no dependency calls.
- `GET /api/health/ready` verifies the production database path with a three-second timeout. It returns HTTP `503` when the dependency is unavailable.
- `GET /api/health/release` identifies the deployed build without caching.

These endpoints do not return credentials, tenant data, database URLs, or provider payloads. Health responses are never cached.

Scheduled tasks run in isolated failure boundaries. Non-idle work, failures and periodic heartbeats are recorded in `system_health_events` when the database is reachable. A failure in one task does not skip the remaining tasks. The super-admin health page checks the latest record for each of eight expected services, distinguishes missing and stale heartbeats, and independently reads up to 200 non-healthy events in the last day. Readiness retries transient failures once and displays an unavailable state if it cannot verify the dependency.

## Browser errors

`POST /api/health/browser-error` accepts anonymous same-origin JSON of at most 1 KB. Reports consist only of a build UUID, predefined area, kind and source categories, and a standalone-display flag. No raw error messages, stack traces, tenant or customer identifiers, URL paths, or credentials are sent in the report. Reports are logged as `browser_error` with a server-generated correlation ID and never stored in the application database. The browser deduplicates and limits reports per document; the Worker limits reports per client and per isolate in a one-minute window. These limits are best effort, not a distributed rate limiter.

## Recommended monitors

Configure an external uptime monitor against `/api/health/live` every minute and `/api/health/ready` every five minutes. Alert only after two consecutive failures to avoid noise from a transient network event.

Create Cloudflare log alerts for `request_failed`, task events ending in `_failed`, and repeated `health_event_persist_failed`. Use the returned request ID when investigating a customer report.

After deployment, add edge rate limiting for the browser-error endpoint and alerts on repeated `browser_error` events grouped by build, area and kind. Prioritize checkout, payment and application-boundary failures over isolated handled errors. Do not treat browser reports as authenticated evidence; correlate spikes with release changes and server logs. These external monitors and alerts are deployment configuration, not provisioned by the application.

Linked Supabase migration and grant checks retry transport/provider interruptions at most twice. A credential failure, SQL error or failed drift/grant assertion still fails the check.

## Retention and incident response

The service-role-only function `prune_system_health_events(30)` keeps 30 days by default and rejects retention shorter than 7 or longer than 365 days. The existing daily maintenance schedule invokes it automatically. For an incident, preserve the relevant rows before pruning, identify the affected correlation ID, and follow the rollback and database recovery runbooks.
