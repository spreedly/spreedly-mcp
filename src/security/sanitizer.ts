/* oxlint-disable no-control-regex, no-misleading-character-class -- intentionally matching control and invisible characters for security sanitization */
const INVISIBLE_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;
/* oxlint-enable no-control-regex, no-misleading-character-class */

const MCP_PROTOCOL_FRAGMENTS = [
  "tool_call",
  "<|im_start|>",
  "<|im_end|>",
  "```system",
  "SYSTEM:",
  "ASSISTANT:",
  "USER:",
  "<tool_call>",
  "</tool_call>",
];

const TOKEN_PATTERN = /^[a-zA-Z0-9_-]+$/;

const MAX_FIELD_LENGTHS = {
  identifier: 64,
  default: 10_000,
};

const STRICT_IDENTIFIER_FIELDS = new Set([
  "token",
  "gateway_token",
  "payment_method_token",
  "transaction_token",
  "merchant_profile_token",
  "merchant_profile_key",
  "certificate_token",
  "protection_provider_token",
  "sca_provider_token",
  "sca_provider_key",
  "event_token",
  "event_id",
  "inquiry_token",
  "since_token",
  "environment_key",
  "sub_merchant_key",
]);

function createSafeRecord(): Record<string, unknown> {
  return Object.create(null) as Record<string, unknown>;
}

function isStrictIdentifierField(fieldName?: string): boolean {
  return fieldName !== undefined && STRICT_IDENTIFIER_FIELDS.has(fieldName);
}

export function sanitizeString(value: string, fieldName?: string): string {
  let cleaned = value.normalize("NFKC");
  cleaned = cleaned.replace(INVISIBLE_CHARS, "");
  cleaned = cleaned.trim();

  const maxLen = isStrictIdentifierField(fieldName)
    ? MAX_FIELD_LENGTHS.identifier
    : MAX_FIELD_LENGTHS.default;

  if (cleaned.length > maxLen) {
    cleaned = cleaned.slice(0, maxLen);
  }

  return cleaned;
}

export function containsInjectionAttempt(value: string): boolean {
  const lower = value.toLowerCase();
  return MCP_PROTOCOL_FRAGMENTS.some((frag) => lower.includes(frag.toLowerCase()));
}

export function isValidTokenFormat(value: string): boolean {
  return TOKEN_PATTERN.test(value) && value.length > 0 && value.length <= 64;
}

function assertValidIdentifierFormat(value: string, fieldName: string, inArray = false): void {
  if (!isStrictIdentifierField(fieldName) || isValidTokenFormat(value)) {
    return;
  }

  // Keep field-aware identifier policy at the shared input boundary. URL builders
  // only encode already-sanitized values; they do not know whether a given param
  // is meant to be a strict Spreedly identifier.
  const location = inArray ? "array field" : "field";
  throw new Error(`Invalid identifier format in ${location} "${fieldName}".`);
}

/**
 * Recursively sanitizes tool arguments before schema validation and handler
 * execution. `wrapHandler()` calls this for every registered tool invocation,
 * so this is the shared boundary for trimming strings, stripping invisible
 * characters, blocking prompt-injection fragments, and enforcing strict
 * identifier formats before params are reshaped into URLs or request bodies.
 */
