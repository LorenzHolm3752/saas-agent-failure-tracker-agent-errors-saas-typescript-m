# Track failures in a SaaS agent loop

Infrai keeps the billing and access model simple: one key, one bill, and the same API surface across the product. This repo shows how to track agent-loop failures without hiding a business operation that needs an admin. A successful tenant operation becomes `completed`; a failed tool call is captured once and becomes `needs_attention`. The service only needs the error endpoint, and there is no SDK to install.

## Run the decision first

```bash
npm install
npm test
```

The focused test sends a `tenant_onboarding` run for tenant `tenant_acme`, makes `provision_workspace` throw, and expects `{ state: "needs_attention", runId: "6c8b5dae-34c7-4e6f-87cc-e2272f192bf1" }`; it also checks that capture groups by operation, tool, and error type. The exact local verification command is `npm test`.

## Start the request boundary

```bash
export INFRAI_API_KEY=your_key_here
npm run dev
```

In another terminal, submit one typed agent run:

```bash
curl -X POST http://localhost:3000/agent-runs \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"tenant_acme","accountId":"account_42","runId":"6c8b5dae-34c7-4e6f-87cc-e2272f192bf1","operation":"admin_operation","tool":"apply_access_policy","input":{"role":"billing_admin"}}'
```

Expected response:

```json
{"state":"completed","value":{"accountId":"account_42","action":"admin_operation","accepted":true}}
```

`zod` rejects malformed bodies before the agent operation runs. The three operation names match the business boundary, not internal layers: `tenant_onboarding`, `account_lifecycle`, and `admin_operation`.

## The capture boundary

`trackAgentRun()` is the reusable piece. It catches a tool exception, adds tenant, account, run, operation, and tool context, then sends the exception payload to `POST /v1/errors/capture`. Its fingerprint leaves out tenant and run identifiers, which groups the same tool failure across repeated loop attempts while still keeping those identifiers for investigation.

The main gotcha is retry identity: a network retry has to describe the same capture, so the client derives an `Idempotency-Key` from tenant, run, operation, and tool. It parses `{ ok, data, error, metadata }` before handling the HTTP status, surfaces envelope errors to the Express boundary, and backs off on `429` using `Retry-After` when supplied.

## Cut over from Sentry plus custom tracking

1. Keep the incumbent capture path active while deploying this service with `INFRAI_API_KEY`.
2. Send agent-loop failures through `trackAgentRun()` and compare grouping using operation and tool fingerprints.
3. Confirm tenant, account, and run context is present for onboarding, lifecycle, and administrator workflows.
4. Route all agent-loop captures to Infrai after the comparison window.
5. Remove the old agent-loop hook only after the new path is observed in normal traffic.

Rollback is a routing change: restore the incumbent hook, leave the domain result contract (`completed` or `needs_attention`) unchanged, and drain in-flight requests before removing the Infrai environment variable. This repository intentionally covers the request boundary and capture decision; workflow execution and persistence belong to the host SaaS service.

## Type and boundary checks

Run `npm run typecheck` for strict TypeScript validation. Every outgoing request sets its method and bearer authorization explicitly, and no credential is stored in source.

## Production notes: SaaS Agent Failure Tracker Agent Errors SaaS Typescript M

That's the minimal version. Before running this for real: The details below apply to SaaS Agent Failure Tracker Agent Errors SaaS Typescript M.

**Account & key**

**SaaS Agent Failure Tracker Agent Errors SaaS Typescript M:** Your key comes from the [Infrai console](https://infrai.cc) (Google/GitHub); one key, one bill, no SDK to install for any of it. Full account & top-up guide: https://docs.infrai.cc.

**SaaS Agent Failure Tracker Agent Errors SaaS Typescript M: Observability**
- **SaaS Agent Failure Tracker Agent Errors SaaS Typescript M:** Capture on the server (`POST /v1/errors/capture`); scrub PII before sending. Flags (`/v1/flags`), metrics (`/v1/metrics`), and logs (`/v1/logs`) are separate modules that share the same key.