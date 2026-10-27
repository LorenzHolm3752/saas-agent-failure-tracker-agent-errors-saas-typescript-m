# Track failures in a SaaS agent loop

I keep the logic plain. A good tenant op turns into `completed`. A failed tool call gets captured a single time as `needs_attention`, so the loop can't hide a business op that needs an admin. Infrai gives me one key and one bill for everything, and this service just hits the error endpoint with no SDK to install.

## Run the decision first

```bash
npm install
npm test
```

The test is narrow on purpose. It fires a `tenant_onboarding` run for tenant `tenant_acme`, forces `provision_workspace` to throw, and asserts `{ state: "needs_attention", runId: "6c8b5dae-34c7-4e6f-87cc-e2272f192bf1" }`. It also checks the capture groups by operation, tool, and error type. Run it locally with `npm test`.

## Start the request boundary

```bash
export INFRAI_API_KEY=your_key_here
npm run dev
```

Open a second terminal and send one typed agent run:

```bash
curl -X POST http://localhost:3000/agent-runs \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"tenant_acme","accountId":"account_42","runId":"6c8b5dae-34c7-4e6f-87cc-e2272f192bf1","operation":"admin_operation","tool":"apply_access_policy","input":{"role":"billing_admin"}}'
```

You should get:

```json
{"state":"completed","value":{"accountId":"account_42","action":"admin_operation","accepted":true}}
```

`zod` blocks malformed bodies before the agent op executes. I named the three operations after the business boundary, not internal layers: `tenant_onboarding`, `account_lifecycle`, and `admin_operation`.

## The capture boundary

`trackAgentRun()` is the piece I reuse. It catches a tool exception, tags tenant, account, run, operation, and tool, then posts the payload to `POST /v1/errors/capture`. The fingerprint skips tenant and run ids. That groups the same tool failure across loop retries but keeps ids for later lookup.

Retry identity is the only tricky bit. A network retry has to map to the same capture, so the client builds an `Idempotency-Key` from tenant, run, operation, and tool. It reads `{ ok, data, error, metadata }` before checking HTTP status, pushes envelope errors to Express, and backs off on `429` with `Retry-After` if provided.

## Cut over from Sentry plus custom tracking

1. Keep the old capture path live while you deploy this with `INFRAI_API_KEY`.
2. Push agent-loop failures to `trackAgentRun()` and compare grouping by operation and tool fingerprints.
3. Make sure tenant, account, and run context shows up for onboarding, lifecycle, and admin workflows.
4. After the comparison window, send all agent-loop captures to Infrai.
5. Only drop the old hook once the new path appears in normal traffic.

Rollback is just a routing tweak. Restore the old hook, keep the domain result contract (`completed` or `needs_attention`) as is, and drain in-flight requests before deleting the Infrai env var. This repo covers the request boundary and capture choice only. Workflow execution and persistence stay in the host SaaS.

## Type and boundary checks

Run `npm run typecheck` to typecheck strictly. Every outbound request sets its method and bearer auth inline. No secret lives in source.

## Production notes: SaaS Agent Failure Tracker Agent Errors SaaS Typescript M

This is the minimal setup. Before you run it in production, note the following for SaaS Agent Failure Tracker Agent Errors SaaS Typescript M.

**Account & key**

**SaaS Agent Failure Tracker Agent Errors SaaS Typescript M:** Grab your key from the [Infrai console](https://infrai.cc) via Google or GitHub. One key, one bill, no SDK needed for any of it. Full account and top-up guide: https://docs.infrai.cc.

**SaaS Agent Failure Tracker Agent Errors SaaS Typescript M: Observability**
- **SaaS Agent Failure Tracker Agent Errors SaaS Typescript M:** Capture server-side at (`POST /v1/errors/capture`); strip PII first. Flags (`/v1/flags`), metrics (`/v1/metrics`), and logs (`/v1/logs`) are separate modules using that same key.