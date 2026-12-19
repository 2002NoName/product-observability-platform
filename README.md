# Zadanie Rekrutacyjne

## Contents

- [Overview](#overview)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Observability](#observability)
- [API](#api)
- [CI/CD](#cicd)
- [Security](#security)
- [Technology choices](#technology-choices)
- [Verification](#verification)
- [Future improvements](#future-improvements)
- [Documentation](#documentation)

## Overview

The application manages products with the following attributes:

- name
- category
- price
- stock level

The API initializes 10,000 products in memory when the process starts. The web client provides server-side search and pagination, as well as create, edit, and delete workflows.

Data is process-local and is recreated after an API restart.

The 10,000-record catalog exceeds the minimum assignment requirement of 2,000 products while keeping the sample workload observable in the UI and Elasticsearch dashboard.

## Quick start

Prerequisites: Docker Compose. On Windows and macOS, Docker Desktop provides the Docker Engine and Compose integration. On Linux, Docker Engine with the Compose plugin is sufficient.

```bash
docker compose up --build --remove-orphans
```

The `observability-setup` service applies the GeoIP ingest pipeline and Kibana Saved Objects after Elasticsearch and Kibana become healthy.

| Service       | Address                 | Purpose                      |
| ------------- | ----------------------- | ---------------------------- |
| Web client    | `http://localhost:3000` | Product management interface |
| REST API      | `http://localhost:4000` | Product and health endpoints |
| Kibana        | `http://localhost:5601` | Log search and visualization |
| Elasticsearch | `http://localhost:9200` | Log storage                  |

The bootstrap imports the `API Logs` data view, dashboards, saved searches, and the request-location map automatically.

## Architecture

- **Frontend:** Next.js App Router, TypeScript, and TanStack Query. Query data uses a five-minute stale time and is invalidated after successful mutations.
- **Backend:** Node.js, Express, and Zod. The API owns validation, pagination, error responses, and in-memory state.
- **Logging:** Pino and pino-http emit structured JSON. Filebeat reads Docker container logs and forwards them to Elasticsearch.
- **Observability:** Kibana provides queries and dashboards over the Elasticsearch index.
- **Delivery:** GitHub Actions runs a required Quality Gate, then builds, scans, and keylessly signs passing OCI archives on `main`.

## Technology choices

### Next.js and Express

Next.js is used for the browser UI and Express for the REST API. This separates rendering and product workflows from the HTTP contract and keeps the API independently deployable. A single full-stack framework would make that separation and the existing frontend/backend build boundaries less clear.

### Zod

Zod provides shared, typed validation rules for API payloads and query parameters. It is also used in the frontend form for immediate feedback; the backend still validates every request independently. Keeping a single JavaScript/TypeScript validation library avoids duplicating validation in a second runtime or language.

### Pino, Filebeat, Elasticsearch, and Kibana

Pino emits low-overhead structured JSON. Docker captures that JSON, Filebeat reads the container logs and forwards them, Elasticsearch stores and searches the events, and Kibana provides data views and dashboards. Using Pino plus the Elastic stack keeps application telemetry structured while reusing the Docker runtime as the collection boundary.

### GitHub Actions and Cosign

GitHub Actions runs builds, linting, dependency auditing, secret scanning, and CodeQL in the repository. Cosign with keyless Sigstore signing proves the provenance of OCI archives without storing a private signing key. The archives are not published to a registry in the current implementation.

### Rejected alternatives

- **Database:** rejected for the current scope because the assignment specifies process-local data and the application is intentionally designed to regenerate and discard records on restart. A database would add schema, migrations, and deployment dependencies without improving this exercise.
- **Alternative observability stacks:** Loki/Prometheus or direct application export could also collect telemetry, but the requested and implemented end-to-end exercise requires searchable JSON logs, enrichment, dashboards, and a map; Elasticsearch and Kibana provide these directly.
- **Private Cosign keys:** rejected because keyless signing uses GitHub OIDC and avoids repository-managed key rotation and secret exposure.

## Observability

The API emits ECS-aligned request events, including outcome, HTTP status, client IP, User-Agent metadata, and GeoIP enrichment for public addresses. Filebeat transports container logs to Elasticsearch, while Kibana provides two dashboards, client metadata search, and a request location map. See [docs/observability.md](docs/observability.md) for the event schema and operational commands.

## API

The REST API base URL is `http://localhost:4000`. The full endpoint contract, validation rules, status codes, and examples are documented in [docs/api.md](docs/api.md).

## CI/CD

CI/CD uses one [CI workflow](.github/workflows/ci.yml) for pull requests, merge groups, pushes to any branch, and manual runs. It runs backend and frontend lint, tests, builds, `npm audit --audit-level=high`, Gitleaks, and CodeQL. The aggregate **Quality Gate** fails if any of these jobs fails or is cancelled. The active `CI main` ruleset requires a pull request, an up-to-date branch, and **Quality Gate**; it blocks force pushes and branch deletion.

[image-build-sign.yml](.github/workflows/image-build-sign.yml) runs after successful **CI** on `main`. It builds OCI archives, unpacks them into OCI layouts for Trivy scans, and generates CycloneDX SBOMs. Fixable HIGH/CRITICAL vulnerabilities fail the image gate. Reports and SBOMs are uploaded even when the image gate fails; only passing images are signed with keyless Cosign and uploaded with their bundles. This post-merge gate controls signing and artifact publication, not whether the merge itself is allowed.

The ruleset is configured in GitHub rather than workflow YAML. See [docs/cicd.md](docs/cicd.md) for the full flow and artifact-verification steps.

## Security

The API uses Helmet, configured CORS, request rate limiting, bounded JSON payloads, and server-side Zod validation. Error responses separate technical `systemMessage` values from user-facing messages. Security controls and their enforcement points are described in [docs/security.md](docs/security.md).

## Verification

After `docker compose up --build --remove-orphans`, verify the running system with these checks:

### API

```bash
curl --fail http://localhost:4000/health
curl --fail "http://localhost:4000/api/products?page=1&limit=20"
curl --fail http://localhost:4000/api/products/1
```

The health response includes `"status":"ok"` and the current in-memory record count. The list response contains `data` and `meta`; the detail response contains `data` for product `1`.

### Frontend

Open `http://localhost:3000`. The product table should load 20 records per page, search should update the result set, and create/edit/delete actions should update the list. A mutation can use **Simulate failure** in the local UI to confirm error logging.

### Logs and dashboards

Open `http://localhost:5601`, select the `API Logs` data view, and trigger an API request or a mutation failure. Verify request events in Kibana Discover or the **API Logs** dashboard. The **Docker Runtime Logs** dashboard should show container output, and **API Request Locations** should display enriched request locations.

### CI

Open **Actions** in GitHub and verify the expected workflow run:

- pushes to any branch and pull requests run **CI**, including tests, build/lint, dependency audit, Gitleaks, and CodeQL;
- a successful **CI** run on `main` triggers **Image Build and Sign**, which scans images, creates SBOMs, and signs passing OCI archives.

The active `CI main` ruleset requires **Quality Gate** as its only status check; open the pull request’s **Checks** tab and inspect the gate’s jobs for details.

## Future improvements

Given more time, the following changes would be prioritized:

- extend unit and integration coverage beyond the current backend API and frontend component tests;
- add a deployment stage with environment-specific promotion and rollback;
- add product authorization and a persistent production database, with migrations and backup/restore procedures;
- enable Elasticsearch authentication/TLS, protect Kibana, restrict network exposure, and remove the root Docker socket/Filebeat setup or replace it with a least-privilege collector;
- add application metrics, latency/error alerts, capacity monitoring, and log retention policies alongside the existing log dashboards.

## Documentation

- [Stack and architecture](docs/stack.md)
- [Security model](docs/security.md)
- [REST API](docs/api.md)
- [Data model](docs/database.md)
- [Observability](docs/observability.md)
- [CI/CD](docs/cicd.md)
- [Operations manual](docs/manual.md)
