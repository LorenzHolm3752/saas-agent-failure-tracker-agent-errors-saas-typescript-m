import express from "express";
import { z } from "zod";
import { trackAgentRun } from "./agent_failure_tracker";
import { InfraiClient, InfraiError } from "./infrai_client";

const requestSchema = z.object({
  tenantId: z.string().min(1),
  accountId: z.string().min(1),
  runId: z.string().uuid(),
  operation: z.enum(["tenant_onboarding", "account_lifecycle", "admin_operation"]),
  tool: z.string().min(1),
  input: z.record(z.string(), z.unknown()),
});

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) throw new Error("Set INFRAI_API_KEY before starting the service");

const infrai = new InfraiClient(apiKey);
const app = express();
app.use(express.json());

app.post("/agent-runs", async (req, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_request", issues: parsed.error.issues });
    return;
  }

  try {
    const result = await trackAgentRun(
      parsed.data,
      async () => ({ accountId: parsed.data.accountId, action: parsed.data.operation, accepted: true }),
      infrai,
    );
    res.status(result.state === "completed" ? 200 : 202).json(result);
  } catch (error) {
    if (error instanceof InfraiError && error.status >= 400 && error.status < 500) {
      res.status(error.status).json({ error: "capture_rejected", message: error.message });
      return;
    }
    res.status(503).json({ error: "capture_unavailable" });
  }
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`SaaS agent service listening on http://localhost:${port}`));
