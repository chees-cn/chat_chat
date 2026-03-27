<template>
  <AppLayout>
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div class="mb-8">
        <h1 class="text-3xl font-bold text-gray-900">Privacy Center</h1>
        <p class="mt-2 text-gray-600">Manage your data and privacy settings</p>
      </div>

      <div class="space-y-8">
        <!-- Consent Preferences -->
        <section class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 class="text-xl font-semibold text-gray-900 mb-4">Consent Preferences</h2>
          
          <div v-if="privacyStore.isLoading && !consentLoaded" class="space-y-4">
            <div v-for="n in 4" :key="n" class="animate-pulse">
              <div class="h-4 bg-gray-200 rounded w-3/4"></div>
            </div>
          </div>

          <div v-else class="space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <h3 class="font-medium text-gray-900">Data Retention</h3>
                <p class="text-sm text-gray-600">Allow us to retain your conversation data</p>
              </div>
              <button
                @click="toggleConsent('dataRetention')"
                :class="[
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  consentForm.dataRetention ? 'bg-primary-600' : 'bg-gray-200'
                ]"
                :disabled="privacyStore.isLoading"
              >
                <span
                  :class="[
                    'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                    consentForm.dataRetention ? 'translate-x-6' : 'translate-x-1'
                  ]"
                />
              </button>
            </div>

            <hr class="border-gray-200" />

            <div class="flex items-center justify-between">
              <div>
                <h3 class="font-medium text-gray-900">Analytics</h3>
                <p class="text-sm text-gray-600">Help us improve by sharing anonymous usage data</p>
              </div>
              <button
                @click="toggleConsent('analytics')"
                :class="[
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  consentForm.analytics ? 'bg-primary-600' : 'bg-gray-200'
                ]"
                :disabled="privacyStore.isLoading"
              >
                <span
                  :class="[
                    'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                    consentForm.analytics ? 'translate-x-6' : 'translate-x-1'
                  ]"
                />
              </button>
            </div>

            <hr class="border-gray-200" />

            <div class="flex items-center justify-between">
              <div>
                <h3 class="font-medium text-gray-900">Marketing Communications</h3>
                <p class="text-sm text-gray-600">Receive updates about new features and characters</p>
              </div>
              <button
                @click="toggleConsent('marketing')"
                :class="[
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  consentForm.marketing ? 'bg-primary-600' : 'bg-gray-200'
                ]"
                :disabled="privacyStore.isLoading"
              >
                <span
                  :class="[
                    'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                    consentForm.marketing ? 'translate-x-6' : 'translate-x-1'
                  ]"
                />
              </button>
            </div>

            <hr class="border-gray-200" />

            <div class="flex items-center justify-between">
              <div>
                <h3 class="font-medium text-gray-900">Third-Party Sharing</h3>
                <p class="text-sm text-gray-600">Allow sharing data with trusted partners</p>
              </div>
              <button
                @click="toggleConsent('thirdPartySharing')"
                :class="[
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  consentForm.thirdPartySharing ? 'bg-primary-600' : 'bg-gray-200'
                ]"
                :disabled="privacyStore.isLoading"
              >
                <span
                  :class="[
                    'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                    consentForm.thirdPartySharing ? 'translate-x-6' : 'translate-x-1'
                  ]"
                />
              </button>
            </div>
          </div>
        </section>

        <!-- Data Export -->
        <section class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 class="text-xl font-semibold text-gray-900 mb-4">Data Export</h2>
          
          <p class="text-gray-600 mb-6">
            Download a copy of your personal data. We'll prepare a ZIP file containing your conversations, profile information, and other data.
          </p>

          <div class="space-y-4 mb-6">
            <label class="flex items-center">
              <input
                v-model="exportOptions.includeConversations"
                type="checkbox"
                class="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
              />
              <span class="ml-2 text-gray-700">Include conversations</span>
            </label>

            <label class="flex items-center">
              <input
                v-model="exportOptions.includeMemories"
                type="checkbox"
                class="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
              />
              <span class="ml-2 text-gray-700">Include memories</span>
            </label>

            <label class="flex items-center">
              <input
                v-model="exportOptions.includeProfile"
                type="checkbox"
                class="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
              />
              <span class="ml-2 text-gray-700">Include profile information</span>
            </label>
          </div>

          <button
            @click="requestExport"
            :disabled="isExportDisabled || privacyStore.isLoading"
            class="bg-primary-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <span v-if="privacyStore.isLoading">Requesting...</span>
            <span v-else>Request Data Export</span>
          </button>

          <!-- Export Jobs -->
          <div v-if="privacyStore.exportJobs.length > 0" class="mt-6">
            <h3 class="font-medium text-gray-900 mb-3">Recent Exports</h3>
            <div class="space-y-2">
              <div
                v-for="job in privacyStore.exportJobs"
                :key="job.id"
                class="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div class="flex items-center space-x-3">
                  <span
                    :class="[
                      'px-2 py-1 text-xs font-medium rounded-full',
                      {
                        'bg-yellow-100 text-yellow-800': job.status === 'pending',
                        'bg-blue-100 text-blue-800': job.status === 'processing',
                        'bg-green-100 text-green-800': job.status === 'completed',
                        'bg-red-100 text-red-800': job.status === 'failed'
                      }
                    ]"
                  >
                    {{ job.status }}
                  </span>
                  <span class="text-sm text-gray-600">{{ formatDate(job.createdAt) }}</span>
                </div>
                
                <button
                  v-if="job.status === 'completed' && job.downloadUrl"
                  @click="downloadExport(job.id)"
                  class="text-primary-600 hover:text-primary-700 text-sm font-medium"
                >
                  Download
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Data Deletion -->
        <section class="bg-white rounded-lg shadow-sm border border-red-200 p-6">
          <h2 class="text-xl font-semibold text-red-900 mb-4">Delete Account</h2>
          
          <p class="text-gray-600 mb-6">
            Permanently delete your account and all associated data. This action cannot be undone.
          </p>

          <div class="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <h4 class="font-medium text-red-900 mb-2">Warning</h4>
            <ul class="text-sm text-red-700 list-disc list-inside space-y-1">
              <li>All your conversations will be permanently deleted</li>
              <li>Your character relationships and memories will be erased</li>
              <li>This action cannot be reversed</li>
            </ul>
          </div>

          <div v-if="!showDeleteConfirm" class="flex items-center space-x-4">
            <button
              @click="showDeleteConfirm = true"
              class="bg-red-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-red-700 transition-colors"
            >
              Delete My Account
            </button>
          </div>

          <div v-else class="space-y-4">
            <p class="text-sm text-gray-600">
              To confirm deletion, type "DELETE_ALL_MY_DATA" in the field below:
            </p>
            
            <input
              v-model="deleteConfirmation"
              type="text"
              placeholder="DELETE_ALL_MY_DATA"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
            />

            <div class="flex items-center space-x-4">
              <button
                @click="requestDeletion"
                :disabled="deleteConfirmation !== 'DELETE_ALL_MY_DATA' || privacyStore.isLoading"
                class="bg-red-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <span v-if="privacyStore.isLoading">Processing...</span>
                <span v-else>Confirm Deletion</span>
              </button>
              
              <button
                @click="showDeleteConfirm = false"
                class="px-6 py-3 text-gray-700 hover:text-gray-900"
              >
                Cancel
              </button>
            </div>
          </div>

          <!-- Deletion Jobs -->
          <div v-if="privacyStore.deletionJobs.length > 0" class="mt-6">
            <h3 class="font-medium text-gray-900 mb-3">Deletion Requests</h3>
            <div class="space-y-2">
              <div
                v-for="job in privacyStore.deletionJobs"
                :key="job.id"
                class="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div class="flex items-center space-x-3">
                  <span
                    :class="[
                      'px-2 py-1 text-xs font-medium rounded-full',
                      {
                        'bg-yellow-100 text-yellow-800': job.status === 'pending',
                        'bg-blue-100 text-blue-800': job.status === 'processing',
                        'bg-green-100 text-green-800': job.status === 'completed',
                        'bg-red-100 text-red-800': job.status === 'failed'
                      }
                    ]"
                  >
                    {{ job.status }}
                  </span>
                  <span class="text-sm text-gray-600">{{ formatDate(job.createdAt) }}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePrivacyStore, useAuthStore } from '@/stores'
