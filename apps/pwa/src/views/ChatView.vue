<template>
  <AppLayout>
    <div class="h-[calc(100vh-4rem)] flex flex-col">
      <!-- Chat Header -->
      <div class="bg-white border-b px-4 py-3 flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <button
            @click="$router.push('/characters')"
            class="p-2 -ml-2 text-gray-600 hover:text-gray-900 lg:hidden"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          <div v-if="character" class="flex items-center space-x-3">
            <div class="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center">
              <span class="text-lg">{{ characterEmoji }}</span>
            </div>
            <div>
              <h2 class="font-semibold text-gray-900">{{ character.name }}</h2>
              <p class="text-xs text-gray-500">{{ character.persona?.personality || 'AI Character' }}</p>
            </div>
          </div>

          <div v-else class="flex items-center space-x-3">
            <div class="w-10 h-10 rounded-full bg-gray-100 animate-pulse"></div>
            <div class="space-y-2">
              <div class="w-24 h-4 bg-gray-100 rounded animate-pulse"></div>
              <div class="w-32 h-3 bg-gray-100 rounded animate-pulse"></div>
            </div>
          </div>
        </div>

        <button
          @click="showSessionMenu = !showSessionMenu"
          class="p-2 text-gray-600 hover:text-gray-900"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
          </svg>
        </button>
      </div>

      <!-- Messages Area -->
      <div ref="messagesContainer" class="flex-1 overflow-y-auto bg-gray-50 p-4">
        <div class="max-w-3xl mx-auto">
          <!-- Empty State -->
          <div v-if="messages.length === 0" class="text-center py-12">
            <div class="w-20 h-20 mx-auto bg-primary-100 rounded-full flex items-center justify-center mb-4">
              <span class="text-4xl">{{ characterEmoji }}</span>
            </div>
            <h3 class="text-lg font-medium text-gray-900 mb-2">Start a conversation</h3>
            <p class="text-gray-600 max-w-sm mx-auto">
              Say hello to {{ character?.name || 'your character' }} and start chatting!
            </p>
          </div>

          <!-- Message List -->
          <ChatMessageList v-else :messages="messages" />

          <!-- Scroll to bottom anchor -->
          <div ref="scrollAnchor"></div>
        </div>
      </div>

      <!-- Error Banner -->
      <div v-if="error" class="bg-red-50 border-t border-red-200 px-4 py-2">
        <div class="max-w-3xl mx-auto flex items-center justify-between">
          <p class="text-sm text-red-700">{{ error.message }}</p>
          <button @click="clearError" class="text-sm text-red-700 hover:text-red-800">
            Dismiss
          </button>
        </div>
      </div>

      <!-- Input Area -->
      <ChatInput
        :disabled="!canSend"
        :is-streaming="isStreaming"
        :placeholder="inputPlaceholder"
        @send="handleSend"
        @stop="handleStop"
      />
    </div>

    <!-- Session Menu Modal -->
    <div
      v-if="showSessionMenu"
      class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4"
      @click="showSessionMenu = false"
    >
      <div class="bg-white rounded-lg max-w-sm w-full p-6" @click.stop>
        <h3 class="text-lg font-semibold text-gray-900 mb-4">Chat Options</h3>
        <div class="space-y-3">
          <button
            @click="clearChat"
            class="w-full px-4 py-2 text-left text-red-600 hover:bg-red-50 rounded-lg"
          >
            Clear Chat History
          </button>
          <button
            @click="startNewChat"
            class="w-full px-4 py-2 text-left text-primary-600 hover:bg-primary-50 rounded-lg"
          >
            Start New Chat
          </button>
        </div>
        <button
          @click="showSessionMenu = false"
          class="mt-4 w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
        >
          Cancel
        </button>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useChatStore, useCharacterStore } from '@/stores'
import AppLayout from '@/components/AppLayout.vue'
import ChatMessageList from '@/components/ChatMessageList.vue'
import ChatInput from '@/components/ChatInput.vue'
import type { ApiError } from '@/types'

const route = useRoute()
const router = useRouter()
const chatStore = useChatStore()
const characterStore = useCharacterStore()

const messagesContainer = ref<HTMLDivElement | null>(null)
const scrollAnchor = ref<HTMLDivElement | null>(null)
const showSessionMenu = ref(false)

const sessionId = computed(() => route.params.sessionId as string)
const messages = computed(() => chatStore.messages)
const isLoading = computed(() => chatStore.isLoading)
const isStreaming = computed(() => chatStore.isStreaming)
const error = computed(() => chatStore.error as ApiError | null)
const currentSession = computed(() => chatStore.currentSession)

const character = computed(() => {
  if (!currentSession.value) return null
  return characterStore.getCharacterById(currentSession.value.characterId)
})

const characterEmoji = computed(() => {
  if (!character.value) return '🤖'
  const emojis = ['🤖', '👤', '🎭', '🌟', '💫', '✨', '🦋', '🌸', '🎨', '🎪']
  const index = character.value.name.charCodeAt(0) % emojis.length
  return emojis[index]
})

const canSend = computed(() => !isLoading.value && !!currentSession.value)

const inputPlaceholder = computed(() => {
  if (!character.value) return 'Type your message...'
  return `Message ${character.value.name}...`
})

const scrollToBottom = async () => {
  await nextTick()
  scrollAnchor.value?.scrollIntoView({ behavior: 'smooth' })
}

const handleSend = async (message: string) => {
  try {
    await chatStore.sendMessage(message)
    await scrollToBottom()
  } catch (err) {
    console.error('Failed to send message:', err)
  }
}

const handleStop = () => {
  chatStore.abortStream()
}

const clearChat = () => {
  showSessionMenu.value = false
  // In a real implementation, you might want to clear only the UI
  // or call an API to clear the session
  chatStore.messages = []
}

const startNewChat = async () => {
  showSessionMenu.value = false
  if (character.value) {
    try {
      const session = await chatStore.createSession(character.value.id)
      router.push(`/chat/${session.id}`)
    } catch (err) {
      console.error('Failed to create new session:', err)
    }
  }
}

const clearError = () => {
  chatStore.clearError()
}

// Load session data
const loadSession = async (id: string) => {
  if (!id) return

  try {
    await chatStore.fetchSession(id)
    await chatStore.fetchMessages(id)
    
    // Load character info if not already loaded
    if (currentSession.value && !characterStore.getCharacterById(currentSession.value.characterId)) {
      await characterStore.fetchCharacter(currentSession.value.characterId)
    }
    
    await scrollToBottom()
  } catch (err) {
    console.error('Failed to load session:', err)
    // Redirect to characters if session not found
    if ((err as ApiError).status === 404) {
      router.push('/characters')
    }
  }
}

// Watch for route changes
watch(() => route.params.sessionId, (newId) => {
  if (newId) {
    loadSession(newId as string)
  } else {
    chatStore.clearSession()
  }
})

// Watch messages for auto-scroll
watch(() => messages.value.length, () => {
  scrollToBottom()
})

onMounted(() => {
  if (sessionId.value) {
    loadSession(sessionId.value)
  }
})

onUnmounted(() => {
  chatStore.clearSession()
})
</script>
