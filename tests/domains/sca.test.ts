import { describe, it, expect } from "vitest";
import { z } from "zod";
import { ScaAuthenticationParametersSchema } from "../../src/domains/commons/schemas.js";
import { ScaAuthenticateSchema } from "../../src/domains/sca/schemas.js";
import { scaTools } from "../../src/domains/sca/tools.js";
import { createMockTransport } from "../helpers/transport.js";

function findTool(name: string) {
  const tool = scaTools.find((t) => t.name === name);
  if (!tool) throw new Error(`Tool ${name} not found`);
  return tool;
}

describe("SCA tools", () => {
  it("authenticates via SCA provider", async () => {
    const { transport, calls } = createMockTransport(
      new Map([
        [
          "POST /sca/providers/sca_key_1/authenticate.json",
          { data: { authentication: { state: "succeeded" } } },
        ],
      ]),
    );
    await findTool("spreedly_sca_authenticate").handler(
      { sca_provider_key: "sca_key_1", payment_method_token: "FakePMToken_pm001" },
      { transport },
    );
    expect(calls[0].method).toBe("POST");
  });

  const documentedValues = {
    exemption_type: ["low_value_exemption", "transaction_risk_analysis_exemption"],
    acquiring_bank_fraud_rate: ["level_one", "level_two", "level_three"],
    scenario: ["authenticated", "not_authenticated", "challenge"],
  };
  const threeDsFields = {
    spreedly_sca_authenticate: ScaAuthenticateSchema,
    sca_authentication_parameters: ScaAuthenticationParametersSchema,
  };

  describe.each(Object.entries(threeDsFields))("%s", (_name, { shape }) => {
    const fields = { ...shape, ...shape.test_scenario.unwrap().shape };

    it("says test_scenario is for tests only", () => {
      expect(z.toJSONSchema(shape.test_scenario).description).toMatch(/^Test-only/);
    });

    it.each(Object.keys(documentedValues) as (keyof typeof documentedValues)[])(
      "shows the documented values of %s and takes a new one",
      (name) => {
        const field = fields[name];
        expect(z.toJSONSchema(field)).toMatchObject({
          description: expect.any(String),
          anyOf: [{ enum: documentedValues[name] }, { type: "string" }],
        });
        expect(field.safeParse("added_later").success).toBe(true);
        expect(field.safeParse("x".repeat(65)).success).toBe(false);
        expect(field.safeParse(["added_later"]).success).toBe(false);
      },
    );
  });

  it("creates an SCA provider", async () => {
    const { transport, calls } = createMockTransport(
      new Map([["POST /sca/providers.json", { data: { sca_provider: { token: "sca1" } } }]]),
    );
    await findTool("spreedly_sca_create_provider").handler(
      { sca_provider: { type: "test" } },
      { transport },
    );
    expect(calls[0].method).toBe("POST");
  });

  it("shows an SCA provider", async () => {
    const provider = { sca_provider: { token: "sca1" } };
    const { transport } = createMockTransport(
      new Map([["GET /sca/providers/sca1.json", { data: provider }]]),
    );
    const result = await findTool("spreedly_sca_show_provider").handler(
      { sca_provider_token: "sca1" },
      { transport },
    );
    expect(result).toEqual(provider);
  });

  it("has correct number of tools", () => {
    expect(scaTools.length).toBe(3);
  });
});