import AppLayout from '@/components/AppLayout.vue'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const privacyStore = usePrivacyStore()
const authStore = useAuthStore()
const toast = useToast()

const consentLoaded = ref(false)
const showDeleteConfirm = ref(false)
const deleteConfirmation = ref('')

const consentForm = reactive({
  dataRetention: true,
  analytics: true,
  marketing: false,
  thirdPartySharing: false
})

const exportOptions = reactive({
  includeConversations: true,
  includeMemories: true,
  includeProfile: true,
  format: 'zip' as const
})

const isExportDisabled = computed(() => 
  !exportOptions.includeConversations && 
  !exportOptions.includeMemories && 
  !exportOptions.includeProfile
)

const loadConsentPreferences = async () => {
  try {
    await privacyStore.fetchConsentPreferences()
    if (privacyStore.consentPreferences) {
      consentForm.dataRetention = privacyStore.consentPreferences.dataRetention
      consentForm.analytics = privacyStore.consentPreferences.analytics
      consentForm.marketing = privacyStore.consentPreferences.marketing
      consentForm.thirdPartySharing = privacyStore.consentPreferences.thirdPartySharing
    }
    consentLoaded.value = true
  } catch (err) {
    console.error('Failed to load consent preferences:', err)
  }
}

const toggleConsent = async (key: keyof typeof consentForm) => {
  consentForm[key] = !consentForm[key]
  
  try {
    await privacyStore.updateConsentPreferences({ ...consentForm })
    toast.success('Preferences updated')
  } catch (err) {
    // Revert on error
    consentForm[key] = !consentForm[key]
    toast.error('Failed to update preferences')
  }
}

const requestExport = async () => {
  try {
    await privacyStore.requestDataExport(exportOptions)
    toast.success('Export request submitted')
  } catch (err) {
    toast.error('Failed to request export')
  }
}

const downloadExport = async (exportId: string) => {
  try {
    await privacyStore.downloadExport(exportId)
    toast.success('Download started')
  } catch (err) {
    toast.error('Failed to download export')
  }
}

const requestDeletion = async () => {
  if (deleteConfirmation.value !== 'DELETE_ALL_MY_DATA') return

  try {
    await privacyStore.requestDataDeletion(deleteConfirmation.value)
    toast.success('Deletion request submitted')
    showDeleteConfirm.value = false
    deleteConfirmation.value = ''
    
    // Logout after successful deletion request
    setTimeout(async () => {
      await authStore.logout()
      router.push('/login')
    }, 2000)
  } catch (err) {
    toast.error('Failed to request deletion')
  }
}

const formatDate = (dateString: string) => {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

onMounted(() => {
  loadConsentPreferences()
})
</script>
