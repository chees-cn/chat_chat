import { defineStore } from 'pinia'
import { ref } from 'vue'
import { privacyApi } from '@/api/client'
import type { 
  ExportJob, 
  DeletionJob, 
  ConsentPreferences, 
  ApiError 
} from '@/types'

export const usePrivacyStore = defineStore('privacy', () => {
  // State
  const exportJobs = ref<ExportJob[]>([])
  const deletionJobs = ref<DeletionJob[]>([])
  const consentPreferences = ref<ConsentPreferences | null>(null)
  const isLoading = ref(false)
  const error = ref<ApiError | null>(null)

  // Actions
  const fetchConsentPreferences = async (): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await privacyApi.getConsentPreferences()
      consentPreferences.value = response
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const updateConsentPreferences = async (preferences: {
    dataRetention: boolean
    analytics: boolean
    marketing: boolean
    thirdPartySharing: boolean
  }): Promise<void> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await privacyApi.updateConsentPreferences(preferences)
      consentPreferences.value = response
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const requestDataExport = async (options: {
    includeConversations: boolean
    includeMemories: boolean
    includeProfile: boolean
    format: 'json' | 'zip'
  }): Promise<ExportJob> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await privacyApi.requestExport(options)
      exportJobs.value.unshift(response)
      return response
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const checkExportStatus = async (exportId: string): Promise<ExportJob> => {
    try {
      const response = await privacyApi.getExportStatus(exportId)
      
      // Update in list
      const index = exportJobs.value.findIndex(job => job.id === exportId)
      if (index !== -1) {
        exportJobs.value[index] = response
      }
      
      return response
    } catch (err) {
      error.value = err as ApiError
      throw err
    }
  }

  const downloadExport = async (exportId: string): Promise<Blob> => {
    try {
      const blob = await privacyApi.downloadExport(exportId)
      
      // Create download link
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `export-${exportId}.zip`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      
      return blob
    } catch (err) {
      error.value = err as ApiError
      throw err
    }
  }

  const requestDataDeletion = async (confirmationCode: string, reason?: string): Promise<DeletionJob> => {
    isLoading.value = true
    error.value = null

    try {
      const response = await privacyApi.requestDeletion(confirmationCode, reason)
      deletionJobs.value.unshift(response)
      return response
    } catch (err) {
      error.value = err as ApiError
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const checkDeletionStatus = async (deletionId: string): Promise<DeletionJob> => {
    try {
      const response = await privacyApi.getDeletionStatus(deletionId)
      
      // Update in list
      const index = deletionJobs.value.findIndex(job => job.id === deletionId)
      if (index !== -1) {
        deletionJobs.value[index] = response
      }
      
      return response
    } catch (err) {
      error.value = err as ApiError
      throw err
    }
  }

  const clearError = () => {
    error.value = null
  }

  return {
    // State
    exportJobs,
    deletionJobs,
    consentPreferences,
    isLoading,
    error,
    // Actions
    fetchConsentPreferences,
    updateConsentPreferences,
    requestDataExport,
    checkExportStatus,
    downloadExport,
    requestDataDeletion,
    checkDeletionStatus,
    clearError
  }
})
