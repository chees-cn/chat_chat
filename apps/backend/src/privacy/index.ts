/**
 * Privacy Module - Main Export
 * 
 * Privacy workflows for data export and deletion:
 * - User data export
 * - Account deletion with grace period
 * - Job status tracking
 */

export {
  PrivacyService,
  InMemoryPrivacyStorage,
  initializePrivacyService,
  getPrivacyService,
  type PrivacyStorage,
} from './service.js';
