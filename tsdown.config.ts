import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: { bin: "src/bin.ts" },
    dts: true,
    sourcemap: true,
    fixedExtension: false,
    target: "node22",
    banner: { js: "#!/usr/bin/env node" },
  },
  {
    entry: {
      server: "src/server.ts",
      "transport/index": "src/transport/index.ts",
    },
    dts: true,
    sourcemap: true,
    fixedExtension: false,
    target: "node22",
  },
]);
