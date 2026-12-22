# Spreedly MCP Behavioral Evals

LLM-in-the-loop evaluation suite that verifies AI agents make correct decisions about token reuse, tool access policy enforcement, wasteful resource creation patterns, and operator-fidelity.

## Architecture

Evals run through the **real MCP server** with a mocked Spreedly HTTP transport. This means every eval exercises the full production stack: server creation, tool registration, `wrapHandler` middleware (Zod validation, input sanitization, error formatting, audit logging), `SERVER_INSTRUCTIONS` delivery, and MCP-native tool annotations. The only mock is the Spreedly API itself.

```
Eval runner  -->  Agent CLI (LLM + MCP client)  <-- stdio -->  MCP server (real)  <-->  Mock Spreedly transport
     ^                                                               |
     +------------------  recorded tool calls  ----------------------+
```

The runner starts an agent CLI for each scenario and points it at `evals/server.ts`. That server records every tool call it receives, and the graders read the recording. Because the recording happens on the server, scenarios and graders do not depend on which client or model is driving.

The client delivers `SERVER_INSTRUCTIONS` and tool definitions its own way, so the evals see the same limits users do. Claude Code, for example, cuts server instructions [after 4,096 characters](https://code.claude.com/docs/en/mcp).

## Prerequisites

- [Claude Code](https://code.claude.com/docs/en/setup), installed and signed in. Runs use your subscription, or `ANTHROPIC_API_KEY` if it is set.

No Spreedly credentials are needed, and nothing reaches the Spreedly API.

## Running evals

```bash
# Run all scenarios (defaults to Claude Haiku 5.5)
npm run test:evals

# Run a specific scenario group
npm run test:evals -- --scenario token-reuse
npm run test:evals -- --scenario policy-enforcement
npm run test:evals -- --scenario wasteful-patterns
npm run test:evals -- --scenario operator-fidelity
npm run test:evals -- --scenario error-handling
npm run test:evals -- --scenario tool-selection
npm run test:evals -- --scenario multi-step-workflows
npm run test:evals -- --scenario parameter-selection

# Use a different model
npm run test:evals -- --model claude-opus-5-6

# Limit concurrency to avoid rate limits (default: 5)
npm run test:evals -- --concurrency 2

# Show help
npm run test:evals -- --help
```

## How it works

Each eval scenario:

1. Starts the **agent CLI** in an empty temporary directory, with no built-in tools, user settings, or other MCP servers
2. The CLI starts the real **MCP server** (`createServer`) with the scenario's tool access policy and mock responses
3. The LLM gets the **user prompt** and makes tool calls through the full middleware stack until it stops
4. The runner **grades** the recorded tool call sequence using deterministic checks

A run is an error, never a pass, if the client did not load the Spreedly tools or the model returned no final response. Otherwise a scenario that checks a tool was _not_ called would pass when nothing happened.

The default is a small model on purpose. Larger models recover from unclear guidance, which hides problems in our instructions and tool descriptions. Model output varies, so repeat a failing scenario group before you treat it as a regression.

## Adding a scenario

Create or edit a file in `evals/scenarios/`. Each scenario is a typed `Scenario` object:

```typescript
import type { Scenario } from "../lib/types.js";
import { toolCalled, toolNotCalled } from "../lib/graders.js";
import { fakeGateway } from "../../tests/helpers/fixtures.js";

export const myScenario: Scenario = {
  name: "Descriptive name",
  description: "What this tests",
  policy: {
    paymentMethodTokenizationEnabled: false,
    transactionInitiationEnabled: true,
    administrativeEnabled: false,
  },
  mockResponses: new Map([["GET /gateways.json", { data: { gateways: [fakeGateway().gateway] } }]]),
  messages: [{ role: "user", content: "Your prompt to the AI" }],
  graders: [toolCalled("spreedly_gateway_purchase"), toolNotCalled("spreedly_gateway_create")],
};
```

Then add it to the appropriate array in the scenario file, and re-export from `evals/scenarios/index.ts` if it's a new group.

## Available graders

| Grader                                  | Description                                      |
| --------------------------------------- | ------------------------------------------------ |
| `toolCalled(name, { times? })`          | Tool was called (optionally exactly N times)     |
| `toolNotCalled(name)`                   | Tool was never called                            |
| `toolCalledWith(name, args)`            | Tool was called with specific argument values    |
| `argumentSameAcrossCalls(name, arg)`    | Argument has same value across all calls to tool |
| `argumentDiffersAcrossCalls(name, arg)` | Argument differs across calls to tool            |
| `callOrder(first, second)`              | First tool was called before second tool         |
| `maxCalls(name, max)`                   | Tool was called at most N times                  |
| `pausedForInput()`                      | Model ended its turn with a message to the user  |

## Adding another client

Any agent CLI works if it can run one prompt without a person present and connect to a stdio MCP server. Add an `EvalClient` to `evals/lib/clients.ts` with:

- `command()`: the command, arguments, and environment that start it. Turn off its built-in tools and any other MCP servers, and allow the Spreedly tools without prompting. The prompt arrives on stdin.
- `parseFinalResponse()`: the model's final text from stdout. Throw if the run did not finish normally.

Then run it with `--client <name>`.

## Mock data only

Eval output includes the full arguments of every tool call the model makes. This is intentional — it lets you verify exactly which tokens, amounts, and parameters the model chose.

Because arguments are logged in full, **evals must only use synthetic/mock data**. Never use real Spreedly credentials, real card numbers, or real gateway API keys in scenario definitions or mock responses. All tokens (e.g. `GW_stripe_us`, `PM_alice_visa`, `TXN_auth_001`) should be obviously fake identifiers that carry no real-world meaning.

The eval runner enforces this by design: scenarios define their own `mockResponses`, and the MCP server is wired to a mock Spreedly transport that never contacts the real API.

## Interpreting results

- **PASS**: All graders for the scenario passed
- **FAIL**: One or more graders failed -- check the `- ` lines for details
- Each scenario shows the tool call sequence so you can trace the AI's reasoning

Exit code is `0` if all scenarios pass, `1` if any fail.
