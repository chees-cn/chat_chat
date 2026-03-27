# Error Code Catalog

## Overview

The Virtual Character Chat Platform uses a standardized error model with machine-readable codes, HTTP status mapping, human-readable messages, and actionable remediation hints.

## Error Model Structure

```yaml
error:
  code: "ERROR_CODE"           # Machine-readable uppercase snake_case
  status: 400                  # HTTP status code
  message: "Human description" # User-friendly error message
  remediation: "How to fix"    # Actionable guidance
  details: {}                  # Optional additional context
```

## Error Code Categories

### AUTH - Authentication Errors (401)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `AUTH_MISSING_TOKEN` | 401 | Authentication token is required | Include a valid Bearer token in the Authorization header |
| `AUTH_INVALID_TOKEN` | 401 | The provided authentication token is invalid or expired | Refresh your token using /auth/refresh endpoint |
| `AUTH_EXPIRED_TOKEN` | 401 | Your session has expired | Re-authenticate using your credentials |
| `AUTH_INVALID_CREDENTIALS` | 401 | Invalid username or password | Check your credentials and try again |
| `AUTH_ACCOUNT_LOCKED` | 401 | Your account has been locked due to too many failed attempts | Wait 30 minutes or contact support to unlock |
| `AUTH_ACCOUNT_SUSPENDED` | 401 | Your account has been suspended | Contact your administrator for more information |
| `AUTH_OAUTH_FAILED` | 401 | OAuth authentication failed | Try again or use a different authentication method |
| `AUTH_INVALID_REFRESH_TOKEN` | 401 | The refresh token is invalid or has been revoked | Re-authenticate with your credentials |
| `AUTH_REFRESH_TOKEN_EXPIRED` | 401 | The refresh token has expired | Re-authenticate with your credentials |
| `AUTH_MFA_REQUIRED` | 401 | Multi-factor authentication is required | Complete the MFA challenge to continue |
| `AUTH_MFA_INVALID` | 401 | Invalid MFA code | Check your authenticator app and try again |
| `AUTH_INSUFFICIENT_PERMISSIONS` | 403 | You do not have permission to perform this action | Contact your administrator to request appropriate permissions |
| `AUTH_TOKEN_REVOKED` | 401 | This token has been revoked | Re-authenticate to obtain a new token |

### TENANT - Multi-tenant Errors (403, 404)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `TENANT_NOT_FOUND` | 404 | The requested tenant was not found | Verify the tenant ID and ensure you have access |
| `TENANT_ACCESS_DENIED` | 403 | You do not have access to this tenant | Ensure you are a member of the requested tenant |
| `TENANT_SUSPENDED` | 403 | This tenant has been suspended | Contact support for more information |
| `TENANT_DELETED` | 404 | This tenant has been deleted | The tenant is no longer available |
| `TENANT_LIMIT_REACHED` | 403 | You have reached the maximum number of tenants | Delete unused tenants or upgrade your plan |
| `TENANT_USER_LIMIT` | 403 | Tenant user limit reached | Remove inactive users or upgrade your plan |
| `TENANT_CHARACTER_LIMIT` | 403 | Tenant character limit reached | Archive unused characters or upgrade your plan |
| `TENANT_QUOTA_EXCEEDED` | 429 | Tenant quota exceeded for this billing period | Wait for the next billing period or upgrade |

### CHARACTER - Character Management Errors (400, 403, 404)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `CHARACTER_NOT_FOUND` | 404 | The requested character was not found | Verify the character ID and ensure it exists in your tenant |
| `CHARACTER_ACCESS_DENIED` | 403 | You do not have permission to access this character | Request access from the character owner or an administrator |
| `CHARACTER_NAME_EXISTS` | 409 | A character with this name already exists | Choose a different name for your character |
| `CHARACTER_INVALID_PERSONA` | 400 | The character persona configuration is invalid | Check persona fields for errors |
| `CHARACTER_INVALID_MODEL` | 400 | The model configuration is invalid | Verify model provider and parameters |
| `CHARACTER_ARCHIVED` | 400 | This character has been archived | Restore the character or use an active character |
| `CHARACTER_VERSION_NOT_FOUND` | 404 | The requested character version was not found | Verify the version ID |
| `CHARACTER_MAX_VERSIONS` | 400 | Maximum number of versions reached | Delete old versions to create new ones |

