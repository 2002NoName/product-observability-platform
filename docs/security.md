# Security Model

Navigation: [README](../README.md) | [Stack](stack.md) | [API](api.md) | [Data Model](database.md) | [Observability](observability.md) | [Operations](manual.md)

## Configuration and secrets

Runtime configuration is supplied through environment variables. Local `.env` files are excluded from version control, while `.env.example` files document safe defaults and variable names.

The failure-simulation header is accepted only when `ENABLE_FAILURE_SIMULATION=true`; it is enabled by default in the local Compose configuration for diagnostics and should remain disabled in deployed environments.

## Input validation

The web client validates form data with Zod before sending a request. The API validates every query parameter and mutation body independently. JSON request bodies are limited to 32 KB; product fields also have explicit length, numeric, and range limits.

## HTTP protections

- Helmet provides baseline security headers.
- CORS accepts only the origins configured through `CORS_ORIGIN`.
- Express rate limiting allows 120 requests per client per minute.
- No endpoint returns stack traces or internal runtime details.

## Logging

API logs use structured JSON with ECS-aligned `log.level` and `event.outcome` fields:

- `event.outcome: success`: completed API responses below HTTP 400.
- `event.outcome: failure`: failed API requests and process-level failures.

Filebeat decodes the JSON payload before indexing it in Elasticsearch. The Filebeat registry is stored in a Docker volume so restarts do not re-ingest previously processed log lines. The API dashboard filters `service.name: crud-api`; the Docker Runtime dashboard filters the project container names.

## Client metadata and geolocation

Completed API request logs include `client.ip`, `user_agent.name`, `user_agent.version`, and `user_agent.os.*`. Elasticsearch enriches public `client.ip` values with `client.geo.*` through the `crud-api-geoip` ingest pipeline.

For local observability, Docker and loopback addresses are randomly assigned to a curated set of Polish cities. `TRUST_PROXY=false` is the safe local default: Express uses the direct peer address and ignores client-controlled forwarding headers. When the API runs behind a trusted reverse proxy, set `TRUST_PROXY=true` so Express uses the forwarded client address. Enable it only when the proxy removes client-supplied forwarding headers.

Client IP addresses, User-Agent values, and server-side stack traces are operational metadata. Access to Kibana and log retention should be restricted according to the environment's privacy and data-retention policy. Stack traces are logged for diagnostics and are not returned by API responses.

## Supply-chain controls

Gitleaks scans the complete Git history for committed secrets. CodeQL analyzes JavaScript and TypeScript and publishes findings to GitHub Code Scanning. Dependency audits and frontend/backend tests and builds run in the unified CI workflow. After successful CI on `main`, the image workflow builds OCI archives, scans their extracted OCI layouts with Trivy, and generates CycloneDX SBOMs. Fixable HIGH/CRITICAL findings fail the image gate. Reports and SBOMs are uploaded even on failure; only passing images are signed with keyless Cosign/Sigstore and uploaded with their bundles. Images are not published to GHCR. GitHub OIDC supplies the short-lived signing identity; no private signing key is stored in repository secrets.

The workflows provide build/lint, tests, dependency audit, Gitleaks, CodeQL, Trivy, SBOM, and Cosign checks as described in [cicd.md](cicd.md). The active `CI main` ruleset requires a pull request, an up-to-date branch, and the aggregate `Quality Gate`; it also blocks force pushes and branch deletion. The image gate runs after merge, so it blocks signing and artifact publication rather than the merge.

## Local Compose limitations

The Docker Compose environment is for local diagnostics, not deployment:

- Elasticsearch is intentionally started with `xpack.security.enabled=false`; it has no authentication or TLS and should be reachable only on the host loopback address.
- Kibana is also bound to host loopback and has no production authentication or TLS setup in the Compose file.
- Filebeat runs as `root`, mounts `/var/run/docker.sock` read-only, and reads Docker container data. This grants broad Docker visibility and should not be accepted on a production host.
- The API and frontend ports are exposed to the Docker host, while Elasticsearch and Kibana are restricted to `127.0.0.1`. The API has no authentication middleware.
- Failure simulation is enabled only in Compose for diagnostic logs and must remain disabled outside local testing.
- Secrets and log data are retained according to local Docker volumes; retention, backup, encryption, and privacy controls are not implemented.

## Production changes

A production deployment should add authentication and authorization at the API and observability boundary, enforce least-privilege network policies, and keep administrative services off public networks. Elasticsearch and Kibana should use passwords or OIDC, TLS, encrypted storage, role-based access, audit logging, and managed backups.

Filebeat should run with the least privileges needed for log collection. Prefer a non-Docker-socket log forwarding mechanism or a read-only, tightly scoped collector. Do not run Filebeat as root solely to access the Docker socket.

The API should use a persistent database and migrations, secrets from a managed secret store, TLS termination, a hardened reverse proxy, and auth-aware rate limits. Metrics and alerting should cover ingestion lag, API latency and errors, resource usage, Elasticsearch health, and disk capacity. Retention and rotation policies should be documented and enforced.
