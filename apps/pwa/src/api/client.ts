import axios, {
  type AxiosInstance,
  type AxiosError,
  type InternalAxiosRequestConfig
} from 'axios'
import type { ApiError, TokenResponse } from '@/types'

// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

// Create Axios instance
const apiClient: AxiosInstance = axios.create({
  baseURL: `${API_BASE_URL}/api/v1`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// Token management
let isRefreshing = false
let refreshSubscribers: ((token: string) => void)[] = []

const subscribeTokenRefresh = (callback: (token: string) => void): void => {
  refreshSubscribers.push(callback)
}

const onTokenRefreshed = (token: string): void => {
  refreshSubscribers.forEach(callback => callback(token))
  refreshSubscribers = []
}

const getAccessToken = (): string | null => {
  return localStorage.getItem('accessToken')
}

const getRefreshToken = (): string | null => {
  return localStorage.getItem('refreshToken')
}

const setTokens = (response: TokenResponse): void => {
  localStorage.setItem('accessToken', response.accessToken)
  localStorage.setItem('refreshToken', response.refreshToken)
  localStorage.setItem('tokenExpiry', String(Date.now() + response.expiresIn * 1000))
}

const clearTokens = (): void => {
  localStorage.removeItem('accessToken')
  localStorage.removeItem('refreshToken')
  localStorage.removeItem('tokenExpiry')
}

const refreshAccessToken = async (): Promise<string> => {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    throw new Error('No refresh token available')
  }

  const response = await axios.post<TokenResponse>(
    `${API_BASE_URL}/api/v1/auth/refresh`,
    { refreshToken }
  )

  setTokens(response.data)
  return response.data.accessToken
}

// Request interceptor - Add auth token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error: AxiosError) => {
    return Promise.reject(error)
  }
)

// Response interceptor - Handle token refresh and errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiError>) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    if (!originalRequest) {
      return Promise.reject(error)
    }

    // Handle 401 Unauthorized
    if (error.response?.status === 401 && !originalRequest._retry) {
      const errorCode = error.response.data?.code

      // Don't retry if token is invalid or missing
      if (
        errorCode === 'AUTH_INVALID_TOKEN' ||
        errorCode === 'AUTH_MISSING_TOKEN' ||
        errorCode === 'AUTH_INVALID_REFRESH_TOKEN'
      ) {
        clearTokens()
        window.location.href = '/login'
        return Promise.reject(error)
      }

      // Token expired - try to refresh
      if (errorCode === 'AUTH_EXPIRED_TOKEN') {
        if (isRefreshing) {
          // Wait for refresh to complete
          return new Promise((resolve) => {
            subscribeTokenRefresh((token: string) => {
              originalRequest.headers.Authorization = `Bearer ${token}`
              resolve(apiClient(originalRequest))
            })
          })
        }

        originalRequest._retry = true
        isRefreshing = true

        try {
          const newToken = await refreshAccessToken()
          onTokenRefreshed(newToken)
          originalRequest.headers.Authorization = `Bearer ${newToken}`
          return apiClient(originalRequest)
        } catch (refreshError) {
          clearTokens()
          window.location.href = '/login'
          return Promise.reject(refreshError)
        } finally {
          isRefreshing = false
        }
      }
    }

    // Transform error response
    if (error.response?.data) {
      const apiError: ApiError = {
        code: error.response.data.code || 'UNKNOWN_ERROR',
        status: error.response.status,
        message: error.response.data.message || 'An unknown error occurred',
        remediation: error.response.data.remediation,
        details: error.response.data.details,
        errors: error.response.data.errors
      }
      return Promise.reject(apiError)
    }

    return Promise.reject(error)
  }
)

// Auth API
export const authApi = {
  login: async (email: string, password: string) => {
    const response = await apiClient.post<TokenResponse>('/auth/login', {
      provider: 'password',
      email,
      password
    })
    setTokens(response.data)
    return response.data
  },

  register: async (email: string, password: string, name: string) => {
    const response = await apiClient.post<TokenResponse>('/auth/register', {
      email,
      password,
      name
    })
    setTokens(response.data)
    return response.data
  },

  logout: async () => {
    try {
      await apiClient.post('/auth/logout')
    } finally {
      clearTokens()
    }
  },

  refresh: async () => {
    const token = await refreshAccessToken()
    return token
  },

  getMe: async () => {
    const response = await apiClient.get('/auth/me')
    return response.data
  }
}

// Character API
export const characterApi = {
  list: async (params?: { page?: number; limit?: number; status?: string; search?: string }) => {
    const response = await apiClient.get('/characters', { params })
    return response.data
  },

  get: async (id: string) => {
    const response = await apiClient.get(`/characters/${id}`)
    return response.data
  }
}

