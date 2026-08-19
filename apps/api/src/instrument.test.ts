import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock("@sentry/nestjs", () => ({ init: mocks.init }));

import "./instrument";

describe("API telemetry redaction", () => {
  it("removes credentials, query strings, and request bodies before sending", () => {
    type Event = {
      request?: {
        url?: string;
        query_string?: string;
        data?: string;
        cookies?: Record<string, string>;
        headers?: Record<string, string>;
      };
      user?: { id: string };
    };
    const options = mocks.init.mock.calls[0]![0] as { beforeSend: (event: Event) => Event; tracesSampleRate: number };
    const event: Event = {
      request: {
        url: "https://api.example.test/callback?spapi_oauth_code=secret",
        query_string: "spapi_oauth_code=secret",
        data: "raw,customer,csv",
        cookies: { session: "secret" },
        headers: { authorization: "Bearer secret", cookie: "session=secret", "x-razorpay-signature": "secret", accept: "application/json" }
      },
      user: { id: "seller-1" }
    };

    const redacted = options.beforeSend(event);

    expect(redacted.request).toEqual({ url: "https://api.example.test/callback", headers: { accept: "application/json" } });
    expect(redacted.user).toBeUndefined();
    expect(options.tracesSampleRate).toBe(0);
  });
});
