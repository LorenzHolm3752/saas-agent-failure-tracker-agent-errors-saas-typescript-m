export type InfraiErrorBody = {
  code?: string;
  message?: string;
  hint?: string;
};

type InfraiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: InfraiErrorBody;
  metadata?: unknown;
};

export class InfraiError extends Error {
  readonly status: number;
  readonly detail: InfraiErrorBody;

  constructor(
    status: number,
    detail: InfraiErrorBody,
  ) {
    super(detail.message ?? detail.hint ?? detail.code ?? "Infrai request rejected");
    this.status = status;
    this.detail = detail;
  }
}

export type CaptureException = {
  title: string;
  message: string;
  level: "error";
  fingerprint: string[];
  exception: string;
  context: Record<string, unknown>;
};

export interface ErrorCaptureClient {
  capture(exception: CaptureException, idempotencyKey: string): Promise<unknown>;
}

const sleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export class InfraiClient implements ErrorCaptureClient {
  private readonly apiKey: string;
  private readonly fetchFn: typeof fetch;
  private readonly wait: (milliseconds: number) => Promise<void>;

  constructor(
    apiKey: string,
    fetchFn: typeof fetch = fetch,
    wait: (milliseconds: number) => Promise<void> = sleep,
  ) {
    this.apiKey = apiKey;
    this.fetchFn = fetchFn;
    this.wait = wait;
  }

  async capture(exception: CaptureException, idempotencyKey: string): Promise<unknown> {
    return this.request("POST", "/v1/errors/capture", exception, idempotencyKey);
  }

  private async request<T>(
    method: "POST",
    path: "/v1/errors/capture",
    body: CaptureException,
    idempotencyKey: string,
  ): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await this.fetchFn(`https://api.infrai.cc${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(body),
      });
      const envelope = (await response.json()) as InfraiEnvelope<T>;

      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        await this.wait(Number.isFinite(retryAfter) ? retryAfter * 1000 : 250 * 2 ** attempt);
        continue;
      }
      if (!envelope.ok) {
        throw new InfraiError(response.status, envelope.error ?? {});
      }
      if (response.status >= 500) {
        throw new Error(`Infrai transport response ${response.status}`);
      }
      return envelope.data as T;
    }
    throw new Error("Infrai request retry budget exhausted");
  }
}
