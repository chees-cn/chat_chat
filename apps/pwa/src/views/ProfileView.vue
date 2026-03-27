<template>
  <AppLayout>
    <div class="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div class="mb-8">
        <h1 class="text-3xl font-bold text-gray-900">Your Profile</h1>
        <p class="mt-2 text-gray-600">Manage your account settings</p>
      </div>

      <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div class="flex items-center space-x-4 mb-8">
          <div class="w-20 h-20 rounded-full bg-primary-100 flex items-center justify-center">
            <span class="text-3xl font-bold text-primary-700">{{ userInitials }}</span>
          </div>
          <div>
            <h2 class="text-xl font-semibold text-gray-900">{{ user?.name }}</h2>
            <p class="text-gray-600">{{ user?.email }}</p>
            <span
              :class="[
                'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium mt-1',
                user?.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
              ]"
            >
              {{ user?.status }}
            </span>
          </div>
        </div>

        <form @submit.prevent="handleSubmit" class="space-y-6">
          <div>
            <label for="name" class="block text-sm font-medium text-gray-700 mb-1">
              Full name
            </label>
            <input
              id="name"
              v-model="form.name"
              type="text"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              :disabled="isLoading"
            />
          </div>

          <div>
            <label for="email" class="block text-sm font-medium text-gray-700 mb-1">
              Email address
            </label>
            <input
              id="email"
              v-model="form.email"
              type="email"
              disabled
              class="w-full px-4 py-3 border border-gray-200 bg-gray-50 rounded-lg text-gray-500"
            />
            <p class="mt-1 text-xs text-gray-500">Email cannot be changed</p>
          </div>

          <div class="flex items-center justify-between pt-4">
            <button
              type="submit"
              :disabled="isLoading || !hasChanges"
              class="bg-primary-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <span v-if="isLoading">Saving...</span>
              <span v-else>Save Changes</span>
            </button>
          </div>
        </form>
      </div>

      <!-- Account Info -->
      <div class="mt-8 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 class="text-lg font-semibold text-gray-900 mb-4">Account Information</h3>
        
        <div class="space-y-4">
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-600">Role</span>
            <span class="font-medium text-gray-900 capitalize">{{ user?.role }}</span>
          </div>
          
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-600">Member since</span>
            <span class="font-medium text-gray-900">{{ memberSince }}</span>
          </div>

          <div class="flex justify-between py-2">
            <span class="text-gray-600">Tenant</span>
            <span class="font-medium text-gray-900">{{ user?.tenantId }}</span>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { ref, computed, reactive } from 'vue'
import { useAuthStore } from '@/stores/auth'
import AppLayout from '@/components/AppLayout.vue'
import { useToast } from '@/composables/useToast'

const authStore = useAuthStore()
const toast = useToast()

const isLoading = ref(false)

const user = computed(() => authStore.user)

const userInitials = computed(() => {
  if (!user.value?.name) return '?'
  return user.value.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
})

const memberSince = computed(() => {
  if (!user.value?.createdAt) return 'Unknown'
  return new Date(user.value.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
})

const form = reactive({
  name: user.value?.name || ''
})

const hasChanges = computed(() => {
  return form.name !== user.value?.name && form.name.length >= 2
})

const handleSubmit = async () => {
  if (!hasChanges.value) return

  isLoading.value = true
  try {
    // In a real app, you would call an API to update the profile
    authStore.updateUserProfile({ name: form.name })
    toast.success('Profile updated successfully')
  } catch (err) {
    toast.error('Failed to update profile')
  } finally {
    isLoading.value = false
  }
}
</script>
