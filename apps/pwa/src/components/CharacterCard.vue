<template>
  <div class="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow cursor-pointer"
       @click="$emit('select', character)">
    <div class="aspect-square bg-gradient-to-br from-primary-100 to-primary-50 flex items-center justify-center">
      <img
        v-if="character.avatar"
        :src="character.avatar"
        :alt="character.name"
        class="w-full h-full object-cover"
      />
      <div v-else class="text-center p-4">
        <div class="w-20 h-20 mx-auto bg-primary-200 rounded-full flex items-center justify-center mb-2">
          <span class="text-3xl">{{ characterEmoji }}</span>
        </div>
      </div>
    </div>
    <div class="p-4">
      <div class="flex items-center justify-between mb-1">
        <h3 class="font-semibold text-gray-900 truncate">{{ character.name }}</h3>
        <span
          :class="[
            'px-2 py-0.5 text-xs rounded-full font-medium',
            statusClasses[character.status]
          ]"
        >
          {{ character.status }}
        </span>
      </div>
      <p class="text-sm text-gray-600 line-clamp-2">{{ character.description }}</p>
      <div class="mt-3 flex flex-wrap gap-1">
        <span
          v-for="interest in displayedInterests"
          :key="interest"
          class="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded-full"
        >
          {{ interest }}
        </span>
        <span v-if="remainingInterests > 0" class="text-xs text-gray-400">
          +{{ remainingInterests }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Character } from '@/types'

interface Props {
  character: Character
}

const props = defineProps<Props>()

defineEmits<{
  (e: 'select', character: Character): void
}>()

const statusClasses: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  draft: 'bg-gray-100 text-gray-800',
  archived: 'bg-yellow-100 text-yellow-800'
}

const characterEmoji = computed(() => {
  // Generate a consistent emoji based on character name
  const emojis = ['🤖', '👤', '🎭', '🌟', '💫', '✨', '🦋', '🌸', '🎨', '🎪']
  const index = props.character.name.charCodeAt(0) % emojis.length
  return emojis[index]
})

const displayedInterests = computed(() => {
  return props.character.persona?.interests?.slice(0, 3) || []
})

const remainingInterests = computed(() => {
  const total = props.character.persona?.interests?.length || 0
  return Math.max(0, total - 3)
})
</script>
