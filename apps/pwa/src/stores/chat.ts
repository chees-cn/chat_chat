import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { chatApi, createChatStream } from '@/api/client'
import type { 
  ChatSession, 
  ChatMessage, 
  ChatSessionListResponse, 
  MessageListResponse,
  ApiError,
  EmotionSnapshot 
} from '@/types'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  isStreaming?: boolean
  error?: string
  emotionSnapshot?: EmotionSnapshot
  createdAt: string
}

export const useChatStore = defineStore('chat', () => {
  // State
  const sessions = ref<ChatSession[]>([])
  const currentSession = ref<ChatSession | null>(null)
  const messages = ref<Message[]>([])
  const isLoading = ref(false)
  const isStreaming = ref(false)
  const error = ref<ApiError | null>(null)
  const activeStream = ref<EventSource | null>(null)
  const currentStreamingMessage = ref('')
  const pagination = ref({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
    hasNext: false,
    hasPrev: false
  })

  // Getters
  const hasActiveSession = computed(() => !!currentSession.value)
  
  const sessionMessages = computed(() => 
    currentSession.value 
      ? messages.value.filter(m => m.id.startsWith(currentSession.value!.id))
      : []
  )

  const canSendMessage = computed(() => 
    !isLoading.value && !isStreaming.value && hasActiveSession.value
  )

  // Actions
  const fetchSessions = async (params?: { 
    page?: number; 
    limit?: number; 
    characterId?: string 
  }): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response: ChatSessionListResponse = await chatApi.listSessions(params)
      sessions.value = response.items
      pagination.value = response.pagination
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const createSession = async (characterId: string): Promise<ChatSession> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await chatApi.createSession(characterId)
      sessions.value.unshift(response)
      currentSession.value = response
      messages.value = []
      return response
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const fetchSession = async (sessionId: string): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await chatApi.getSession(sessionId)
      currentSession.value = response
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const fetchMessages = async (sessionId: string, params?: { 
    page?: number; 
    limit?: number; 
    before?: string 
  }): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response: MessageListResponse = await chatApi.getMessages(sessionId, params)
      
      // Transform to Message format
      const transformedMessages: Message[] = response.items.map((msg: ChatMessage) => ({
        id: msg.id,
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
        createdAt: msg.createdAt,
        emotionSnapshot: msg.role === 'assistant' ? currentSession.value?.emotionSnapshot : undefined
      }))

      if (params?.page && params.page > 1) {
        messages.value = [...transformedMessages, ...messages.value]
      } else {
        messages.value = transformedMessages
      }

      pagination.value = response.pagination
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const sendMessage = async (content: string): Promise<void> => {
    if (!currentSession.value) {
      throw new Error('No active session')
    }

    const sessionId = currentSession.value.id

    // Add user message immediately
    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      createdAt: new Date().toISOString()
    }
    messages.value.push(userMessage)

    // Prepare assistant message
    const assistantMessage: Message = {
      id: `stream-${Date.now()}`,
      role: 'assistant',
      content: '',
      isStreaming: true,
      createdAt: new Date().toISOString()
    }
    messages.value.push(assistantMessage)

    isStreaming.value = true
    currentStreamingMessage.value = ''
    error.value = null

    return new Promise((resolve, reject) => {
      const stream = createChatStream(
        sessionId,
        content,
        // onStart
        (data) => {
          console.log('Stream started:', data.sessionId)
        },
        // onToken
        (tokenContent) => {
          currentStreamingMessage.value += tokenContent
          assistantMessage.content = currentStreamingMessage.value
        },
        // onComplete
        (data) => {
          assistantMessage.isStreaming = false
          assistantMessage.id = data.messageId
          isStreaming.value = false
          currentStreamingMessage.value = ''
          activeStream.value = null
          resolve()
        },
        // onError
        (streamError) => {
          assistantMessage.isStreaming = false
          assistantMessage.error = streamError.message
          error.value = streamError as ApiError
          isStreaming.value = false
          currentStreamingMessage.value = ''
          activeStream.value = null
          reject(streamError)
        }
      )

      activeStream.value = stream
    })
  }

  const abortStream = () => {
    if (activeStream.value) {
      activeStream.value.close()
      activeStream.value = null
      isStreaming.value = false
      
      // Mark the last assistant message as no longer streaming
      const lastMessage = messages.value[messages.value.length - 1]
      if (lastMessage && lastMessage.role === 'assistant') {
        lastMessage.isStreaming = false
      }
    }
  }

  const deleteSession = async (sessionId: string): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      await chatApi.deleteSession(sessionId)
      sessions.value = sessions.value.filter(s => s.id !== sessionId)
      
      if (currentSession.value?.id === sessionId) {
        currentSession.value = null
        messages.value = []
      }
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const submitFeedback = async (messageId: string, rating: 'positive' | 'negative' | 'neutral', comment?: string): Promise<void> => {
    if (!currentSession.value) return

    try {
      await chatApi.submitFeedback(currentSession.value.id, messageId, rating, comment)
    } catch (err) {
      console.error('Failed to submit feedback:', err)
    }
  }

  const clearSession = () => {
    currentSession.value = null
    messages.value = []
    abortStream()
  }

  const clearError = () => {
    error.value = null
  }

  return {
    // State
    sessions,
    currentSession,
    messages,
    isLoading,
    isStreaming,
    error,
    activeStream,
    currentStreamingMessage,
    pagination,
    // Getters
    hasActiveSession,
    sessionMessages,
    canSendMessage,
    // Actions
    fetchSessions,
    createSession,
    fetchSession,
    fetchMessages,
    sendMessage,
    abortStream,
    deleteSession,
    submitFeedback,
    clearSession,
    clearError
  }
})
