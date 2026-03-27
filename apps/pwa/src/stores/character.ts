import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { characterApi } from '@/api/client'
import type { Character, CharacterListResponse, ApiError } from '@/types'

export const useCharacterStore = defineStore('character', () => {
  // State
  const characters = ref<Character[]>([])
  const currentCharacter = ref<Character | null>(null)
  const isLoading = ref(false)
  const error = ref<ApiError | null>(null)
  const pagination = ref({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNext: false,
    hasPrev: false
  })

  // Getters
  const activeCharacters = computed(() => 
    characters.value.filter(c => c.status === 'active')
  )

  const getCharacterById = computed(() => (id: string) => 
    characters.value.find(c => c.id === id)
  )

  // Actions
  const fetchCharacters = async (params?: { 
    page?: number; 
    limit?: number; 
    status?: string; 
    search?: string 
  }): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response: CharacterListResponse = await characterApi.list(params)
      characters.value = response.items
      pagination.value = response.pagination
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const fetchCharacter = async (id: string): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await characterApi.get(id)
      currentCharacter.value = response

      // Update in list if exists
      const index = characters.value.findIndex(c => c.id === id)
      if (index !== -1) {
        characters.value[index] = response
      }
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const setCurrentCharacter = (character: Character | null) => {
    currentCharacter.value = character
  }

  const clearError = () => {
    error.value = null
  }

  return {
    // State
    characters,
    currentCharacter,
    isLoading,
    error,
    pagination,
    // Getters
    activeCharacters,
    getCharacterById,
    // Actions
    fetchCharacters,
    fetchCharacter,
    setCurrentCharacter,
    clearError
  }
})
