import { ref } from 'vue'

export function useLoadingState() {
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  const startLoading = () => {
    isLoading.value = true
    error.value = null
  }

  const stopLoading = () => {
    isLoading.value = false
  }

  const setError = (message: string) => {
    error.value = message
    isLoading.value = false
  }

  const clearError = () => {
    error.value = null
  }

  return {
    isLoading,
    error,
    startLoading,
    stopLoading,
    setError,
    clearError
  }
}