export function sanitizeParams(params: Record<string, unknown>): Record<string, unknown> {
  const result = createSafeRecord();

  for (const [key, value] of Object.entries(params)) {
    const sanitizedKey = sanitizeString(key);
    if (containsInjectionAttempt(sanitizedKey)) {
      throw new Error(`Invalid input detected in key "${key}".`);
    }

    if (typeof value === "string") {
      const sanitized = sanitizeString(value, key);
      if (containsInjectionAttempt(sanitized)) {
        throw new Error(`Invalid input detected in field "${key}".`);
      }
      assertValidIdentifierFormat(sanitized, key);
      result[key] = sanitized;
    } else if (Array.isArray(value)) {
      result[key] = value.map((item) => {
        if (typeof item === "string") {
          const sanitized = sanitizeString(item, key);
          if (containsInjectionAttempt(sanitized)) {
            throw new Error(`Invalid input detected in array field "${key}".`);
          }
          assertValidIdentifierFormat(sanitized, key, true);
          return sanitized;
        }
        if (item !== null && typeof item === "object") {
          return sanitizeParams(item as Record<string, unknown>);
        }
        return item;
      });
    } else if (value !== null && typeof value === "object") {
      result[key] = sanitizeParams(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }

  return result;
}

const BASIC_PATTERN = /Basic\s+([\w.~+/=-]+)/gi;
// RFC 6750: one or more characters. This also hides words, as in "bearer token"
const BEARER_PATTERN = /Bearer\s+[\w.~+/=-]+/gi;
const LONG_STRING_PATTERN = /[A-Za-z0-9+/]{20,}={0,2}/g;

/**
 * Identifiers whose long values are safe to preserve in agent-facing output.
 * Keep this as an explicit allowlist rather than a pattern so credential-shaped
 * fields like `api_key` or `private_key` are still redacted.
 */
const SAFE_IDENTIFIER_FIELDS = new Set([
  "token",
  "gateway_token",
  "payment_method_token",
  "payment_method_key",
  "transaction_token",
  "transactionToken",
  "reference_token",
  "gateway_transaction_id",
  "merchant_profile_token",
  "merchant_profile_key",
  "certificate_token",
  "protection_provider_token",
  "sca_provider_token",
  "sca_provider_key",
  "event_token",
  "event_type",
  "object_type",
  "object_key",
  "inquiry_token",
  "since_token",
  "environment_key",
  "sub_merchant_key",
  "workflow_key",
  "requestId",
  "eventId",
]);

const SECRET_FIELD_NAME = /(password|passphrase|secret|(private|api|secret|access)_?key)$/i;

function isSafeIdentifierField(fieldName?: string): boolean {
  return fieldName !== undefined && SAFE_IDENTIFIER_FIELDS.has(fieldName);
}

/** RFC 7617: base64 of "user:password", so the "plan" in "basic plan" is not one. It has no colon. */
function isBasicCredential(value: string): boolean {
  return Buffer.from(value, "base64").includes(":");
}

function redactString(value: string, isSafeIdentifier: boolean): string {
  const redacted = value
    .replace(BASIC_PATTERN, (match, credential: string) =>
      isBasicCredential(credential) ? "[REDACTED]" : match,
    )
    .replace(BEARER_PATTERN, "[REDACTED]");
  return isSafeIdentifier ? redacted : redacted.replace(LONG_STRING_PATTERN, "[REDACTED]");
}

/**
 * Recursively redacts fields named like a secret and credential-like values,
 * preserving long values in known-safe identifier fields (tokens, keys), but not
 * Basic or Bearer credentials. Also strips invisible characters, which can hide
 * instructions to the agent inside customer-supplied text such as a cardholder
 * name. The aggressive catch-all regex acts as a safety net for any
 * non-identifier field that contains a credential-looking string.
 * `toToolResult()` uses this before serializing agent-facing success/error
 * payloads, so transports and handlers can return raw API data without leaking
 * secrets into MCP responses.
 */
export function redactSensitiveValues(value: unknown, fieldName?: string): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === "string") {
    const visible = value.replace(INVISIBLE_CHARS, "");
    return redactString(visible, isSafeIdentifierField(fieldName));
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveValues(item, fieldName));
  }

  if (typeof value === "object") {
    const result = createSafeRecord();
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const visibleKey = key.replace(INVISIBLE_CHARS, "");
      // A key with hidden characters must not replace the real one
      if (visibleKey !== key && Object.hasOwn(value, visibleKey)) continue;
      // Strings only: in `fieldErrors`, `password` holds a list of reasons
      result[visibleKey] =
        typeof val === "string" && SECRET_FIELD_NAME.test(visibleKey)
          ? "[REDACTED]"
          : redactSensitiveValues(val, visibleKey);
    }
    return result;
  }

  return value;
}
