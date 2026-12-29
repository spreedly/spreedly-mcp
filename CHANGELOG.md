# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- **Breaking:** requires Node.js 22 or later. Node.js 18 and 20 are end of life
- **Breaking:** five tools that change data now need `ADMINISTRATIVE_ENABLED=true`: `spreedly_payment_method_update`, `spreedly_payment_method_update_gratis`, `spreedly_payment_method_retain`, `spreedly_payment_method_delete_metadata`, and `spreedly_transaction_update`. They were on by default, although the docs said only read-only tools were. To keep using them, set `ADMINISTRATIVE_ENABLED=true` in the `env` block of your MCP client config. This also turns on 16 other tools, including the ones that create and update gateways, environments, and certificates.
- **Breaking:** a call with a field the tool does not list is now refused. Before, the field was ignored. If you have scripts or saved prompts, remove the extra fields. `spreedly_transaction_confirm` and `spreedly_gateway_store` no longer list some fields they used to accept, as described below
- Server instructions are now under 2,048 characters, so MCP clients that cut long instructions deliver all of them. Guidance for a single tool moved to that tool's description
- Error messages now say what to do next instead of suggesting a retry. After a timeout, a lost connection, or a 5xx, they say the request may have gone through and how to find it in the transaction list before a retry or fallback. Agents then use a fallback only if the transaction list shows the payment failed. After a 408, or any other reply that says the gateway result is unknown, they say to check with the gateway. A payment that failed with "Unable to communicate with the payment system." is treated the same way, unless it has the [`retryable_communication_exception`](https://developer.spreedly.com/docs/gateway-error-code-mapping) code. Only a [gateway outage](https://developer.spreedly.com/reference/response-codes) says to use the fallback at once
- A declined payment now also returns the gateway's error code as `errorCode`
- Calls to Spreedly now time out after 55 seconds instead of 30
- Amount descriptions follow the [documented format](https://developer.spreedly.com/docs/create-transactions): 10.00 USD is `1000`, 500 JPY is `50000`, and 1.234 KWD is `1234`
- Minimum versions are now `@modelcontextprotocol/sdk` 1.32.2 and `zod` 4.6.7. If you import this package as a library, update yours to match
- Some agents now ask which currency to use when a request only says "$", instead of assuming USD

### Fixed

- CommonJS code can now `require()` this package, on Node.js 22.12 or later
- `spreedly_gateway_verify` and `spreedly_gateway_general_credit` failed on every call because their schemas left out `gateway_token`. If `TRANSACTION_INITIATION_ENABLED` is on, agents can now issue general credits, which pay out with no earlier transaction
- `spreedly_gateway_create` and `spreedly_gateway_update` ignored `description`, `merchant_profile_key`, and `sub_merchant_key`, and create also ignored `sandbox`. All are now sent
- `spreedly_payment_method_delete_metadata` never sent `keys`, so it deleted nothing
- `spreedly_transaction_confirm` sent an empty request, so it failed for every payment type. It now takes the [documented fields](https://developer.spreedly.com/reference/confirm-transactions): `state`, `message`, `payment_method`, `nonce`, `device_data`, and `username` for PayPal and Venmo, and `payment_method_token` or `credit_card` for Stripe. Its other fields, which it ignored, are gone
- `spreedly_payment_method_create` now sends names and addresses given outside the card, `data`, and `managed`, and `spreedly_payment_method_update` also sends `managed`. Address fields such as `street` and `house_number_or_name`, `bank_name`, and Recover `custom_errors` by gateway type are also sent. All were dropped before
- `spreedly_gateway_store` now sends `gateway_specific_fields`. It no longer accepts `retain_on_success`, `ip`, or `order_id`, which it ignored
- A 404 now says what was not found, such as the gateway or the payment method
- The descriptions of `bank_account_number` and `bank_routing_number` were swapped
- A failed payment now returns the reason and the transaction token, instead of only "Validation failed."

### Security

- API requests no longer follow redirects
- Tool results no longer hide a long `gateway_transaction_id`, `merchant_profile_key`, `reference_token`, or `workflow_key`, so you can match results to your records. Events now show what happened and to what: `event_type`, `object_type`, and `object_key`
- Tool results now hide more secret fields and remove invisible characters
- The setup commands now name the npm registry for this package. If you open projects you don't trust, [install the server once](README.md#or-install-it-once) instead
- Updated dependencies, including security fixes

## [0.1.3] - 2026-08-28

### Security

- Publishes to npm via OIDC trusted publishing instead of a long-lived token. Package contents unchanged from 0.1.2.

## [0.1.2] - 2026-08-26

### Fixed

- MCP `initialize` handshake now reports the same version as `package.json` (it was stuck at `0.1.0`)

### Security

- Cleared 37 Dependabot alerts by moving transitive lockfile versions onto patched releases (including `hono`, `fast-uri`, `vite`, and `esbuild`). Added an `overrides` entry so `tsup` can use patched `esbuild`. `npm audit` reports 0 vulnerabilities.

## [0.1.1] - 2026-04-22

### Changed

- Replaced example token-shaped audit log values in the README with explicit placeholders to avoid false positives from secret scanners
- Bumped package metadata after `v0.1.0` was already tagged on origin
- Removed public GitHub Issues references from package metadata

## [0.1.0] - 2025-03-04

### Added

- Initial release with 82 MCP tools across 13 domains
- Gateways: create, list, show, update, redact, retain, authorize, purchase, verify, store, general credit, list supported, list transactions
- Transactions: list, show, update, capture, void, credit, complete, confirm, transcript, workflow authorize/purchase/verify
- Payment Methods: create, list, show, update, retain, redact, recache, list transactions, list events, delete metadata, update gratis, show event, list all events
- Receivers: list supported, create, list, show, update, redact, deliver, export
- Certificates: create, generate, list, update
- Environments: create, list, show, update, access secret CRUD, regenerate signing secret
- Merchant Profiles: create, list, show, update
- Sub-Merchants: create, list, show, update
- Events: list, show
- Protection: forward claim, list events, show event, create/show provider
- SCA: authenticate, create/show provider
- Card Refresher: inquiry, show inquiry, list inquiries
- Network Tokenization: card metadata, token status
- Credential isolation via closure-based transport
- Input sanitization against Unicode injection and MCP protocol fragments
- Error redaction preventing credential leakage
- Hardened tool descriptions against prompt injection
- Comprehensive test suite (123 tests)
- Documentation: README, AGENTS.md, llms.txt, SECURITY.md
