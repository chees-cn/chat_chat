// Auth Types
export interface User {
  id: string
  email: string
  name: string
  avatar?: string
  role: 'user' | 'admin' | 'super'
  status: 'active' | 'suspended' | 'deactivated'
  tenantId: string
  createdAt: string
  updatedAt: string
}

export interface LoginRequest {
  provider: 'password' | 'google' | 'github' | 'microsoft'
  email?: string
  password?: string
  code?: string
}

export interface TokenResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  tokenType: string
  user: User
}

export interface RefreshRequest {
  refreshToken: string
}

// Tenant Types
export interface Tenant {
  id: string
  name: string
  slug: string
  status: 'active' | 'suspended' | 'pending_deletion'
  settings: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

// Character Types
export interface Character {
  id: string
  tenantId: string
  name: string
  description: string
  avatar?: string
  persona: CharacterPersona
  status: 'draft' | 'active' | 'archived'
  version: number
  emotionPolicyId?: string
  createdAt: string
  updatedAt: string
}

export interface CharacterPersona {
  background: string
  personality: string
  speakingStyle: string
  interests: string[]
  traits: Record<string, number>
  systemPrompt?: string
}

export interface CharacterListResponse {
  items: Character[]
  pagination: Pagination
}

// Chat Types
export interface ChatSession {
  id: string
  tenantId: string
  characterId: string
  userId: string
  title: string
  status: 'active' | 'closed'
  emotionSnapshot?: EmotionSnapshot
  createdAt: string
  updatedAt: string
}

export interface ChatMessage {
  id: string
  sessionId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  tokens?: number
  latencyMs?: number
  feedback?: MessageFeedback
  createdAt: string
}

export interface MessageFeedback {
  rating: 'positive' | 'negative' | 'neutral'
  comment?: string
}

export interface ChatMessageRequest {
  message: string
  context?: {
    useMemory?: boolean
    emotionOverride?: string
  }
}

export interface ChatSessionListResponse {
  items: ChatSession[]
  pagination: Pagination
}

export interface MessageListResponse {
  items: ChatMessage[]
  pagination: Pagination
}

// Emotion Types
export interface EmotionSnapshot {
  trust: number
  affection: number
  valence: number
  arousal: number
  intensity: number
  relationshipStage: 'stranger' | 'acquaintance' | 'friend' | 'close' | 'intimate'
  lastUpdated: string
}

// SSE Event Types
export interface SSEStartEvent {
  sessionId: string
  timestamp: string
  model: string
}

export interface SSETokenEvent {
  content: string
  index: number
}

export interface SSECompleteEvent {
  messageId: string
  tokens: number
  finishReason: 'stop' | 'length' | 'content_filter'
  latencyMs: number
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export interface SSEErrorEvent {
  code: string
  status: number
  message: string
  remediation: string
  details?: Record<string, unknown>
}

// Privacy Types
export interface DataExportRequest {
  includeConversations: boolean
  includeMemories: boolean
  includeProfile: boolean
  format: 'json' | 'zip'
}

export interface DataDeletionRequest {
  confirmationCode: string
  reason?: string
}

export interface ExportJob {
  id: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress?: number
  downloadUrl?: string
  expiresAt?: string
  createdAt: string
  completedAt?: string
}

export interface DeletionJob {
  id: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  estimatedCompletion?: string
  createdAt: string
  completedAt?: string
}

export interface ConsentPreferences {
  dataRetention: boolean
  analytics: boolean
  marketing: boolean
  thirdPartySharing: boolean
  updatedAt: string
}

// Pagination
export interface Pagination {
  page: number
  limit: number
  total: number
  totalPages: number
  hasNext: boolean
  hasPrev: boolean
}

// Error Types
export interface ApiError {
  code: string
  status: number
  message: string
  remediation?: string
  details?: Record<string, unknown>
  errors?: Array<{
    field: string
    message: string
    code: string
  }>
}

// API Response Types
export interface ApiResponse<T> {
  data: T
  success: boolean
}
