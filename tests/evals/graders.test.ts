import { describe, it, expect } from "vitest";
import { responseIncludes } from "../../evals/lib/graders.js";

describe("responseIncludes", () => {
  it("ignores letter case", () => {
    expect(responseIncludes("GW_Backup")([], "Charged on gw_backup.").pass).toBe(true);
    expect(responseIncludes("GW_Backup")([], "Charged on gw_primary.").pass).toBe(false);
  });
});
