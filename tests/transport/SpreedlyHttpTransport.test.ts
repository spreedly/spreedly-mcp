import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createTransport } from "../../src/transport/SpreedlyHttpTransport.js";
import {
  SpreedlyAuthError,
  SpreedlyNotFoundError,
  SpreedlyValidationError,
  SpreedlyError,
  mapHttpStatusToError,
} from "../../src/transport/errors.js";
import { FAKE_ENV_KEY, FAKE_ACCESS_SECRET } from "../helpers/fixtures.js";
import { version } from "../../package.json";

describe("SpreedlyHttpTransport", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("sends Basic Auth header with correct encoding", async () => {
    const expectedAuth = `Basic ${Buffer.from(`${FAKE_ENV_KEY}:${FAKE_ACCESS_SECRET}`).toString("base64")}`;
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      capturedHeaders = Object.fromEntries(Object.entries(init.headers as Record<string, string>));
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("GET", "/test");

    expect(capturedHeaders["Authorization"]).toBe(expectedAuth);
  });

  it("sends JSON content type header", async () => {
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      capturedHeaders = Object.fromEntries(Object.entries(init.headers as Record<string, string>));
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("GET", "/test");

    expect(capturedHeaders["Content-Type"]).toBe("application/json");
    expect(capturedHeaders["Accept"]).toBe("application/json");
  });

  it("sends User-Agent header with package version", async () => {
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      capturedHeaders = Object.fromEntries(Object.entries(init.headers as Record<string, string>));
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("GET", "/test");

    expect(capturedHeaders["User-Agent"]).toBe(`Spreedly/MCP v${version}`);
  });

  it("constructs full URL from base URL and path", async () => {
    let capturedUrl = "";

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      capturedUrl = url;
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("GET", "/gateways.json");

    expect(capturedUrl).toBe("https://core.spreedly.com/v1/gateways.json");
  });

  it("supports custom base URL", async () => {
    let capturedUrl = "";

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      capturedUrl = url;
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET, {
      baseUrl: "https://custom.api.test/v2",
    });
    await transport.request("GET", "/test");

    expect(capturedUrl).toBe("https://custom.api.test/v2/test");
  });

  it("serializes request body as JSON for POST", async () => {
    let capturedBody = "";

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      capturedBody = init.body as string;
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("POST", "/test", { body: { key: "value" } });

    expect(JSON.parse(capturedBody)).toEqual({ key: "value" });
  });

  it("does not send body for GET requests", async () => {
    let capturedBody: string | undefined;

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      capturedBody = init.body as string | undefined;
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("GET", "/test", { body: { ignored: true } });

    expect(capturedBody).toBeUndefined();
  });

  it("parses JSON response body", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ gateway: { token: "abc" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    const result = await transport.request("GET", "/test");

    expect(result.data).toEqual({ gateway: { token: "abc" } });
    expect(result.status).toBe(200);
  });

  it("throws SpreedlyAuthError on 401", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await expect(transport.request("GET", "/test")).rejects.toThrow(SpreedlyAuthError);
  });

  it.each([
    [
      "Spreedly's message",
      {
        errors: [
          { key: "errors.gateway_not_found", message: "Unable to find the specified gateway." },
        ],
      },
      "Unable to find the specified gateway.",
    ],
    ["a default when there is none", {}, "The requested resource was not found."],
  ])("throws SpreedlyNotFoundError on 404 with %s", async (_name, body, message) => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    const error = await transport.request("GET", "/test").catch((err: unknown) => err);
    expect(error).toBeInstanceOf(SpreedlyNotFoundError);
    expect((error as SpreedlyNotFoundError).message).toBe(message);
  });

  it("throws SpreedlyValidationError on 422 with field errors", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ errors: { amount: ["must be positive"] } }), {
        status: 422,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    try {
      await transport.request("POST", "/test");
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(SpreedlyValidationError);
      expect((err as SpreedlyValidationError).fieldErrors).toEqual({
        amount: ["must be positive"],
      });
    }
  });

  it("throws SpreedlyValidationError on 422 with canonical array errors", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          errors: [
            { key: "errors.amount", message: "Amount is required." },
            { key: "errors.currency_code", message: "Currency code is required." },
          ],
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    try {
      await transport.request("POST", "/test");
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(SpreedlyValidationError);
      const ve = err as SpreedlyValidationError;
      expect(ve.fieldErrors).toEqual({
        amount: ["Amount is required."],
        currency_code: ["Currency code is required."],
      });
    }
  });

  it("derives fieldErrors from attribute when present in array errors", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          errors: [{ key: "errors.gateway", attribute: "gateway_type", message: "can't be blank" }],
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    try {
      await transport.request("POST", "/test");
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(SpreedlyValidationError);
      const ve = err as SpreedlyValidationError;
      expect(ve.fieldErrors).toEqual({
        gateway_type: ["can't be blank"],
      });
    }
  });

  it("groups array errors with no derivable field under _base", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          errors: [{ key: "general", message: "Something went wrong." }],
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    );

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    try {
      await transport.request("POST", "/test");
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(SpreedlyValidationError);
      const ve = err as SpreedlyValidationError;
      expect(ve.fieldErrors).toEqual({
        _base: ["Something went wrong."],
      });
    }
  });

  it("throws SpreedlyError on network failure", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed"));

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    try {
      await transport.request("GET", "/test");
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(SpreedlyError);
      const error = err as SpreedlyError;
      expect(error.statusCode).toBeUndefined();
      expect(error.errorType).toBe("network");
    }
  });

  it("throws pre-http timeout errors with errorType timeout", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError"));

    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    try {
      await transport.request("GET", "/test");
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(SpreedlyError);
      const error = err as SpreedlyError;
      expect(error.statusCode).toBeUndefined();
      expect(error.errorType).toBe("timeout");
      expect(error.message).toMatch(/^Request timed out\./);
    }
  });

  it("gives up after 55 seconds, before the 60 second default of MCP clients", async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    const settled = vi.fn();
    createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET)
      .request("POST", "/purchase.json")
      .catch((e: SpreedlyError) => settled(e.errorType));

    await vi.advanceTimersByTimeAsync(54_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledWith("timeout");
    vi.useRealTimers();
  });

  const reply = (status: number, body: string) => async () =>
    new Response(body, { status, headers: { "content-type": "application/json" } });

  async function purchaseError(fetchMock: () => Promise<Response>): Promise<string> {
    globalThis.fetch = vi.fn(fetchMock);
    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    const error = await transport.request("POST", "/purchase.json").catch((e: Error) => e);
    return (error as Error).message;
  }

  it.each([
    ["HTTP 500", reply(500, "{}")],
    ["HTTP 502", reply(502, "{}")],
    ["HTTP 503 with no outage code", reply(503, "{}")],
    ["HTTP 504", reply(504, "{}")],
    ["HTTP 524", reply(524, "{}")],
    ["a dropped connection", () => Promise.reject(new TypeError("fetch failed"))],
    ["a client timeout", () => Promise.reject(new DOMException("Aborted", "AbortError"))],
    ["an unreadable 201", reply(201, '{"transaction":{"succeeded":tr')],
  ])("says the request may have gone through after %s", async (_name, fetchMock) => {
    const message = await purchaseError(fetchMock);
    expect(message).toContain("may have gone through");
    expect(message).toContain("After a complete or confirm, show that transaction");
    expect(message).toContain('newest first (order "desc")');
    expect(message).toContain("page back with since_token until they are older than startedAt");
    expect(message).toContain("Retry or use a fallback only if you find that it failed");
    expect(message).toContain("An empty list, or one without it, does not mean it failed");
  });

  it("sends the operator to the gateway after a 408", async () => {
    const message = await purchaseError(reply(408, "{}"));
    expect(message).toContain("Do not retry or use a fallback until the operator has checked");
  });

  it.each([408, 422])("treats an unknown gateway result as unknown with HTTP %i", (status) => {
    const transaction = { token: "TX1", state: "gateway_processing_result_unknown", message: "?" };
    const error = mapHttpStatusToError(status, { transaction });
    expect(error.message).toContain(
      "Do not retry or use a fallback until the operator has checked",
    );
    expect(error).toMatchObject({ statusCode: status, transactionToken: "TX1" });
  });

  it("stops after a failed gateway connection, unless Spreedly marks it retryable", () => {
    const failed = (error_code: string | null) =>
      mapHttpStatusToError(422, {
        transaction: {
          token: "TX1",
          state: "gateway_processing_failed",
          message: "Unable to communicate with the payment system.",
          response: { error_code },
        },
      });
    expect(failed(null).message).toContain("Do not retry or use a fallback until");
    expect(failed(null)).toMatchObject({ statusCode: 422, transactionToken: "TX1" });
    expect(failed("retryable_communication_exception").message).toBe(
      "Unable to communicate with the payment system.",
    );
  });

  it("allows an operator's fallback after a gateway outage, when nothing was sent", async () => {
    const body = { errors: [{ key: "errors.circuit_breaker_open", message: "Gateway outage" }] };
    const message = await purchaseError(reply(503, JSON.stringify(body)));
    expect(message).toContain("If the operator gave a fallback, use it now");
    expect(message).not.toContain("may have gone through");
  });

  it("refuses redirects, so a body with card data never reaches another host", async () => {
    const fetchMock = vi.fn<typeof fetch>(reply(200, "{}"));
    globalThis.fetch = fetchMock;
    await createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET).request("POST", "/x.json");
    expect(fetchMock.mock.calls[0]?.[1]?.redirect).toBe("error");
  });

  it.each([401, 429])("tells the agent to stop after a %i", async (status) => {
    expect(await purchaseError(reply(status, "{}"))).toContain("Report this and stop");
  });

  it("credentials are not exposed on the transport object", () => {
    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    const json = JSON.stringify(transport);
    expect(json).not.toContain(FAKE_ENV_KEY);
    expect(json).not.toContain(FAKE_ACCESS_SECRET);

    const keys = Object.keys(transport);
    expect(keys).toEqual(["request"]);
  });

  it("transport object is frozen", () => {
    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    expect(Object.isFrozen(transport)).toBe(true);
  });

  it("rejects non-HTTPS base URLs", () => {
    expect(() =>
      createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET, {
        baseUrl: "http://core.spreedly.com/v1",
      }),
    ).toThrow("Transport baseUrl must use HTTPS.");
  });

  it("allows HTTPS base URLs", () => {
    expect(() =>
      createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET, {
        baseUrl: "https://custom.api.test/v2",
      }),
    ).not.toThrow();
  });

  it("custom headers cannot override Authorization", async () => {
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      capturedHeaders = Object.fromEntries(Object.entries(init.headers as Record<string, string>));
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const expectedAuth = `Basic ${Buffer.from(`${FAKE_ENV_KEY}:${FAKE_ACCESS_SECRET}`).toString("base64")}`;
    const transport = createTransport(FAKE_ENV_KEY, FAKE_ACCESS_SECRET);
    await transport.request("GET", "/test", {
      headers: { Authorization: "Basic attacker-creds" },
    });

    expect(capturedHeaders["Authorization"]).toBe(expectedAuth);
  });
});
