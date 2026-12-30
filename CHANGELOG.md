# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2027-01-04

This version has breaking changes. If your MCP client config uses `@latest`, it updates the next time the server starts.

### Changed

- **Breaking:** requires Node.js 22 or later
- **Breaking:** `spreedly_payment_method_update`, `spreedly_payment_method_update_gratis`, `spreedly_payment_method_retain`, `spreedly_payment_method_delete_metadata`, and `spreedly_transaction_update` now need `ADMINISTRATIVE_ENABLED=true` in the `env` block of your MCP client config. This also turns on the other administrative tools, such as the ones that create and update gateways
- Tools now refuse fields they don't list. Agents read the new list on their own, but one may stop and ask you if a saved prompt names a field that is gone
- Errors now tell the agent what to do next. If a payment may have gone through, they say to check before a retry or a fallback
- Calls to Spreedly now time out after 55 seconds instead of 30
- Some agents now ask which currency to use when a request only says "$", instead of assuming USD
- Server instructions are shorter, so MCP clients that cut long instructions deliver all of them
- If you import this package as a library, update `@modelcontextprotocol/sdk` to 1.32.2 and `zod` to 4.6.7

### Added

- `browser_info` on `spreedly_gateway_authorize` and `spreedly_gateway_verify`, for 3DS2 web payments
- Names and addresses outside the card, `data`, and `managed` on `spreedly_payment_method_create`, and `managed` on `spreedly_payment_method_update`
- `bank_name`, and address fields such as `street` and `house_number_or_name`
- A failed payment now returns the reason, the transaction token, and the gateway's error code as `errorCode`
- Results now show more IDs, such as `gateway_transaction_id` and `payment_method_key`, and events show what changed

### Fixed

- `spreedly_gateway_verify`, `spreedly_gateway_general_credit`, and `spreedly_transaction_confirm` now work as documented. Confirm takes the [fields](https://developer.spreedly.com/reference/confirm-transactions) for PayPal, Venmo, and Stripe
- `spreedly_payment_method_delete_metadata` now deletes the keys you list. If you used it before, run it again
- `spreedly_gateway_create` and `spreedly_gateway_update` now send `description`, `merchant_profile_key`, and `sub_merchant_key`, and create also sends `sandbox`. An update clears any of the first three that you leave out
- `spreedly_gateway_store` now sends `gateway_specific_fields`
- 3DS2 `test_scenario` and `exemption_type` now take the [documented](https://developer.spreedly.com/docs/spreedly-3ds2-global-guide) formats
- Amount descriptions now cover [currencies without two decimals](https://developer.spreedly.com/docs/create-transactions): 500 JPY is `50000`, and 1.234 KWD is `1234`
- Corrected the descriptions of `bank_account_number` and `bank_routing_number`
- A 404 now says what was not found, such as the gateway or the payment method
- CommonJS code can now `require()` this package, on Node.js 22.12 or later

### Security

- API requests no longer follow redirects
- Tool result sanitization hardened, and invisible characters removed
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
