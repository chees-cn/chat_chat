<template>
  <div class="flex flex-col space-y-4">
    <div
      v-for="message in messages"
      :key="message.id"
      :class="[
        'flex w-full',
        message.role === 'user' ? 'justify-end' : 'justify-start'
      ]"
    >
      <!-- Assistant Avatar -->
      <div
        v-if="message.role === 'assistant'"
        class="flex-shrink-0 mr-2"
      >
        <div class="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
          <span class="text-primary-600 text-sm">🤖</span>
        </div>
      </div>

      <!-- Message Bubble -->
      <div
        :class="[
          'max-w-[75%] px-4 py-2 rounded-2xl',
          message.role === 'user'
            ? 'bg-primary-600 text-white rounded-br-none'
            : 'bg-gray-100 text-gray-900 rounded-bl-none'
        ]"
      >
        <div v-if="message.error" class="text-red-400 text-sm">
          Error: {{ message.error }}
        </div>
        <div v-else class="whitespace-pre-wrap">{{ message.content }}</div>

        <!-- Streaming indicator -->
        <div v-if="message.isStreaming" class="mt-1 flex space-x-1">
          <span class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"></span>
          <span class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0.1s"></span>
          <span class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0.2s"></span>
        </div>

        <!-- Emotion indicator -->
        <div
          v-if="message.role === 'assistant' && message.emotionSnapshot"
          class="mt-2 flex items-center space-x-2 text-xs"
          :class="message.role === 'user' ? 'text-primary-200' : 'text-gray-500'"
        >
          <span>{{ emotionEmoji }}</span>
          <span>{{ message.emotionSnapshot.relationshipStage }}</span>
        </div>
      </div>

      <!-- User Avatar -->
      <div
        v-if="message.role === 'user'"
        class="flex-shrink-0 ml-2"
      >
        <div class="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center">
          <span class="text-gray-600 text-sm">👤</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Message } from '@/stores/chat'

interface Props {
  messages: Message[]
}

const props = defineProps<Props>()

const emotionEmoji = computed(() => {
  // Get the last assistant message's emotion
  const lastAssistantMsg = [...props.messages]
    .reverse()
    .find(m => m.role === 'assistant' && m.emotionSnapshot)
  
  if (!lastAssistantMsg?.emotionSnapshot) return '😐'
  
  const { trust, affection } = lastAssistantMsg.emotionSnapshot
  
  if (trust > 70 && affection > 70) return '😊'
  if (trust > 50 && affection > 50) return '🙂'
  if (trust < 30 || affection < 30) return '😕'
  return '😐'
})
</script>
