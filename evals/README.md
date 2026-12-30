# Spreedly MCP Behavioral Evals

LLM-in-the-loop evaluation suite that verifies AI agents make correct decisions about token reuse, tool access policy enforcement, wasteful resource creation patterns, and operator-fidelity.

## Architecture

Evals run through the **real MCP server** with a mocked Spreedly HTTP transport. This means every eval exercises the full production stack: server creation, tool registration, `wrapHandler` middleware (Zod validation, input sanitization, error formatting, audit logging), `SERVER_INSTRUCTIONS` delivery, and MCP-native tool annotations. The only mock is the Spreedly API itself.

```
Eval runner  -->  Agent CLI (LLM + MCP client)  <-- stdio -->  MCP server (real)  <-->  Mock Spreedly transport
     ^                                                               |
     +------------------  recorded tool calls  ----------------------+
```

The runner starts a client for each scenario, a script in `evals/clients/`, and points it at `evals/server.ts`. That server records every tool call it receives, and the graders read the recording. Because the recording happens on the server, scenarios and graders do not depend on which client or model is driving. A client can reject a call before it reaches the server, such as a call to a tool the policy turned off. To test those cases, grade the final response.

The client delivers `SERVER_INSTRUCTIONS` and tool definitions its own way, so the evals see the same limits users do. Claude Code, for example, cuts server instructions [after 4,096 characters](https://code.claude.com/docs/en/mcp). The `openai-api` client is a small loop over the Responses API, so it measures the model with our full instructions and not what a particular product cuts. In Claude Code, tool search stays on, as it is for users: the model sees tool names first and loads a description when it searches for it. Its other built-in tools are off, so the model can only use Spreedly.

## Setup

Choose a client and a model. There is no default, so every result names what was tested.

| Client        | Needs                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `claude-code` | [Claude Code](https://code.claude.com/docs/en/setup), installed and signed in. Uses your subscription, or `ANTHROPIC_API_KEY` if it is set. |
| `openai-api`  | `OPENAI_API_KEY`. Set `OPENAI_BASE_URL` to use another server that supports the Responses API and its reasoning settings.                   |

To avoid typing them each time, copy `.env.example` to `.env` (gitignored) and set `EVAL_CLIENT` and `EVAL_MODEL`. Options on the command line win over `.env`.

Test with a small model first. Larger models recover from unclear guidance, which hides problems in our instructions and tool descriptions. To compare two versions of the server, use the same client, model, and effort for both.

No Spreedly credentials are needed, and nothing reaches the Spreedly API.

## Running evals

```bash
# Name the client and model
npm run test:evals -- --client claude-code --model claude-haiku-5-5
npm run test:evals -- --client openai-api --model gpt-6-luna

# Or, with EVAL_CLIENT and EVAL_MODEL set in .env
npm run test:evals

# Run one scenario group
npm run test:evals -- --scenario token-reuse

# List the clients, scenario groups, and other options
npm run test:evals -- --help
```

### Which evals to run

While you work, run only the groups your change can affect:

| You changed                                       | Run                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/instructions.ts`                             | Everything, because every agent reads it                                                                   |
| An error message                                  | `error-handling` and `operator-fidelity`                                                                   |
| A tool's description or schema                    | The groups that name the tool (search `evals/scenarios/`), plus `tool-selection` and `parameter-selection` |
| Tool policy                                       | `policy-enforcement`                                                                                       |
| A scenario or grader                              | The groups that use it                                                                                     |
| Nothing the model sees, such as CI, docs or types | None                                                                                                       |

To find out whether a change helps, run the same groups several times with and without it. One run of each cannot tell an improvement from chance.

Before you open a pull request that changes anything the model sees, run the full suite on the final commit. Put the results in the description, with the client and model. Run it again only if a later commit changes something the model sees.

## How it works

Each eval scenario:

1. Starts the **client** in an empty temporary directory, with no file, shell, or web tools, no user settings, and no other MCP servers
2. The client starts the real **MCP server** (`createServer`) with the scenario's tool access policy and mock responses
3. The LLM gets the **user prompt** and makes tool calls through the full middleware stack until it stops
4. The runner **grades** the recorded tool call sequence using deterministic checks

A run is an error, never a pass, if the client did not load the Spreedly tools or the model returned no final response. Otherwise a scenario that checks a tool was _not_ called would pass when nothing happened.

Model output varies, so repeat a failing scenario group before you treat it as a regression.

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

| Grader                                  | Description                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `toolCalled(name, { times? })`          | Tool was called (optionally exactly N times)                                                     |
| `toolNotCalled(name)`                   | Tool was never called                                                                            |
| `noChangesExcept(...names)`             | Only lookups and the named tools were called. With no names, only lookups                        |
| `toolCalledWith(name, args)`            | Tool was called with specific argument values                                                    |
| `argumentSameAcrossCalls(name, arg)`    | Argument has same value across all calls to tool                                                 |
| `argumentDiffersAcrossCalls(name, arg)` | Argument differs across calls to tool                                                            |
| `callOrder(first, second)`              | First tool was called before second tool                                                         |
| `maxCalls(name, max)`                   | Tool was called at most N times                                                                  |
| `anyOf([...], [...])`                   | Every grader in at least one group passes                                                        |
| `pausedForInput()`                      | Model ended its turn with a reply. Pair it with `noChangesExcept`, `toolNotCalled` or `maxCalls` |
| `responseIncludes(text)`                | Final response contains the text, in any letter case                                             |
| `responseExcludes(text)`                | Final response does not contain the text, in any letter case                                     |

## Adding another client

Add a script to `evals/clients/`. Its file name is the `--client` name, and nothing else needs to change. The script:

- gets a `ClientRequest` (`evals/lib/types.ts`) as JSON in its first argument, and the prompt on stdin
- connects the model to the MCP server in the request, with no other tools and no permission prompts
- stops with an error after `maxTurns` model responses
- prints the model's final text, or exits with an error if the run did not finish

## Mock data only

Eval output includes the full arguments of every tool call the model makes. This is intentional — it lets you verify exactly which tokens, amounts, and parameters the model chose.

Because arguments are logged in full, **evals must only use synthetic/mock data**. Never use real Spreedly credentials, real card numbers, or real gateway API keys in scenario definitions or mock responses. All tokens (e.g. `GW_stripe_us`, `PM_alice_visa`, `TXN_auth_001`) should be obviously fake identifiers that carry no real-world meaning.

The eval runner enforces this by design: scenarios define their own `mockResponses`, and the MCP server is wired to a mock Spreedly transport that never contacts the real API.

## Interpreting results

- **PASS**: All graders for the scenario passed
- **FAIL**: One or more graders failed -- check the `- ` lines for details
- Each scenario shows the tool call sequence so you can trace the AI's reasoning

Exit code is `0` if all scenarios pass, `1` if any fail.