// Chat API
export const chatApi = {
  listSessions: async (params?: { page?: number; limit?: number; characterId?: string }) => {
    const response = await apiClient.get('/chat/sessions', { params })
    return response.data
  },

  createSession: async (characterId: string) => {
    const response = await apiClient.post('/chat/sessions', { characterId })
    return response.data
  },

  getSession: async (sessionId: string) => {
    const response = await apiClient.get(`/chat/sessions/${sessionId}`)
    return response.data
  },

  deleteSession: async (sessionId: string) => {
    await apiClient.delete(`/chat/sessions/${sessionId}`)
  },

  getMessages: async (sessionId: string, params?: { page?: number; limit?: number; before?: string }) => {
    const response = await apiClient.get(`/chat/sessions/${sessionId}/messages`, { params })
    return response.data
  },

  submitFeedback: async (sessionId: string, messageId: string, rating: string, comment?: string) => {
    await apiClient.post(`/chat/sessions/${sessionId}/feedback`, {
      messageId,
      rating,
      comment
    })
  }
}

// Privacy API
export const privacyApi = {
  requestExport: async (data: { includeConversations: boolean; includeMemories: boolean; includeProfile: boolean; format: 'json' | 'zip' }) => {
    const response = await apiClient.post('/privacy/export', data)
    return response.data
  },

  getExportStatus: async (exportId: string) => {
    const response = await apiClient.get(`/privacy/export/${exportId}/status`)
    return response.data
  },

  downloadExport: async (exportId: string) => {
    const response = await apiClient.get(`/privacy/export/${exportId}/download`, {
      responseType: 'blob'
    })
    return response.data
  },

  requestDeletion: async (confirmationCode: string, reason?: string) => {
    const response = await apiClient.post('/privacy/delete', {
      confirmationCode,
      reason
    })
    return response.data
  },

  getDeletionStatus: async (deletionId: string) => {
    const response = await apiClient.get(`/privacy/delete/${deletionId}/status`)
    return response.data
  },

  getConsentPreferences: async () => {
    const response = await apiClient.get('/privacy/consent')
    return response.data
  },

  updateConsentPreferences: async (preferences: { dataRetention: boolean; analytics: boolean; marketing: boolean; thirdPartySharing: boolean }) => {
    const response = await apiClient.put('/privacy/consent', preferences)
    return response.data
  }
}

// SSE Chat Streaming
export const createChatStream = (
  sessionId: string,
  message: string,
  onStart: (data: { sessionId: string; timestamp: string; model: string }) => void,
  onToken: (content: string, index: number) => void,
  onComplete: (data: { messageId: string; tokens: number; finishReason: string; latencyMs: number; usage: any }) => void,
  onError: (error: { code: string; message: string; remediation?: string }) => void
): EventSource => {
  const token = getAccessToken()
  const url = new URL(`${API_BASE_URL}/api/v1/chat/sessions/${sessionId}/stream`)
  
  // Create EventSource with POST is not supported, so we'll use URL parameters for auth
  // In production, you'd want to use a custom fetch-based EventSource or a different approach
  const eventSource = new EventSource(url.toString(), {
    withCredentials: true
  })

  let buffer = ''

  eventSource.addEventListener('start', (event) => {
    try {
      const data = JSON.parse(event.data)
      onStart(data)
    } catch (e) {
      console.error('Failed to parse start event:', e)
    }
  })

  eventSource.addEventListener('token', (event) => {
    try {
      const data = JSON.parse(event.data)
      buffer += data.content
      onToken(data.content, data.index)
    } catch (e) {
      console.error('Failed to parse token event:', e)
    }
  })

  eventSource.addEventListener('complete', (event) => {
    try {
      const data = JSON.parse(event.data)
      onComplete(data)
      eventSource.close()
    } catch (e) {
      console.error('Failed to parse complete event:', e)
      eventSource.close()
    }
  })

  eventSource.addEventListener('error', (event) => {
    try {
      const data = JSON.parse(event.data)
      onError(data)
    } catch (e) {
      onError({
        code: 'STREAM_ERROR',
        message: 'An error occurred during streaming',
        remediation: 'Please try again'
      })
    }
    eventSource.close()
  })

  // Send the message via a separate POST request before starting the stream
  // This is a workaround since EventSource doesn't support POST
  apiClient.post(`/chat/sessions/${sessionId}/stream`, { message }).catch((error) => {
    onError({
      code: error.code || 'STREAM_ERROR',
      message: error.message || 'Failed to start chat stream',
      remediation: error.remediation || 'Please try again'
    })
    eventSource.close()
  })

  return eventSource
}

export { apiClient, getAccessToken, getRefreshToken, setTokens, clearTokens }
export default apiClient
