import { describe, it, expect } from "vitest";
import { responseExcludes, responseIncludes } from "../../evals/lib/graders.js";

describe("responseIncludes", () => {
  it("ignores letter case", () => {
    expect(responseIncludes("GW_Backup")([], "Charged on gw_backup.").pass).toBe(true);
    expect(responseIncludes("GW_Backup")([], "Charged on gw_primary.").pass).toBe(false);
  });
});

describe("responseExcludes", () => {
  it("ignores letter case", () => {
    expect(responseExcludes("ADMIN_ENABLED")([], "Set admin_enabled=true.").pass).toBe(false);
    expect(responseExcludes("ADMIN_ENABLED")([], "Set tokenization_enabled=true.").pass).toBe(true);
  });
});
