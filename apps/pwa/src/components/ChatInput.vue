<template>
  <div class="border-t bg-white p-4">
    <form @submit.prevent="handleSubmit" class="flex items-end space-x-2 max-w-4xl mx-auto">
      <div class="flex-1 relative">
        <textarea
          v-model="message"
          rows="1"
          class="w-full px-4 py-3 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          :placeholder="placeholder"
          :disabled="disabled"
          @keydown.enter.prevent="handleEnter"
          @input="autoResize"
          ref="textareaRef"
          style="min-height: 48px; max-height: 120px;"
        />
      </div>

      <button
        type="submit"
        :disabled="!canSubmit"
        class="flex-shrink-0 px-4 py-3 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        <svg v-if="!isStreaming" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
        </svg>
        <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </form>

    <!-- Character limit warning -->
    <div v-if="message.length > 9000" class="max-w-4xl mx-auto mt-2 text-right">
      <span :class="[
        'text-xs',
        message.length > 10000 ? 'text-red-500' : 'text-yellow-600'
      ]">
        {{ message.length }} / 10000
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

interface Props {
  disabled?: boolean
  isStreaming?: boolean
  placeholder?: string
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  isStreaming: false,
  placeholder: 'Type your message...'
})

const emit = defineEmits<{
  (e: 'send', message: string): void
  (e: 'stop'): void
}>()

const message = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)

const canSubmit = computed(() => {
  if (props.disabled) return false
  if (props.isStreaming) return true // Allow stopping
  return message.value.trim().length > 0 && message.value.length <= 10000
})

const handleSubmit = () => {
  if (props.isStreaming) {
    emit('stop')
    return
  }

  const trimmed = message.value.trim()
  if (trimmed && trimmed.length <= 10000) {
    emit('send', trimmed)
    message.value = ''
    resetTextarea()
  }
}

const handleEnter = (event: KeyboardEvent) => {
  if (!event.shiftKey) {
    handleSubmit()
  }
}

const autoResize = () => {
  const textarea = textareaRef.value
  if (!textarea) return

  textarea.style.height = 'auto'
  textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px'
}

const resetTextarea = () => {
  const textarea = textareaRef.value
  if (textarea) {
    textarea.style.height = '48px'
  }
}
</script>
