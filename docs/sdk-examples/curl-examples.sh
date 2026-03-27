#!/bin/bash
# Virtual Character Chat Platform API Examples
# Using curl for all API operations

# Configuration
API_BASE="https://api.virtualcharacters.example.com"
TOKEN=""
REFRESH_TOKEN=""
TENANT_ID=""
CHARACTER_ID=""
SESSION_ID=""

# ==============================================================================
# AUTHENTICATION
# ==============================================================================

# Login with email/password
echo "=== Login ==="
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "password",
    "email": "user@example.com",
    "password": "your_password"
  }')

# Extract tokens (requires jq)
TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.accessToken')
REFRESH_TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.refreshToken')
echo "Access token: ${TOKEN:0:20}..."

# Refresh token
echo "=== Refresh Token ==="
REFRESH_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"
    refreshToken: \"$REFRESH_TOKEN\"
  }")

TOKEN=$(echo $REFRESH_RESPONSE | jq -r '.accessToken')
echo "New access token: ${TOKEN:0:20}..."

# Get current user
echo "=== Get Current User ==="
curl -s -X GET "$API_BASE/api/v1/auth/me" \
  -H "Authorization: Bearer $TOKEN" | jq

# Logout
echo "=== Logout ==="
curl -s -X POST "$API_BASE/api/v1/auth/logout" \
  -H "Authorization: Bearer $TOKEN"
echo "Logged out"

# ==============================================================================
# TENANTS
# ==============================================================================

# List tenants
echo "=== List Tenants ==="
curl -s -X GET "$API_BASE/api/v1/tenants?page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN" | jq

# Create tenant
echo "=== Create Tenant ==="
TENANT_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/tenants" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "My Organization",
    "description": "Our virtual character workspace"
  }')

TENANT_ID=$(echo $TENANT_RESPONSE | jq -r '.id')
echo "Created tenant: $TENANT_ID"

# Get tenant details
echo "=== Get Tenant ==="
curl -s -X GET "$API_BASE/api/v1/tenants/$TENANT_ID" \
  -H "Authorization: Bearer $TOKEN" | jq

# Update tenant
echo "=== Update Tenant ==="
curl -s -X PATCH "$API_BASE/api/v1/tenants/$TENANT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Updated description",
    "settings": {
      "defaultLanguage": "en",
      "allowPublicCharacters": false,
      "requireMemoryReview": true
    }
  }' | jq

# List tenant users
echo "=== List Tenant Users ==="
curl -s -X GET "$API_BASE/api/v1/tenants/$TENANT_ID/users?page=1&limit=20" \
  -H "Authorization: Bearer $TOKEN" | jq

# Delete tenant (use with caution)
# curl -s -X DELETE "$API_BASE/api/v1/tenants/$TENANT_ID" \
#   -H "Authorization: Bearer $TOKEN"

# ==============================================================================
# CHARACTERS
# ==============================================================================

# List characters
echo "=== List Characters ==="
curl -s -X GET "$API_BASE/api/v1/characters?status=active&page=1&limit=20" \
  -H "Authorization: Bearer $TOKEN" | jq

# Create character
echo "=== Create Character ==="
CHARACTER_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/characters" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alice",
    "description": "A helpful AI assistant",
    "persona": {
      "name": "Alice",
      "backstory": "I am Alice, a helpful AI assistant designed to assist with various tasks.",
      "personality": "Friendly, professional, and knowledgeable",
      "speakingStyle": "Clear and concise",
      "exampleDialogs": [
        "User: Hello! Alice: Hi there! How can I help you today?"
      ]
    },
    "model": {
      "provider": "openai",
      "model": "gpt-4",
      "temperature": 0.7,
      "maxTokens": 2048
    },
    "memory": {
      "enabled": true,
      "retrievalCount": 5
    },
    "emotion": {
      "enabled": true,
      "defaultEmotion": "neutral"
    }
  }')

CHARACTER_ID=$(echo $CHARACTER_RESPONSE | jq -r '.id')
echo "Created character: $CHARACTER_ID"

# Get character details
echo "=== Get Character ==="
curl -s -X GET "$API_BASE/api/v1/characters/$CHARACTER_ID" \
  -H "Authorization: Bearer $TOKEN" | jq