### CHAT - Chat Session Errors (400, 403, 404, 429)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `CHAT_SESSION_NOT_FOUND` | 404 | The chat session was not found | Verify the session ID |
| `CHAT_SESSION_CLOSED` | 400 | This chat session has been closed | Create a new chat session |
| `CHAT_SESSION_ACCESS_DENIED` | 403 | You do not have access to this chat session | Verify you are the session owner |
| `CHAT_CHARACTER_UNAVAILABLE` | 400 | The character is currently unavailable | Try again later or select a different character |
| `CHAT_MESSAGE_TOO_LONG` | 400 | Message exceeds maximum length | Shorten your message (max 10000 characters) |
| `CHAT_EMPTY_MESSAGE` | 400 | Message cannot be empty | Enter a message to send |
| `CHAT_MODEL_ERROR` | 500 | The language model encountered an error | Try again in a few moments |
| `CHAT_STREAM_ERROR` | 500 | An error occurred during message streaming | Refresh and try again |
| `CHAT_RATE_LIMIT` | 429 | Too many messages sent | Slow down and try again later |
| `CHAT_CONTENT_FILTERED` | 400 | Your message was flagged by content filters | Modify your message and try again |
| `CHAT_CONTEXT_TOO_LONG` | 400 | Conversation context exceeds maximum length | Start a new chat session |

### MEMORY - Memory System Errors (400, 403, 404)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `MEMORY_NOT_FOUND` | 404 | The memory entry was not found | Verify the memory ID |
| `MEMORY_ACCESS_DENIED` | 403 | You do not have permission to access this memory | Request access from the memory owner |
| `MEMORY_RETRIEVAL_ERROR` | 500 | Failed to retrieve relevant memories | Try again later |
| `MEMORY_MAX_ENTRIES` | 400 | Maximum memory entries reached | Delete old memories or upgrade your plan |
| `MEMORY_INVALID_QUERY` | 400 | Invalid memory query | Check your query parameters |
| `MEMORY_REVIEW_PENDING` | 400 | This memory is pending review | Wait for review completion or contact an admin |

### EMOTION - Emotion Configuration Errors (400, 403, 404)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `EMOTION_POLICY_NOT_FOUND` | 404 | The emotion policy was not found | Verify the policy ID |
| `EMOTION_POLICY_ACCESS_DENIED` | 403 | You do not have permission to modify this policy | Request admin access for emotion policies |
| `EMOTION_INVALID_DEFINITION` | 400 | Invalid emotion definition | Check emotion schema and required fields |
| `EMOTION_INVALID_TRANSITION` | 400 | Invalid emotion transition rule | Verify transition conditions |
| `EMOTION_ANALYSIS_ERROR` | 500 | Failed to analyze emotion | Try again later |
| `EMOTION_POLICY_IN_USE` | 400 | This policy is in use by characters | Reassign characters before deleting |

### ADMIN - Administrative Errors (403, 404)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `ADMIN_ACCESS_REQUIRED` | 403 | Administrator access is required for this operation | Contact a system administrator |
| `ADMIN_SUPER_ACCESS_REQUIRED` | 403 | Super administrator access is required | Contact your super administrator |
| `ADMIN_USER_NOT_FOUND` | 404 | The user was not found in the system | Verify the user ID |
| `ADMIN_TENANT_NOT_FOUND` | 404 | The tenant was not found | Verify the tenant ID |
| `ADMIN_CANNOT_SUSPEND_SELF` | 400 | You cannot suspend your own account | Have another administrator perform this action |
| `ADMIN_CANNOT_DELETE_SELF` | 400 | You cannot delete your own account | Have another administrator perform this action |
| `ADMIN_USER_ALREADY_SUSPENDED` | 400 | This user is already suspended | No action needed |
| `ADMIN_TENANT_ALREADY_SUSPENDED` | 400 | This tenant is already suspended | No action needed |
| `ADMIN_INVALID_ANNOUNCEMENT` | 400 | Invalid announcement data | Check announcement fields |

### AUDIT - Audit Log Errors (403, 404)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `AUDIT_ACCESS_DENIED` | 403 | You do not have permission to access audit logs | Request audit access from an administrator |
| `AUDIT_INVALID_DATE_RANGE` | 400 | Invalid date range for audit query | Ensure start date is before end date |
| `AUDIT_RANGE_TOO_LARGE` | 400 | Date range exceeds maximum allowed | Reduce the date range (max 90 days) |
| `AUDIT_EXPORT_FAILED` | 500 | Failed to export audit logs | Try again later |
| `AUDIT_EXPORT_NOT_FOUND` | 404 | Export job not found | Verify the export job ID |

### PRIVACY - Data Privacy Errors (400, 403, 404, 429)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `PRIVACY_EXPORT_RATE_LIMIT` | 429 | Export requests are rate limited | Wait before requesting another export |
| `PRIVACY_EXPORT_NOT_READY` | 400 | Export is not yet complete | Wait for the export to complete |
| `PRIVACY_EXPORT_EXPIRED` | 410 | This export has expired | Request a new export |
| `PRIVACY_DELETE_INVALID_CONFIRMATION` | 400 | Invalid confirmation code | Enter exactly "DELETE_ALL_MY_DATA" to confirm |
| `PRIVACY_DELETE_IN_PROGRESS` | 400 | A deletion request is already in progress | Wait for the current deletion to complete |
| `PRIVACY_DELETE_FAILED` | 500 | Data deletion failed | Contact support for assistance |
| `PRIVACY_DELETE_NOT_FOUND` | 404 | Deletion request not found | Verify the deletion request ID |

