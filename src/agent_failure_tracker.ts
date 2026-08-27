import { createHash } from "node:crypto";
import type { ErrorCaptureClient } from "./infrai_client";

export type AgentOperation = "tenant_onboarding" | "account_lifecycle" | "admin_operation";

export type AgentRun = {
  tenantId: string;
  accountId: string;
  runId: string;
  operation: AgentOperation;
  tool: string;
};

export type RunOutcome<T> =
  | { state: "completed"; value: T }
  | { state: "needs_attention"; runId: string };

export async function trackAgentRun<T>(
  run: AgentRun,
  execute: () => Promise<T>,
  errors: ErrorCaptureClient,
): Promise<RunOutcome<T>> {
  try {
    return { state: "completed", value: await execute() };
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    const idempotencyKey = createHash("sha256")
      .update(`${run.tenantId}:${run.runId}:${run.operation}:${run.tool}`)
      .digest("hex");

    await errors.capture(
      {
        title: `${run.operation}/${run.tool} failed`,
        message: error.message,
        level: "error",
        fingerprint: [run.operation, run.tool, error.name],
        exception: error.stack ?? `${error.name}: ${error.message}`,
        context: {
          tenantId: run.tenantId,
          accountId: run.accountId,
          runId: run.runId,
          operation: run.operation,
          tool: run.tool,
        },
      },
      idempotencyKey,
    );
    return { state: "needs_attention", runId: run.runId };
  }
}