# Update character
echo "=== Update Character ==="
curl -s -X PATCH "$API_BASE/api/v1/characters/$CHARACTER_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "An even more helpful AI assistant",
    "model": {
      "temperature": 0.8
    }
  }' | jq

# List character versions
echo "=== List Character Versions ==="
curl -s -X GET "$API_BASE/api/v1/characters/$CHARACTER_ID/versions" \
  -H "Authorization: Bearer $TOKEN" | jq

# Clone character
echo "=== Clone Character ==="
CLONE_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/characters/$CHARACTER_ID/clone" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alice Copy"
  }')
echo "Cloned character: $(echo $CLONE_RESPONSE | jq -r '.id')"

# Delete character (use with caution)
# curl -s -X DELETE "$API_BASE/api/v1/characters/$CHARACTER_ID" \
#   -H "Authorization: Bearer $TOKEN"

# ==============================================================================
# CHAT
# ==============================================================================

# Create chat session
echo "=== Create Chat Session ==="
SESSION_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/chat/sessions" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"
    characterId: \"$CHARACTER_ID\",
    title: \"My conversation with Alice\"
  }")

SESSION_ID=$(echo $SESSION_RESPONSE | jq -r '.id')
echo "Created session: $SESSION_ID"

# List chat sessions
echo "=== List Chat Sessions ==="
curl -s -X GET "$API_BASE/api/v1/chat/sessions?characterId=$CHARACTER_ID" \
  -H "Authorization: Bearer $TOKEN" | jq

# Get session details
echo "=== Get Chat Session ==="
curl -s -X GET "$API_BASE/api/v1/chat/sessions/$SESSION_ID" \
  -H "Authorization: Bearer $TOKEN" | jq

# Send message (streaming with SSE)
echo "=== Send Message (Streaming) ==="
echo "Streaming response:"
curl -N -X POST "$API_BASE/api/v1/chat/sessions/$SESSION_ID/stream" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{
    "message": "Hello! Tell me about yourself.",
    "context": {
      "useMemory": true,
      "maxTokens": 500
    }
  }'

# Get message history
echo "=== Get Message History ==="
curl -s -X GET "$API_BASE/api/v1/chat/sessions/$SESSION_ID/messages?page=1&limit=50" \
  -H "Authorization: Bearer $TOKEN" | jq

# Submit feedback
echo "=== Submit Feedback ==="
MESSAGE_ID="your-message-id"
curl -s -X POST "$API_BASE/api/v1/chat/sessions/$SESSION_ID/feedback" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"
    messageId: \"$MESSAGE_ID\",
    rating: 5,
    comment: \"Very helpful response!\"
  }"

# Delete session
# curl -s -X DELETE "$API_BASE/api/v1/chat/sessions/$SESSION_ID" \
#   -H "Authorization: Bearer $TOKEN"

# ==============================================================================
# MEMORY
# ==============================================================================

# Retrieve relevant memories
echo "=== Retrieve Memories ==="
curl -s -X POST "$API_BASE/api/v1/memory/retrieve" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"
    characterId: \"$CHARACTER_ID\",
    query: \"What did we discuss about programming?\",
    limit: 5,
    minConfidence: 0.7
  }" | jq

# List memories for review
echo "=== List Memories for Review ==="
curl -s -X GET "$API_BASE/api/v1/memory/review?status=pending" \
  -H "Authorization: Bearer $TOKEN" | jq

# Review memory
echo "=== Review Memory ==="
MEMORY_ID="your-memory-id"
curl -s -X POST "$API_BASE/api/v1/memory/$MEMORY_ID/review" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "approved",
    "reason": "Accurate and relevant"
  }' | jq

# Delete memory
# curl -s -X DELETE "$API_BASE/api/v1/memory/$MEMORY_ID" \
#   -H "Authorization: Bearer $TOKEN"

# ==============================================================================
# EMOTION
# ==============================================================================

# List emotion policies
echo "=== List Emotion Policies ==="
curl -s -X GET "$API_BASE/api/v1/emotion/policies" \
  -H "Authorization: Bearer $TOKEN" | jq

