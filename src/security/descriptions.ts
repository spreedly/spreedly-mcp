export const TOOL_DESCRIPTIONS = Object.freeze({
  // Gateways
  spreedly_gateway_create:
    "Creates a new gateway connection in Spreedly. Requires a gateway_type and optional credentials. Returns the created gateway configuration. This tool ONLY creates gateways and does not process payments. Before creating a new gateway, use spreedly_gateway_list to check if one already exists for your gateway type.",
  spreedly_gateway_list:
    "Lists all gateway connections configured in your Spreedly environment. Returns an array of gateway summaries. This tool ONLY reads data and does not modify anything.",
  spreedly_gateway_show:
    "Retrieves details of a single gateway by its token. Returns the full gateway configuration. This tool ONLY reads data and does not modify anything.",
  spreedly_gateway_update:
    "Updates an existing gateway's configuration. Requires a gateway_token and fields to update. Returns the updated gateway. This tool ONLY modifies the specified gateway.",
  spreedly_gateway_retain:
    "Marks a gateway to be retained beyond the default retention period. Returns the updated gateway. This tool ONLY modifies retention status.",
  spreedly_gateway_list_supported:
    "Lists all gateway types supported by Spreedly. Returns available gateway integrations and their capabilities. This tool ONLY reads reference data.",
  spreedly_gateway_list_transactions:
    "Lists transactions processed through a specific gateway. Returns transaction summaries. This tool ONLY reads data.",
  spreedly_gateway_authorize:
    "Authorizes a payment method against a specific gateway without capturing funds. Returns the transaction result. This tool creates an authorization hold. If the operator provides the gateway_token and payment_method_token in this request, use them directly, without looking them up first. If reusing a token from a prior step, only reuse it when nothing changed in customer, merchant, or purpose. Operator-provided values (amount, currency, payment method) are immutable. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions. Never retry with altered financial parameters.",
  spreedly_gateway_purchase:
    "Authorizes and captures a payment in a single step against a specific gateway. Returns the transaction result. This tool processes a payment. If the operator provides the gateway_token and payment_method_token in this request, use them directly, without looking them up first. If reusing a token from a prior step, only reuse it when nothing changed in customer, merchant, or purpose. Operator-provided values (amount, currency, payment method) are immutable. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions. Never retry with altered financial parameters.",
  spreedly_gateway_verify:
    "Verifies a payment method against a gateway without charging it. Returns the verification result. This tool ONLY verifies, it does not charge. If the operator provides the gateway_token and payment_method_token in this request, use them directly, without looking them up first. If reusing a token from a prior step, only reuse it when nothing changed in customer, merchant, or purpose.",
  spreedly_gateway_store:
    "Stores a payment method at a gateway for later use. Returns the storage transaction. This tool ONLY stores, it does not charge. If the operator provides the gateway_token and payment_method_token in this request, use them directly, without looking them up first. If reusing a token from a prior step, only reuse it when nothing changed in customer, merchant, or purpose.",
  spreedly_gateway_general_credit:
    "Issues a credit to a payment method through a gateway without a prior purchase. Returns the credit transaction. This tool creates a credit. If the operator provides the gateway_token and payment_method_token in this request, use them directly, without looking them up first. If reusing a token from a prior step, only reuse it when nothing changed in customer, merchant, or purpose. Operator-provided values (amount, currency, payment method) are immutable. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions. Never retry with altered financial parameters.",

  // Transactions
  spreedly_transaction_list:
    "Lists transactions in your Spreedly environment. Returns transaction summaries with pagination. This tool ONLY reads data.",
  spreedly_transaction_show:
    "Retrieves details of a single transaction by its token. Returns the full transaction record. This tool ONLY reads data.",
  spreedly_transaction_update:
    "Updates metadata on an existing transaction. Requires a transaction_token. This tool ONLY modifies transaction metadata.",
  spreedly_transaction_capture:
    "Captures a previously authorized transaction, fully or partially. Requires the transaction_token from the authorization. This tool captures funds. If the operator provides the transaction_token in this request, use it directly, without looking it up first. If reusing a transaction_token from a prior step, only reuse it when it refers to this exact authorization. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions. If an amount is specified, it is immutable -- never retry with a different amount.",
  spreedly_transaction_void:
    "Voids a previously authorized or captured transaction. Requires a transaction_token. This is irreversible. If the operator provides the transaction_token in this request, use it directly, without looking it up first. If reusing a transaction_token from a prior step, only reuse it when it refers to this exact transaction. Once it succeeds, never call it again for the same request. If it fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions.",
  spreedly_transaction_credit:
    "Refunds a previously captured transaction, fully or partially. Requires a transaction_token. This tool issues a refund. If the operator provides the transaction_token in this request, use it directly, without looking it up first. If reusing a transaction_token from a prior step, only reuse it when it refers to this exact captured transaction. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions. If an amount is specified, it is immutable -- never retry with a different amount.",
  spreedly_transaction_complete:
    "Completes a pending transaction that required further action. Requires a transaction_token. If the operator provides the transaction_token in this request, use it directly, without looking it up first. If reusing a transaction_token from a prior step, only reuse it when it refers to this exact pending transaction. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions.",
  spreedly_transaction_confirm:
    "Confirms a pending transaction. Requires a transaction_token. If the operator provides the transaction_token in this request, use it directly, without looking it up first. If reusing a transaction_token from a prior step, only reuse it when it refers to this exact pending transaction. Once it succeeds, never call it again for the same request. If this operation fails, report the error to the operator and wait for instructions. Do not retry unless the operator has given explicit retry instructions.",
  spreedly_transaction_transcript:
    "Retrieves the raw gateway communication transcript for a transaction. Returns request/response logs. This tool ONLY reads data.",

  // Payment Methods
  spreedly_payment_method_create:
    "Creates/tokenizes a new payment method in Spreedly. Returns the payment method token and details. This tool ONLY tokenizes, it does not charge. This operation handles sensitive card data (PAN/CVV).",
  spreedly_payment_method_list:
    "Lists payment methods in your Spreedly environment. Returns payment method summaries. This tool ONLY reads data.",
  spreedly_payment_method_show:
    "Retrieves details of a single payment method by its token. This tool ONLY reads data.",
  spreedly_payment_method_update:
    "Updates a payment method's non-sensitive fields. Requires a payment_method_token. This tool ONLY updates metadata.",
  spreedly_payment_method_retain:
    "Marks a payment method to be retained beyond the default retention period. This tool ONLY modifies retention status.",
  spreedly_payment_method_recache:
    "Recaches the CVV for a previously stored payment method. Requires the CVV to be provided again.",
  spreedly_payment_method_list_transactions:
    "Lists transactions for a specific payment method. This tool ONLY reads data.",
  spreedly_payment_method_list_events:
    "Lists lifecycle events for a specific payment method. This tool ONLY reads data.",
  spreedly_payment_method_delete_metadata:
    "Deletes custom metadata from a payment method. This tool ONLY removes metadata.",
  spreedly_payment_method_update_gratis:
    "Updates a managed payment method's details without a gateway interaction. This tool modifies payment method data.",
  spreedly_payment_method_show_event:
    "Retrieves a specific payment method event by token. This tool ONLY reads data.",
  spreedly_payment_method_list_all_events:
    "Lists all payment method events across your environment. This tool ONLY reads data.",

  // Certificates
  spreedly_certificate_create:
    "Creates a new certificate in Spreedly for Apple Pay or similar integrations. This tool ONLY creates certificates. Before creating, use spreedly_certificate_list to check for an existing one.",
  spreedly_certificate_generate:
    "Generates a new certificate signing request. This tool ONLY generates CSRs.",
  spreedly_certificate_list:
    "Lists all certificates in your Spreedly environment. This tool ONLY reads data.",
  spreedly_certificate_update:
    "Updates an existing certificate. This tool ONLY modifies the specified certificate.",

  // Environments
  spreedly_environment_create:
    "Creates a new Spreedly environment. Returns the environment configuration. This tool ONLY creates environments. Before creating, use spreedly_environment_list to check for an existing one.",
  spreedly_environment_list:
    "Lists all environments in your Spreedly organization. This tool ONLY reads data.",
  spreedly_environment_show:
    "Retrieves details of a single environment by its key. This tool ONLY reads data.",
  spreedly_environment_update:
    "Updates an existing environment's configuration. This tool ONLY modifies the specified environment.",

  // Merchant Profiles
  spreedly_merchant_profile_create:
    "Creates a new merchant profile. Returns the profile configuration. This tool ONLY creates profiles. Before creating, use spreedly_merchant_profile_list to check for an existing one.",
  spreedly_merchant_profile_list: "Lists all merchant profiles. This tool ONLY reads data.",
  spreedly_merchant_profile_show:
    "Retrieves details of a single merchant profile. This tool ONLY reads data.",
  spreedly_merchant_profile_update:
    "Updates an existing merchant profile. This tool ONLY modifies the specified profile.",

  // Sub Merchants
  spreedly_sub_merchant_create:
    "Creates a new sub-merchant. Returns the sub-merchant configuration. This tool ONLY creates sub-merchants. Before creating, use spreedly_sub_merchant_list to check for an existing one.",
  spreedly_sub_merchant_list: "Lists all sub-merchants. This tool ONLY reads data.",
  spreedly_sub_merchant_show:
    "Retrieves details of a single sub-merchant. This tool ONLY reads data.",
  spreedly_sub_merchant_update:
    "Updates an existing sub-merchant. This tool ONLY modifies the specified sub-merchant.",

  // Events
  spreedly_event_list:
    "Lists events in your Spreedly environment with pagination. Returns event summaries. This tool ONLY reads data.",
  spreedly_event_show:
    "Retrieves details of a single event by its ID. Returns the full event record. This tool ONLY reads data.",

  // Protection
  spreedly_protection_forward_claim:
    "Forwards a chargeback claim to the protection provider. This tool submits claim data.",
  spreedly_protection_list_events:
    "Lists protection events. Returns event summaries. This tool ONLY reads data.",
  spreedly_protection_show_event:
    "Retrieves a specific protection event. This tool ONLY reads data.",
  spreedly_protection_create_provider:
    "Creates a new protection provider on a merchant profile. This tool ONLY creates providers. Before creating, use spreedly_protection_show_provider to check for an existing one.",
  spreedly_protection_show_provider:
    "Retrieves details of a protection provider. This tool ONLY reads data.",

  // SCA
  spreedly_sca_authenticate:
    "Authenticates a payment method via an SCA provider for 3D Secure flows. Returns authentication data. If the operator provides the sca_provider_key and payment_method_token in this request, use them directly, without looking them up first. If reusing a token from a prior step, only reuse it when nothing changed in customer, merchant, or purpose.",
  spreedly_sca_create_provider:
    "Creates a new SCA provider on a merchant profile. This tool ONLY creates providers. Before creating, use spreedly_sca_show_provider to check for an existing one.",
  spreedly_sca_show_provider: "Retrieves details of an SCA provider. This tool ONLY reads data.",

  // Card Refresher
  spreedly_card_refresher_inquiry:
    "Submits a card refresher inquiry to check for updated card details. This tool initiates an inquiry.",
  spreedly_card_refresher_show_inquiry:
    "Retrieves details of a specific card refresher inquiry. This tool ONLY reads data.",
  spreedly_card_refresher_list_inquiries:
    "Lists card refresher inquiries. This tool ONLY reads data.",

  // Network Tokenization
  spreedly_network_tokenization_card_metadata:
    "Retrieves card metadata for a network token. This tool ONLY reads data.",
  spreedly_network_tokenization_token_status:
    "Retrieves the status of a network token. This tool ONLY reads data.",

  // Payment (show)
  spreedly_payment_show: "Retrieves details of a payment by its token. This tool ONLY reads data.",
} as const);
