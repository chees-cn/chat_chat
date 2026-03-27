/**
 * Virtual Character Chat Platform - JavaScript SDK Examples
 * 
 * This file demonstrates how to use the API with vanilla JavaScript
 * For production use, consider using axios or the official SDK
 */

// ==============================================================================
// CONFIGURATION
// ==============================================================================

const API_BASE = 'https://api.virtualcharacters.example.com';

class VirtualCharacterClient {
  constructor() {
    this.token = localStorage.getItem('accessToken');
    this.refreshToken = localStorage.getItem('refreshToken');
  }

  // Generic request method
  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`${error.code}: ${error.message}`);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  // ==============================================================================
  // AUTHENTICATION
  // ==============================================================================

  async login(email, password) {
    const data = await this.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'password',
        email,
        password
      })
    });

    this.token = data.accessToken;
    this.refreshToken = data.refreshToken;
    localStorage.setItem('accessToken', this.token);
    localStorage.setItem('refreshToken', this.refreshToken);

    return data;
  }

  async refresh() {
    const data = await this.request('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({
        refreshToken: this.refreshToken
      })
    });

    this.token = data.accessToken;
    this.refreshToken = data.refreshToken;
    localStorage.setItem('accessToken', this.token);
    localStorage.setItem('refreshToken', this.refreshToken);

    return data;
  }

  async logout() {
    await this.request('/api/v1/auth/logout', {
      method: 'POST'
    });

    this.token = null;
    this.refreshToken = null;
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  }

  async getMe() {
    return this.request('/api/v1/auth/me');
  }

  // ==============================================================================
  // TENANTS
  // ==============================================================================

  async listTenants(page = 1, limit = 20) {
    return this.request(`/api/v1/tenants?page=${page}&limit=${limit}`);
  }

  async createTenant(name, description) {
    return this.request('/api/v1/tenants', {
      method: 'POST',
      body: JSON.stringify({ name, description })
    });
  }

  async getTenant(tenantId) {
    return this.request(`/api/v1/tenants/${tenantId}`);
  }

  async updateTenant(tenantId, updates) {
    return this.request(`/api/v1/tenants/${tenantId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async deleteTenant(tenantId) {
    return this.request(`/api/v1/tenants/${tenantId}`, {
      method: 'DELETE'
    });
  }

  // ==============================================================================
  // CHARACTERS
  // ==============================================================================

  async listCharacters(page = 1, limit = 20, status = null) {
    let url = `/api/v1/characters?page=${page}&limit=${limit}`;
    if (status) url += `&status=${status}`;
    return this.request(url);
  }

  async createCharacter(characterData) {
    return this.request('/api/v1/characters', {
      method: 'POST',
      body: JSON.stringify(characterData)
    });
  }

  async getCharacter(characterId) {
    return this.request(`/api/v1/characters/${characterId}`);
  }

  async updateCharacter(characterId, updates) {
    return this.request(`/api/v1/characters/${characterId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async deleteCharacter(characterId) {
    return this.request(`/api/v1/characters/${characterId}`, {
      method: 'DELETE'
    });
  }

  async listCharacterVersions(characterId, page = 1, limit = 20) {
    return this.request(`/api/v1/characters/${characterId}/versions?page=${page}&limit=${limit}`);
  }

  async restoreCharacterVersion(characterId, versionId) {
    return this.request(`/api/v1/characters/${characterId}/versions/${versionId}/restore`, {
      method: 'POST'
    });
  }

  async cloneCharacter(characterId, newName) {
    return this.request(`/api/v1/characters/${characterId}/clone`, {
      method: 'POST',
      body: JSON.stringify({ name: newName })
    });
  }

  // ==============================================================================
  // CHAT WITH SSE STREAMING
  // ==============================================================================

  async createChatSession(characterId, title = null) {
    return this.request('/api/v1/chat/sessions', {
      method: 'POST',
      body: JSON.stringify({
        characterId,
        title
      })
    });
  }

  async listChatSessions(page = 1, limit = 20, characterId = null) {
    let url = `/api/v1/chat/sessions?page=${page}&limit=${limit}`;
    if (characterId) url += `&characterId=${characterId}`;
    return this.request(url);
  }

  async getChatSession(sessionId) {
    return this.request(`/api/v1/chat/sessions/${sessionId}`);
  }

  async deleteChatSession(sessionId) {
    return this.request(`/api/v1/chat/sessions/${sessionId}`, {
      method: 'DELETE'
    });
  }

  async getMessageHistory(sessionId, page = 1, limit = 50) {
    return this.request(`/api/v1/chat/sessions/${sessionId}/messages?page=${page}&limit=${limit}`);
  }

  /**
   * Stream chat messages using Server-Sent Events
   * 
   * @param {string} sessionId - Chat session ID
   * @param {string} message - Message to send
   * @param {object} options - Streaming options
   * @param {function} callbacks - Event callbacks
   */
  streamChat(sessionId, message, options = {}, callbacks = {}) {
    const url = `${API_BASE}/api/v1/chat/sessions/${sessionId}/stream`;
    
    const eventSource = new EventSource(url, {
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      }
    });

    let messageBuffer = '';
    let tokenCount = 0;

    // Override fetch to include body for POST
    // Note: EventSource doesn't support POST natively, use fetch with ReadableStream
    
    return this.streamWithFetch(sessionId, message, options, callbacks);
  }

  async streamWithFetch(sessionId, message, options = {}, callbacks = {}) {
    const url = `${API_BASE}/api/v1/chat/sessions/${sessionId}/stream`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify({
        message,
        context: options.context || {}
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`${error.code}: ${error.message}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let messageBuffer = '';

    const processStream = async () => {
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        
        // Process complete events
        const lines = buffer.split('\n\n');
        buffer = lines.pop(); // Keep incomplete event in buffer

        for (const eventText of lines) {
          if (!eventText.trim()) continue;

          const event = this.parseSSEEvent(eventText);
          
          switch (event.event) {
            case 'start':
              callbacks.onStart?.(event.data);
              break;
            
            case 'token':
              messageBuffer += event.data.content;
              tokenCount = event.data.index + 1;
              callbacks.onToken?.(event.data.content, event.data.index, messageBuffer);
              break;
            
            case 'complete':
              callbacks.onComplete?.(event.data, messageBuffer);
              return { success: true, message: messageBuffer, metadata: event.data };
            
            case 'error':
              callbacks.onError?.(event.data);
              throw new Error(`${event.data.code}: ${event.data.message}`);
          }
        }
      }
    };

    return processStream();
  }

  parseSSEEvent(eventText) {
    const event = { event: null, data: null };
    const lines = eventText.split('\n');

    for (const line of lines) {
      if (line.startsWith('event:')) {
        event.event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const dataText = line.slice(5).trim();
        try {
          event.data = JSON.parse(dataText);
        } catch {
          event.data = dataText;
        }
      }
    }

    return event;
  }

  async submitFeedback(sessionId, messageId, rating, comment = null) {
    return this.request(`/api/v1/chat/sessions/${sessionId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({
        messageId,
        rating,
        comment
      })
    });
  }

  // ==============================================================================
  // MEMORY
  // ==============================================================================

  async retrieveMemories(characterId, query, options = {}) {
    return this.request('/api/v1/memory/retrieve', {
      method: 'POST',
      body: JSON.stringify({
        characterId,
        query,
        limit: options.limit || 5,
        minConfidence: options.minConfidence || 0.7
      })
    });
  }

  async listMemoriesForReview(status = 'pending', page = 1, limit = 20) {
    return this.request(`/api/v1/memory/review?status=${status}&page=${page}&limit=${limit}`);
  }

  async reviewMemory(memoryId, status, reason = null) {
    return this.request(`/api/v1/memory/${memoryId}/review`, {
      method: 'POST',
      body: JSON.stringify({ status, reason })
    });
  }

  async deleteMemory(memoryId) {
    return this.request(`/api/v1/memory/${memoryId}`, {
      method: 'DELETE'
    });
  }

  // ==============================================================================
  // EMOTION
  // ==============================================================================

  async listEmotionPolicies(page = 1, limit = 20) {
    return this.request(`/api/v1/emotion/policies?page=${page}&limit=${limit}`);
  }

  async createEmotionPolicy(policyData) {
    return this.request('/api/v1/emotion/policies', {
      method: 'POST',
      body: JSON.stringify(policyData)
    });
  }

  async getEmotionPolicy(policyId) {
    return this.request(`/api/v1/emotion/policies/${policyId}`);
  }

  async updateEmotionPolicy(policyId, updates) {
    return this.request(`/api/v1/emotion/policies/${policyId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async deleteEmotionPolicy(policyId) {
    return this.request(`/api/v1/emotion/policies/${policyId}`, {
      method: 'DELETE'
    });
  }

  async analyzeEmotion(text) {
    return this.request('/api/v1/emotion/analyze', {
      method: 'POST',
      body: JSON.stringify({ text })
    });
  }

  // ==============================================================================
  // PRIVACY
  // ==============================================================================

  async requestDataExport(include = ['profile', 'chat_history', 'memories', 'settings']) {
    return this.request('/api/v1/privacy/export', {
      method: 'POST',
      body: JSON.stringify({
        include,
        format: 'zip'
      })
    });
  }

  async downloadExport(exportId) {
    const response = await fetch(`${API_BASE}/api/v1/privacy/export/${exportId}/download`, {
      headers: {
        'Authorization': `Bearer ${this.token}`
      }
    });

    if (!response.ok) {
      throw new Error('Failed to download export');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `export-${exportId}.zip`;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  async requestDataDeletion(include = ['profile', 'chat_history', 'memories', 'settings'], reason = null) {
    return this.request('/api/v1/privacy/delete', {
      method: 'POST',
      body: JSON.stringify({
        confirmation: 'DELETE_ALL_MY_DATA',
        reason,
        include
      })
    });
  }

  async getConsentPreferences() {
    return this.request('/api/v1/privacy/consent');
  }

  async updateConsentPreferences(preferences) {
    return this.request('/api/v1/privacy/consent', {
      method: 'PUT',
      body: JSON.stringify(preferences)
    });
  }
}

// ==============================================================================
// USAGE EXAMPLES
// ==============================================================================

async function main() {
  const client = new VirtualCharacterClient();

  try {
    // Login
    console.log('Logging in...');
    await client.login('user@example.com', 'password');
    console.log('Logged in successfully');

    // Get current user
    const me = await client.getMe();
    console.log('Current user:', me);

    // Create a character
    console.log('Creating character...');
    const character = await client.createCharacter({
      name: 'Alice',
      description: 'A helpful AI assistant',
      persona: {
        name: 'Alice',
        backstory: 'I am Alice, a helpful AI assistant.',
        personality: 'Friendly and professional'
      },
      model: {
        provider: 'openai',
        model: 'gpt-4',
        temperature: 0.7
      }
    });
    console.log('Created character:', character.id);

    // Create chat session
    console.log('Creating chat session...');
    const session = await client.createChatSession(character.id, 'My chat with Alice');
    console.log('Created session:', session.id);

    // Stream chat
    console.log('Starting chat stream...');
    await client.streamWithFetch(
      session.id,
      'Hello! Tell me about yourself.',
      { context: { useMemory: true } },
      {
        onStart: (data) => console.log('Stream started:', data.sessionId),
        onToken: (content, index, buffer) => {
          process.stdout.write(content);
        },
        onComplete: (data, message) => {
          console.log('\n\nStream completed!');
          console.log('Total tokens:', data.tokens);
        },
        onError: (error) => console.error('Stream error:', error)
      }
    );

    // Get message history
    const history = await client.getMessageHistory(session.id);
    console.log('Message history:', history);

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run examples if this file is executed directly
if (typeof window !== 'undefined') {
  // Browser environment - attach to window
  window.VirtualCharacterClient = VirtualCharacterClient;
} else {
  // Node.js environment
  // main();
}

export default VirtualCharacterClient;
