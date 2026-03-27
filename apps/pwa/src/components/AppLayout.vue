<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Mobile Header -->
    <header class="bg-white shadow-sm sticky top-0 z-50">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex justify-between items-center h-14">
          <!-- Logo -->
          <div class="flex items-center">
            <router-link to="/" class="flex items-center space-x-2">
              <div class="w-8 h-8 bg-primary-500 rounded-lg flex items-center justify-center">
                <span class="text-white font-bold text-sm">V</span>
              </div>
              <span class="font-semibold text-gray-900 text-lg hidden sm:block">VChat</span>
            </router-link>
          </div>

          <!-- Navigation - Desktop -->
          <nav v-if="isAuthenticated" class="hidden md:flex space-x-8">
            <router-link
              to="/characters"
              class="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium"
              :class="{ 'text-primary-600 bg-primary-50': $route.path === '/characters' }"
            >
              Characters
            </router-link>
            <router-link
              to="/chat"
              class="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium"
              :class="{ 'text-primary-600 bg-primary-50': $route.path.startsWith('/chat') }"
            >
              Chat
            </router-link>
          </nav>

          <!-- User Menu -->
          <div class="flex items-center space-x-4">
            <template v-if="isAuthenticated">
              <!-- Mobile Menu Button -->
              <button
                @click="isMobileMenuOpen = !isMobileMenuOpen"
                class="md:hidden p-2 rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100"
              >
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              <!-- Desktop User Menu -->
              <div class="hidden md:flex items-center space-x-4">
                <router-link
                  to="/privacy"
                  class="text-gray-600 hover:text-gray-900 text-sm font-medium"
                >
                  Privacy
                </router-link>
                <div class="relative">
                  <button
                    @click="isUserMenuOpen = !isUserMenuOpen"
                    class="flex items-center space-x-2 text-gray-700 hover:text-gray-900 focus:outline-none"
                  >
                    <div class="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                      <span class="text-primary-700 font-medium text-sm">
                        {{ userInitials }}
                      </span>
                    </div>
                    <span class="text-sm font-medium hidden lg:block">{{ user?.name }}</span>
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  <!-- Dropdown -->
                  <div
                    v-if="isUserMenuOpen"
                    class="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50"
                  >
                    <router-link
                      to="/profile"
                      class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                      @click="isUserMenuOpen = false"
                    >
                      Profile
                    </router-link>
                    <router-link
                      to="/privacy"
                      class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                      @click="isUserMenuOpen = false"
                    >
                      Privacy Center
                    </router-link>
                    <hr class="my-1" />
                    <button
                      @click="handleLogout"
                      class="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              </div>
            </template>

            <template v-else>
              <router-link
                to="/login"
                class="text-gray-600 hover:text-gray-900 text-sm font-medium"
              >
                Sign in
              </router-link>
              <router-link
                to="/register"
                class="bg-primary-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-primary-700"
              >
                Sign up
              </router-link>
            </template>
          </div>
        </div>
      </div>

      <!-- Mobile Menu -->
      <div v-if="isMobileMenuOpen && isAuthenticated" class="md:hidden border-t">
        <div class="px-2 pt-2 pb-3 space-y-1">
          <router-link
            to="/characters"
            class="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-50"
            :class="{ 'text-primary-600 bg-primary-50': $route.path === '/characters' }"
            @click="isMobileMenuOpen = false"
          >
            Characters
          </router-link>
          <router-link
            to="/chat"
            class="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-50"
            :class="{ 'text-primary-600 bg-primary-50': $route.path.startsWith('/chat') }"
            @click="isMobileMenuOpen = false"
          >
            Chat
          </router-link>
          <router-link
            to="/privacy"
            class="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-50"
            :class="{ 'text-primary-600 bg-primary-50': $route.path === '/privacy' }"
            @click="isMobileMenuOpen = false"
          >
            Privacy Center
          </router-link>
          <router-link
            to="/profile"
            class="block px-3 py-2 rounded-md text-base font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-50"
            :class="{ 'text-primary-600 bg-primary-50': $route.path === '/profile' }"
            @click="isMobileMenuOpen = false"
          >
            Profile
          </router-link>
          <button
            @click="handleLogout"
            class="block w-full text-left px-3 py-2 rounded-md text-base font-medium text-red-600 hover:bg-gray-50"
          >
            Logout
          </button>
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main>
      <slot />
    </main>

    <!-- Toast Container -->
    <div class="fixed bottom-4 right-4 z-50 space-y-2">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          :class="[
            'px-4 py-3 rounded-lg shadow-lg text-white text-sm font-medium max-w-sm',
            {
              'bg-green-500': toast.type === 'success',
              'bg-red-500': toast.type === 'error',
              'bg-yellow-500': toast.type === 'warning',
              'bg-blue-500': toast.type === 'info'
            }
          ]"
        >
          {{ toast.message }}
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const authStore = useAuthStore()
const { toasts } = useToast()

const isUserMenuOpen = ref(false)
const isMobileMenuOpen = ref(false)

const isAuthenticated = computed(() => authStore.isAuthenticated)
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

const handleLogout = async () => {
  isUserMenuOpen.value = false
  isMobileMenuOpen.value = false
  await authStore.logout()
  router.push('/login')
}

// Close menus when clicking outside
window.addEventListener('click', (e: MouseEvent) => {
  const target = e.target as HTMLElement
  if (!target.closest('.relative')) {
    isUserMenuOpen.value = false
  }
})
</script>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(100%);
}

.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}
</style>
