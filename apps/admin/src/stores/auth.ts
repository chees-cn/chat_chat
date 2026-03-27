import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

interface User {
  id: string
  username: string
  email: string
  role: 'admin' | 'moderator'
}

interface LoginCredentials {
  username: string
  password: string
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const token = ref<string | null>(localStorage.getItem('admin_token'))
  const loading = ref(false)
  const error = ref<string | null>(null)

  const isAuthenticated = computed(() => !!token.value && !!user.value)
  const isAdmin = computed(() => user.value?.role === 'admin')

  async function login(credentials: LoginCredentials): Promise<boolean> {
    loading.value = true
    error.value = null

    try {
      // TODO: Replace with actual API call
      // const response = await fetch('/api/admin/login', {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify(credentials),
      // })

      // Mock authentication for development
      await new Promise((resolve) => setTimeout(resolve, 500))

      if (credentials.username === 'admin' && credentials.password === 'admin') {
        const mockUser: User = {
          id: '1',
          username: credentials.username,
          email: 'admin@example.com',
          role: 'admin',
        }

        const mockToken = 'mock_jwt_token_' + Date.now()

        user.value = mockUser
        token.value = mockToken
        localStorage.setItem('admin_token', mockToken)
        localStorage.setItem('admin_user', JSON.stringify(mockUser))

        return true
      } else {
        error.value = 'Invalid username or password'
        return false
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Login failed'
      return false
    } finally {
      loading.value = false
    }
  }

  function logout(): void {
    user.value = null
    token.value = null
    localStorage.removeItem('admin_token')
    localStorage.removeItem('admin_user')
  }

  function initializeAuth(): void {
    const storedToken = localStorage.getItem('admin_token')
    const storedUser = localStorage.getItem('admin_user')

    if (storedToken && storedUser) {
      try {
        token.value = storedToken
        user.value = JSON.parse(storedUser)
      } catch {
        logout()
      }
    }
  }

  return {
    user,
    token,
    loading,
    error,
    isAuthenticated,
    isAdmin,
    login,
    logout,
    initializeAuth,
  }
})
