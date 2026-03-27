import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi } from '@/api/client'
import type { User, TokenResponse, ApiError } from '@/types'

export const useAuthStore = defineStore('auth', () => {
  // State
  const user = ref<User | null>(null)
  const accessToken = ref<string | null>(localStorage.getItem('accessToken'))
  const refreshToken = ref<string | null>(localStorage.getItem('refreshToken'))
  const isLoading = ref(false)
  const error = ref<ApiError | null>(null)
  const isInitialized = ref(false)

  // Getters
  const isAuthenticated = computed(() => !!accessToken.value && !!user.value)
  const isAdmin = computed(() => user.value?.role === 'admin' || user.value?.role === 'super')
  const userTenantId = computed(() => user.value?.tenantId)

  // Actions
  const setAuthData = (data: TokenResponse) => {
    accessToken.value = data.accessToken
    refreshToken.value = data.refreshToken
    user.value = data.user
    error.value = null
  }

  const clearAuthData = () => {
    accessToken.value = null
    refreshToken.value = null
    user.value = null
    error.value = null
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    localStorage.removeItem('tokenExpiry')
  }

  const login = async (email: string, password: string): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await authApi.login(email, password)
      setAuthData(response)
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const register = async (email: string, password: string, name: string): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await authApi.register(email, password, name)
      setAuthData(response)
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const logout = async (): Promise<void> => {
    isLoading.value = true

    try {
      await authApi.logout()
    } finally {
      clearAuthData()
      isLoading.value = false
    }
  }

  const fetchCurrentUser = async (): Promise<void> => {
    try {
      const response = await authApi.getMe()
      user.value = response
    } catch (err) {
      clearAuthData()
      throw err
    }
  }

  const initializeAuth = async (): Promise<void> => {
    if (isInitialized.value) return

    const token = localStorage.getItem('accessToken')
    if (token) {
      try {
        await fetchCurrentUser()
        accessToken.value = token
        refreshToken.value = localStorage.getItem('refreshToken')
      } catch {
        clearAuthData()
      }
    }

    isInitialized.value = true
  }

  const updateUserProfile = (updates: Partial<User>) => {
    if (user.value) {
      user.value = { ...user.value, ...updates }
    }
  }

  return {
    // State
    user,
    accessToken,
    refreshToken,
    isLoading,
    error,
    isInitialized,
    // Getters
    isAuthenticated,
    isAdmin,
    userTenantId,
    // Actions
    login,
    register,
    logout,
    fetchCurrentUser,
    initializeAuth,
    setAuthData,
    clearAuthData,
    updateUserProfile
  }
})
