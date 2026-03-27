<template>
  <AppLayout>
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div class="mb-8">
        <h1 class="text-3xl font-bold text-gray-900">Choose a Character</h1>
        <p class="mt-2 text-gray-600">Select an AI character to start chatting with</p>
      </div>

      <!-- Search and Filter -->
      <div class="mb-8 flex flex-col sm:flex-row gap-4">
        <div class="flex-1">
          <div class="relative">
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Search characters..."
              class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <svg
              class="absolute left-3 top-2.5 w-5 h-5 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>

        <select
          v-model="statusFilter"
          class="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <!-- Loading State -->
      <div v-if="isLoading" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        <div v-for="n in 8" :key="n" class="animate-pulse">
          <div class="bg-white rounded-lg shadow-sm overflow-hidden">
            <div class="aspect-square bg-gray-200"></div>
            <div class="p-4 space-y-3">
              <div class="h-4 bg-gray-200 rounded w-3/4"></div>
              <div class="h-3 bg-gray-200 rounded w-full"></div>
              <div class="h-3 bg-gray-200 rounded w-2/3"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Error State -->
      <div v-else-if="error" class="text-center py-12">
        <div class="text-red-500 mb-4">
          <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h3 class="text-lg font-medium text-gray-900 mb-2">Failed to load characters</h3>
        <p class="text-gray-600 mb-4">{{ error.message }}</p>
        <button
          @click="fetchCharacters"
          class="bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700"
        >
          Try again
        </button>
      </div>

      <!-- Character Grid -->
      <div v-else-if="filteredCharacters.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        <CharacterCard
          v-for="character in filteredCharacters"
          :key="character.id"
          :character="character"
          @select="handleCharacterSelect"
        />
      </div>

      <!-- Empty State -->
      <div v-else class="text-center py-12">
        <svg class="w-16 h-16 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
        <h3 class="text-lg font-medium text-gray-900 mb-2">No characters found</h3>
        <p class="text-gray-600">Try adjusting your search or filters</p>
      </div>

      <!-- Pagination -->
      <div v-if="pagination.totalPages > 1" class="mt-8 flex justify-center">
        <div class="flex items-center space-x-2">
          <button
            @click="currentPage--"
            :disabled="currentPage <= 1"
            class="px-3 py-2 rounded-lg border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Previous
          </button>
          <span class="text-gray-600">Page {{ currentPage }} of {{ pagination.totalPages }}</span>
          <button
            @click="currentPage++"
            :disabled="currentPage >= pagination.totalPages"
            class="px-3 py-2 rounded-lg border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useCharacterStore, useChatStore } from '@/stores'
import AppLayout from '@/components/AppLayout.vue'
import CharacterCard from '@/components/CharacterCard.vue'
import type { Character, ApiError } from '@/types'

const router = useRouter()
const characterStore = useCharacterStore()
const chatStore = useChatStore()

const searchQuery = ref('')
const statusFilter = ref('')
const currentPage = ref(1)

const isLoading = computed(() => characterStore.isLoading)
const error = computed(() => characterStore.error as ApiError | null)
const pagination = computed(() => characterStore.pagination)

const filteredCharacters = computed(() => {
  let chars = characterStore.characters

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    chars = chars.filter(c => 
      c.name.toLowerCase().includes(query) ||
      c.description.toLowerCase().includes(query)
    )
  }

  if (statusFilter.value) {
    chars = chars.filter(c => c.status === statusFilter.value)
  }

  return chars
})

const fetchCharacters = async () => {
  await characterStore.fetchCharacters({
    page: currentPage.value,
    limit: 20,
    status: statusFilter.value || undefined,
    search: searchQuery.value || undefined
  })
}

const handleCharacterSelect = async (character: Character) => {
  try {
    // Create a new chat session with this character
    const session = await chatStore.createSession(character.id)
    router.push(`/chat/${session.id}`)
  } catch (err) {
    console.error('Failed to create session:', err)
  }
}

watch([currentPage, statusFilter], () => {
  fetchCharacters()
})

onMounted(() => {
  fetchCharacters()
})
</script>
