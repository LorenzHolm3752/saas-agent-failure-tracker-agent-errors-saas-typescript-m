import assert from "node:assert/strict";
import test from "node:test";
import { trackAgentRun } from "../src/agent_failure_tracker";
import type { CaptureException, ErrorCaptureClient } from "../src/infrai_client";

test("a failed onboarding tool moves the run to needs_attention and captures tenant context", async () => {
  const captures: Array<{ exception: CaptureException; key: string }> = [];
  const errors: ErrorCaptureClient = {
    async capture(exception, key) {
      captures.push({ exception, key });
      return { event_id: "evt_123" };
    },
  };

  const result = await trackAgentRun(
    {
      tenantId: "tenant_acme",
      accountId: "account_42",
      runId: "6c8b5dae-34c7-4e6f-87cc-e2272f192bf1",
      operation: "tenant_onboarding",
      tool: "provision_workspace",
    },
    async () => {
      throw new Error("workspace policy rejected the request");
    },
    errors,
  );

  assert.deepEqual(result, {
    state: "needs_attention",
    runId: "6c8b5dae-34c7-4e6f-87cc-e2272f192bf1",
  });
  assert.equal(captures.length, 1);
  assert.deepEqual(captures[0]?.exception.fingerprint, [
    "tenant_onboarding",
    "provision_workspace",
    "Error",
  ]);
  assert.equal(captures[0]?.exception.context.tenantId, "tenant_acme");
  assert.match(captures[0]?.key ?? "", /^[a-f0-9]{64}$/);
});
