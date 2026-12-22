# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- **Breaking:** requires Node.js 22 or later. Node.js 18 and 20 are end of life
- Server instructions are now under 2,048 characters, so MCP clients that cut long instructions deliver all of them. Guidance for a single tool moved to that tool's description
- Timeout, 429, and 502/503/504 error messages now say what to do next instead of suggesting a retry

### Security

- Cleared all open Dependabot alerts, including `@modelcontextprotocol/sdk`, `zod`, and `proxy-addr` at runtime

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