# Create emotion policy
echo "=== Create Emotion Policy ==="
POLICY_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/emotion/policies" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Friendly Assistant",
    "description": "Warm and approachable emotional responses",
    "emotions": [
      {
        "name": "happy",
        "description": "Positive and enthusiastic",
        "intensityRange": {"min": 0, "max": 1},
        "expression": "Cheerful and encouraging"
      },
      {
        "name": "empathetic",
        "description": "Understanding and supportive",
        "intensityRange": {"min": 0, "max": 1},
        "expression": "Warm and compassionate"
      }
    ],
    "defaultEmotion": "happy"
  }')

POLICY_ID=$(echo $POLICY_RESPONSE | jq -r '.id')
echo "Created policy: $POLICY_ID"

# Analyze text emotion
echo "=== Analyze Emotion ==="
curl -s -X POST "$API_BASE/api/v1/emotion/analyze" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "I am so excited about this new project!"
  }' | jq

# ==============================================================================
# ADMIN (Admin access required)
# ==============================================================================

# List all users
echo "=== List All Users (Admin) ==="
curl -s -X GET "$API_BASE/api/v1/admin/users" \
  -H "Authorization: Bearer $TOKEN" | jq

# Get user details
echo "=== Get User Details (Admin) ==="
USER_ID="user-uuid"
curl -s -X GET "$API_BASE/api/v1/admin/users/$USER_ID" \
  -H "Authorization: Bearer $TOKEN" | jq

# Suspend user
echo "=== Suspend User (Admin) ==="
curl -s -X POST "$API_BASE/api/v1/admin/users/$USER_ID/suspend" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Violation of terms of service",
    "duration": "P7D"
  }' | jq

# Get system stats
echo "=== System Stats (Admin) ==="
curl -s -X GET "$API_BASE/api/v1/admin/system/stats" \
  -H "Authorization: Bearer $TOKEN" | jq

# Get system health
echo "=== System Health (Admin) ==="
curl -s -X GET "$API_BASE/api/v1/admin/system/health" \
  -H "Authorization: Bearer $TOKEN" | jq

# ==============================================================================
# AUDIT
# ==============================================================================

# Query audit logs
echo "=== Query Audit Logs ==="
curl -s -X GET "$API_BASE/api/v1/audit/logs?action=CREATE&resource=character&from=2024-01-01T00:00:00Z&to=2024-01-31T23:59:59Z" \
  -H "Authorization: Bearer $TOKEN" | jq

# Export audit logs
echo "=== Export Audit Logs ==="
curl -s -X POST "$API_BASE/api/v1/audit/export" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "format": "json",
    "from": "2024-01-01T00:00:00Z",
    "to": "2024-01-31T23:59:59Z"
  }' | jq

# ==============================================================================
# PRIVACY
# ==============================================================================

# Request data export
echo "=== Request Data Export ==="
EXPORT_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/privacy/export" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "include": ["profile", "chat_history", "memories", "settings"],
    "format": "zip"
  }')

EXPORT_ID=$(echo $EXPORT_RESPONSE | jq -r '.id')
echo "Export job ID: $EXPORT_ID"

# Download export (when ready)
# curl -s -X GET "$API_BASE/api/v1/privacy/export/$EXPORT_ID/download" \
#   -H "Authorization: Bearer $TOKEN" \
#   -o "export_$EXPORT_ID.zip"

# Request data deletion
echo "=== Request Data Deletion ==="
DELETION_RESPONSE=$(curl -s -X POST "$API_BASE/api/v1/privacy/delete" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "confirmation": "DELETE_ALL_MY_DATA",
    "reason": "No longer using the service",
    "include": ["profile", "chat_history", "memories", "settings"]
  }')

echo "Deletion job: $(echo $DELETION_RESPONSE | jq -r '.id')"

# Get consent preferences
echo "=== Get Consent Preferences ==="
curl -s -X GET "$API_BASE/api/v1/privacy/consent" \
  -H "Authorization: Bearer $TOKEN" | jq

# Update consent preferences
echo "=== Update Consent Preferences ==="
curl -s -X PUT "$API_BASE/api/v1/privacy/consent" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "analytics": true,
    "marketing": false,
    "memoryStorage": true,
    "dataSharing": false
  }' | jq

echo "=== All examples completed ==="
