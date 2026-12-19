# CI/CD

Navigation: [README](../README.md) | [Stack](stack.md) | [Security](security.md) | [API](api.md) | [Data Model](database.md) | [Observability](observability.md) | [Operations](manual.md)

## Overview

The repository uses one Quality Gate workflow for all code-validation events:

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| [`ci.yml`](../.github/workflows/ci.yml) | Pull request, merge group, push to any branch, manual dispatch | lint, test, build, dependency audit, secret scan, and CodeQL |
| [`image-build-sign.yml`](../.github/workflows/image-build-sign.yml) | Successful `CI` completion on `main` | build OCI archives, scan with Trivy, generate SBOMs, enforce policy, and sign |

```text
PR / merge group / push to any branch
                 |
                 v
Backend + Frontend + Secret scan + CodeQL
                 |
                 v
          Quality Gate
                 |
                 v
        successful push to main
                 |
                 v
OCI build/export -> Trivy + SBOM -> vulnerability gate -> Cosign -> artifacts
```

## Quality Gate

The `ci.yml` workflow runs these jobs:

- `Backend lint test build`: `npm ci`, lint, Vitest, and TypeScript build.
- `Frontend lint test build`: `npm ci`, lint, Vitest, and Next.js build.
- `Build and lint`: compatibility status retained for the active ruleset; it only passes when the full `Quality Gate` passes.
- `Dependency audit`: runs `npm audit --audit-level=high` for both packages.
- `Secret scan`: Gitleaks checks complete Git history.
- `CodeQL analysis`: JavaScript/TypeScript CodeQL analysis.
- `Quality Gate`: fails if any required job fails or is cancelled.

This Gate applies identically to pull requests, merge groups, pushes to any branch, and manual runs. A failed lint, test, build, audit, secret scan, or CodeQL job prevents `Quality Gate` from passing. Only `Quality Gate` should ultimately be configured as a required status check; the individual jobs remain visible for diagnosis but are not independent merge gates.

## Merge protection

The active `CI main` ruleset currently requires the legacy `Build and lint`, `Secret scan`, `CodeQL analysis`, and `Dependency audit` status contexts. It requires pull requests, blocks force pushes, and restricts branch deletion, but does not require branches to be up to date. The legacy `Build and lint` alias must remain until the ruleset is changed, or merges will be blocked.

Update the ruleset in GitHub to require only `Quality Gate` and require branches to be up to date. The current session could read the ruleset but could not update it because the GitHub App token lacks ruleset write permission. After that change, the `Build and lint` compatibility alias can be removed. Requiring individual jobs as well as the gate duplicates policy and can leave stale check names blocking merges.

## Image build, scan, SBOM, and signing

`image-build-sign.yml` starts through `workflow_run` only when `CI` completed successfully on `main`. It exports each image once as an OCI archive, unpacks that archive to an OCI layout for Trivy, and scans the same image content that will be signed. It fails on fixable HIGH/CRITICAL vulnerabilities (`ignore-unfixed: true`) and generates CycloneDX SBOMs. Security reports and SBOMs are uploaded as evidence even if the vulnerability gate fails. Only passing images are signed with keyless Cosign and uploaded with their OCI archives. Artifacts are retained for 14 days.

The runtime Docker stages update Alpine packages and remove unused npm/Corepack tooling. The frontend starts Next.js directly with Node, so it does not need npm in the shipped image.

Runs upload security evidence; successful image runs additionally upload:

- backend and frontend OCI archives;
- backend and frontend Cosign bundles.

The security evidence artifact is named `image-security-evidence-<commit-sha>`. The signed image artifact is named `signed-container-images-<commit-sha>` and contains:

- backend and frontend OCI archives;
- backend and frontend Cosign bundles.

GitHub OIDC supplies a short-lived signing identity; the workflow only needs `id-token: write`. It does not publish images to a registry or store private signing keys.

## Verify artifacts and signatures

1. Open **Actions** > **Image Build and Sign** for the successful `main` run.
2. Download `image-security-evidence-<commit-sha>` and inspect the reports and SBOMs.
3. For a passing image run, also download `signed-container-images-<commit-sha>`.
4. Verify an archive against its bundle before loading or deploying:

```bash
cosign verify-blob \
  --bundle crud-api.bundle \
  --certificate-identity-regexp "https://github.com/2002NoName/product-observability-platform/" \
  --certificate-oidc-issuer "https://token.actions.githubusercontent.com" \
  crud-api.tar
```

Repeat with `crud-frontend.bundle` and `crud-frontend.tar`.