### VALIDATION - Input Validation Errors (400)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `VALIDATION_REQUIRED_FIELD` | 400 | A required field is missing | Include all required fields in your request |
| `VALIDATION_INVALID_FORMAT` | 400 | Invalid data format | Check the field format requirements |
| `VALIDATION_INVALID_TYPE` | 400 | Invalid data type | Ensure field values match expected types |
| `VALIDATION_TOO_LONG` | 400 | Field value exceeds maximum length | Shorten the value |
| `VALIDATION_TOO_SHORT` | 400 | Field value is too short | Provide a longer value |
| `VALIDATION_INVALID_EMAIL` | 400 | Invalid email address format | Enter a valid email address |
| `VALIDATION_INVALID_UUID` | 400 | Invalid UUID format | Provide a valid UUID |
| `VALIDATION_INVALID_DATE` | 400 | Invalid date format | Use ISO 8601 date format |
| `VALIDATION_INVALID_ENUM` | 400 | Invalid enum value | Use one of the allowed values |
| `VALIDATION_INVALID_JSON` | 400 | Invalid JSON in request body | Check your request body syntax |
| `VALIDATION_INVALID_PARAMETER` | 400 | Invalid query parameter | Check parameter name and value |

### RATE_LIMIT - Rate Limiting Errors (429)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `RATE_LIMIT_EXCEEDED` | 429 | You have exceeded the rate limit | Wait before retrying. Check X-RateLimit-Reset header |
| `RATE_LIMIT_BURST` | 429 | Request burst limit exceeded | Space out your requests |
| `RATE_LIMIT_DAILY` | 429 | Daily request limit exceeded | Wait until tomorrow or upgrade your plan |
| `RATE_LIMIT_CONCURRENT` | 429 | Too many concurrent requests | Complete some requests before starting new ones |

### INTERNAL - Server Errors (500, 502, 503, 504)

| Code | HTTP | Message | Remediation |
|------|------|---------|-------------|
| `INTERNAL_ERROR` | 500 | An internal server error occurred | Try again later or contact support |
| `INTERNAL_DATABASE_ERROR` | 500 | Database operation failed | Try again later |
| `INTERNAL_CACHE_ERROR` | 500 | Cache operation failed | Try again later |
| `INTERNAL_LLM_ERROR` | 502 | Language model service unavailable | Try again later |
| `INTERNAL_VECTOR_DB_ERROR` | 502 | Vector database unavailable | Try again later |
| `SERVICE_UNAVAILABLE` | 503 | Service temporarily unavailable | Try again later |
| `SERVICE_MAINTENANCE` | 503 | Service is under maintenance | Check status page for updates |
| `GATEWAY_TIMEOUT` | 504 | Request timed out | Try again with a simpler request |

## HTTP Status Code Reference

| Status | Meaning | Usage |
|--------|---------|-------|
| 200 | OK | Successful GET, PUT, PATCH |
| 201 | Created | Successful POST creating resource |
| 204 | No Content | Successful DELETE |
| 400 | Bad Request | Validation errors, malformed requests |
| 401 | Unauthorized | Authentication required or failed |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Resource conflict (e.g., duplicate) |
| 410 | Gone | Resource permanently unavailable |
| 422 | Unprocessable Entity | Semantic validation errors |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server error |
| 502 | Bad Gateway | Upstream service error |
| 503 | Service Unavailable | Service temporarily down |
| 504 | Gateway Timeout | Upstream timeout |

## Error Response Headers

| Header | Description |
|--------|-------------|
| `X-Request-Id` | Unique request identifier for support |
| `X-RateLimit-Limit` | Request limit for the window |
| `X-RateLimit-Remaining` | Remaining requests in window |
| `X-RateLimit-Reset` | Unix timestamp when limit resets |
| `Retry-After` | Seconds to wait before retry (429/503) |

## Error Code Naming Convention

Error codes follow the pattern: `{DOMAIN}_{ERROR_TYPE}`

- **DOMAIN**: Uppercase domain identifier (AUTH, TENANT, CHARACTER, CHAT, etc.)
- **ERROR_TYPE**: Uppercase snake_case describing the error

Examples:
- `AUTH_INVALID_CREDENTIALS`
- `CHARACTER_NOT_FOUND`
- `RATE_LIMIT_EXCEEDED`
- `INTERNAL_DATABASE_ERROR`
