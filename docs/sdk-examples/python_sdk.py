"""
Virtual Character Chat Platform - Python SDK

This module provides a Python interface to the Virtual Character Chat Platform API.
Install dependencies: pip install requests
"""

import requests
import json
from typing import Optional, Dict, Any, List, Generator, Callable
from dataclasses import dataclass
from datetime import datetime
from enum import Enum


class CharacterStatus(Enum):
    DRAFT = "draft"
    ACTIVE = "active"
    ARCHIVED = "archived"


class TenantStatus(Enum):
    ACTIVE = "active"
    SUSPENDED = "suspended"
    PENDING_DELETION = "pending_deletion"


class MemoryStatus(Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


@dataclass
class TokenResponse:
    access_token: str
    refresh_token: str
    token_type: str
    expires_in: int
    user: Dict[str, Any]


@dataclass
class Pagination:
    page: int
    limit: int
    total: int
    total_pages: int
    has_next: bool
    has_prev: bool


class VirtualCharacterError(Exception):
    """API error with code, message, and remediation"""
    
    def __init__(self, code: str, status: int, message: str, remediation: Optional[str] = None, details: Optional[Dict] = None):
        self.code = code
        self.status = status
        self.message = message
        self.remediation = remediation
        self.details = details or {}
        super().__init__(f"[{code}] {message}")


class VirtualCharacterClient:
    """
    Python client for the Virtual Character Chat Platform API
    
    Usage:
        client = VirtualCharacterClient()
        client.login("user@example.com", "password")
        
        # List characters
        characters = client.list_characters()
        
        # Create chat session and stream
        session = client.create_chat_session(characters['data'][0]['id'])
        for event in client.stream_chat(session['id'], "Hello!"):
            print(event)
    """
    
    def __init__(self, base_url: str = "https://api.virtualcharacters.example.com"):
        self.base_url = base_url.rstrip('/')
        self.session = requests.Session()
        self._token: Optional[str] = None
        self._refresh_token: Optional[str] = None
    
    @property
    def token(self) -> Optional[str]:
        return self._token
    
    @token.setter
    def token(self, value: str):
        self._token = value
        self.session.headers['Authorization'] = f'Bearer {value}'
    
    def _request(self, method: str, endpoint: str, **kwargs) -> Dict[str, Any]:
        """Make an HTTP request to the API"""
        url = f"{self.base_url}{endpoint}"
        
        # Ensure JSON content type for POST/PUT/PATCH
        if method in ['POST', 'PUT', 'PATCH'] and 'json' in kwargs:
            kwargs.setdefault('headers', {})
            kwargs['headers']['Content-Type'] = 'application/json'
        
        response = self.session.request(method, url, **kwargs)
        
        if not response.ok:
            try:
                error_data = response.json()
                raise VirtualCharacterError(
                    code=error_data.get('code', 'UNKNOWN_ERROR'),
                    status=response.status_code,
                    message=error_data.get('message', 'Unknown error'),
                    remediation=error_data.get('remediation'),
                    details=error_data.get('details')
                )
            except json.JSONDecodeError:
                raise VirtualCharacterError(
                    code='HTTP_ERROR',
                    status=response.status_code,
                    message=response.text or 'HTTP Error',
                    remediation='Check your request and try again'
                )
        
        # Handle 204 No Content
        if response.status_code == 204:
            return {}
        
        return response.json() if response.text else {}
    
    def _get(self, endpoint: str, params: Dict = None) -> Dict[str, Any]:
        return self._request('GET', endpoint, params=params)
    
    def _post(self, endpoint: str, json: Dict = None) -> Dict[str, Any]:
        return self._request('POST', endpoint, json=json)
    
    def _patch(self, endpoint: str, json: Dict = None) -> Dict[str, Any]:
        return self._request('PATCH', endpoint, json=json)
    
    def _delete(self, endpoint: str) -> Dict[str, Any]:
        return self._request('DELETE', endpoint)
    
    # ==========================================================================
    # AUTHENTICATION
    # ==========================================================================
    
    def login(self, email: str, password: str) -> TokenResponse:
        """
        Authenticate with email and password
        
        Args:
            email: User email address
            password: User password
            
        Returns:
            TokenResponse with access token and user info
        """
        data = self._post('/api/v1/auth/login', json={
            'provider': 'password',
            'email': email,
            'password': password
        })
        
        self.token = data['accessToken']
        self._refresh_token = data['refreshToken']
        
        return TokenResponse(
            access_token=data['accessToken'],
            refresh_token=data['refreshToken'],
            token_type=data['tokenType'],
            expires_in=data['expiresIn'],
            user=data['user']
        )
    
    def refresh(self) -> TokenResponse:
        """Refresh the access token"""
        if not self._refresh_token:
            raise VirtualCharacterError(
                code='AUTH_NO_REFRESH_TOKEN',
                status=400,
                message='No refresh token available',
                remediation='Login again to obtain a new refresh token'
            )
        
        data = self._post('/api/v1/auth/refresh', json={
            'refreshToken': self._refresh_token
        })
        
        self.token = data['accessToken']
        self._refresh_token = data['refreshToken']
        
        return TokenResponse(
            access_token=data['accessToken'],
            refresh_token=data['refreshToken'],
            token_type=data['tokenType'],
            expires_in=data['expiresIn'],
            user=data['user']
        )
    
    def logout(self) -> None:
        """Logout and invalidate the current session"""
        self._post('/api/v1/auth/logout')
        self._token = None
        self._refresh_token = None
        if 'Authorization' in self.session.headers:
            del self.session.headers['Authorization']
    
    def get_me(self) -> Dict[str, Any]:
        """Get current user profile"""
        return self._get('/api/v1/auth/me')
    
    # ==========================================================================
    # TENANTS
    # ==========================================================================
    
    def list_tenants(self, page: int = 1, limit: int = 20) -> Dict[str, Any]:
        """List all tenants for the current user"""
        return self._get('/api/v1/tenants', params={'page': page, 'limit': limit})
    
    def create_tenant(self, name: str, description: str = None) -> Dict[str, Any]:
        """Create a new tenant"""
        return self._post('/api/v1/tenants', json={
            'name': name,
            'description': description
        })
    
    def get_tenant(self, tenant_id: str) -> Dict[str, Any]:
        """Get tenant details"""
        return self._get(f'/api/v1/tenants/{tenant_id}')
    
    def update_tenant(self, tenant_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update tenant settings"""
        return self._patch(f'/api/v1/tenants/{tenant_id}', json=updates)
    
    def delete_tenant(self, tenant_id: str) -> None:
        """Delete a tenant"""
        self._delete(f'/api/v1/tenants/{tenant_id}')
    
    def list_tenant_users(self, tenant_id: str, page: int = 1, limit: int = 20) -> Dict[str, Any]:
        """List users in a tenant"""
        return self._get(
            f'/api/v1/tenants/{tenant_id}/users',
            params={'page': page, 'limit': limit}
        )
    
    # ==========================================================================
    # CHARACTERS
    # ==========================================================================
    
    def list_characters(
        self,
        page: int = 1,
        limit: int = 20,
        status: Optional[CharacterStatus] = None,
        search: str = None
    ) -> Dict[str, Any]:
        """List characters in the current tenant"""
        params = {'page': page, 'limit': limit}
        if status:
            params['status'] = status.value
        if search:
            params['search'] = search
        return self._get('/api/v1/characters', params=params)
    
    def create_character(self, character_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Create a new character
        
        Args:
            character_data: Character configuration including:
                - name: Character name
                - description: Character description
                - persona: Persona configuration
                - model: Model settings
                - memory: Memory configuration
                - emotion: Emotion configuration
        """
        return self._post('/api/v1/characters', json=character_data)
    
    def get_character(self, character_id: str) -> Dict[str, Any]:
        """Get character details"""
        return self._get(f'/api/v1/characters/{character_id}')
    
    def update_character(self, character_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update character settings"""
        return self._patch(f'/api/v1/characters/{character_id}', json=updates)
    
    def delete_character(self, character_id: str) -> None:
        """Delete a character"""
        self._delete(f'/api/v1/characters/{character_id}')
    
    def list_character_versions(
        self,
        character_id: str,
        page: int = 1,
        limit: int = 20
    ) -> Dict[str, Any]:
        """List version history of a character"""
        return self._get(
            f'/api/v1/characters/{character_id}/versions',
            params={'page': page, 'limit': limit}
        )
    
    def restore_character_version(self, character_id: str, version_id: str) -> Dict[str, Any]:
        """Restore character to a previous version"""
        return self._post(
            f'/api/v1/characters/{character_id}/versions/{version_id}/restore'
        )
    
    def clone_character(self, character_id: str, new_name: str) -> Dict[str, Any]:
        """Clone an existing character"""
        return self._post(
            f'/api/v1/characters/{character_id}/clone',
            json={'name': new_name}
        )
    
    # ==========================================================================
    # CHAT
    # ==========================================================================
    
    def create_chat_session(self, character_id: str, title: str = None) -> Dict[str, Any]:
        """Create a new chat session"""
        return self._post('/api/v1/chat/sessions', json={
            'characterId': character_id,
            'title': title
        })
    
    def list_chat_sessions(
        self,
        page: int = 1,
        limit: int = 20,
        character_id: str = None
    ) -> Dict[str, Any]:
        """List chat sessions for the current user"""
        params = {'page': page, 'limit': limit}
        if character_id:
            params['characterId'] = character_id
        return self._get('/api/v1/chat/sessions', params=params)
    
    def get_chat_session(self, session_id: str) -> Dict[str, Any]:
        """Get chat session details"""
        return self._get(f'/api/v1/chat/sessions/{session_id}')
    
    def delete_chat_session(self, session_id: str) -> None:
        """Delete a chat session"""
        self._delete(f'/api/v1/chat/sessions/{session_id}')
    
    def get_message_history(
        self,
        session_id: str,
        page: int = 1,
        limit: int = 50,
        before: datetime = None
    ) -> Dict[str, Any]:
        """Get message history for a chat session"""
        params = {'page': page, 'limit': limit}
        if before:
            params['before'] = before.isoformat()
        return self._get(f'/api/v1/chat/sessions/{session_id}/messages', params=params)
    
    def stream_chat(
        self,
        session_id: str,
        message: str,
        context: Dict[str, Any] = None
    ) -> Generator[Dict[str, Any], None, None]:
        """
        Stream chat response using Server-Sent Events
        
        Yields event objects with 'event' and 'data' keys:
        - event: 'start' -> data: {sessionId, timestamp, model}
        - event: 'token' -> data: {content, index}
        - event: 'complete' -> data: {messageId, tokens, finishReason, ...}
        - event: 'error' -> data: {code, status, message, remediation}
        
        Args:
            session_id: Chat session ID
            message: Message to send
            context: Optional context settings (useMemory, emotionOverride, etc.)
            
        Example:
            for event in client.stream_chat(session_id, "Hello!"):
                if event['event'] == 'token':
                    print(event['data']['content'], end='')
                elif event['event'] == 'error':
                    print(f"Error: {event['data']['message']}")
        """
        url = f"{self.base_url}/api/v1/chat/sessions/{session_id}/stream"
        
        headers = {
            'Authorization': f'Bearer {self._token}',
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream'
        }
        
        payload = {
            'message': message,
            'context': context or {}
        }
        
        response = requests.post(url, json=payload, headers=headers, stream=True)
        
        if not response.ok:
            try:
                error_data = response.json()
                raise VirtualCharacterError(
                    code=error_data.get('code', 'UNKNOWN_ERROR'),
                    status=response.status_code,
                    message=error_data.get('message', 'Unknown error'),
                    remediation=error_data.get('remediation')
                )
            except json.JSONDecodeError:
                raise VirtualCharacterError(
                    code='HTTP_ERROR',
                    status=response.status_code,
                    message=response.text,
                    remediation='Check your request and try again'
                )
        
        buffer = ''
        
        for line in response.iter_lines():
            if line:
                line = line.decode('utf-8')
                
                if line.startswith('event:'):
                    buffer = line[6:].strip()
                elif line.startswith('data:'):
                    data_text = line[5:].strip()
                    try:
                        data = json.loads(data_text)
                    except json.JSONDecodeError:
                        data = data_text
                    
                    yield {'event': buffer, 'data': data}
                    buffer = ''
    
    def stream_chat_with_callbacks(
        self,
        session_id: str,
        message: str,
        context: Dict[str, Any] = None,
        on_start: Callable = None,
        on_token: Callable = None,
        on_complete: Callable = None,
        on_error: Callable = None
    ) -> str:
        """
        Stream chat with callback functions
        
        Returns the complete message text
        """
        message_buffer = ''
        
        try:
            for event in self.stream_chat(session_id, message, context):
                event_type = event['event']
                data = event['data']
                
                if event_type == 'start':
                    if on_start:
                        on_start(data)
                
                elif event_type == 'token':
                    content = data['content']
                    message_buffer += content
                    if on_token:
                        on_token(content, data['index'], message_buffer)
                
                elif event_type == 'complete':
                    if on_complete:
                        on_complete(data, message_buffer)
                    return message_buffer
                
                elif event_type == 'error':
                    error = VirtualCharacterError(
                        code=data['code'],
                        status=data['status'],
                        message=data['message'],
                        remediation=data.get('remediation')
                    )
                    if on_error:
                        on_error(error)
                    raise error
        
        except Exception as e:
            if on_error:
                on_error(e)
            raise
        
        return message_buffer
    
    def submit_feedback(
        self,
        session_id: str,
        message_id: str,
        rating: int,
        comment: str = None
    ) -> None:
        """Submit feedback for a message"""
        self._post(f'/api/v1/chat/sessions/{session_id}/feedback', json={
            'messageId': message_id,
            'rating': rating,
            'comment': comment
        })
    
    # ==========================================================================
    # MEMORY
    # ==========================================================================
    
    def retrieve_memories(
        self,
        character_id: str,
        query: str,
        limit: int = 5,
        min_confidence: float = 0.7
    ) -> Dict[str, Any]:
        """Retrieve relevant memories for a character"""
        return self._post('/api/v1/memory/retrieve', json={
            'characterId': character_id,
            'query': query,
            'limit': limit,
            'minConfidence': min_confidence
        })
    
    def list_memories_for_review(
        self,
        status: MemoryStatus = MemoryStatus.PENDING,
        page: int = 1,
        limit: int = 20
    ) -> Dict[str, Any]:
        """List memories pending review"""
        return self._get(
            '/api/v1/memory/review',
            params={'status': status.value, 'page': page, 'limit': limit}
        )
    
    def review_memory(
        self,
        memory_id: str,
        status: MemoryStatus,
        reason: str = None
    ) -> Dict[str, Any]:
        """Approve or reject a memory"""
        return self._post(f'/api/v1/memory/{memory_id}/review', json={
            'status': status.value,
            'reason': reason
        })
    
    def delete_memory(self, memory_id: str) -> None:
        """Delete a memory entry"""
        self._delete(f'/api/v1/memory/{memory_id}')
    
    # ==========================================================================
    # EMOTION
    # ==========================================================================
    
    def list_emotion_policies(self, page: int = 1, limit: int = 20) -> Dict[str, Any]:
        """List emotion policies"""
        return self._get('/api/v1/emotion/policies', params={'page': page, 'limit': limit})
    
    def create_emotion_policy(self, policy_data: Dict[str, Any]) -> Dict[str, Any]:
        """Create an emotion policy"""
        return self._post('/api/v1/emotion/policies', json=policy_data)
    
    def get_emotion_policy(self, policy_id: str) -> Dict[str, Any]:
        """Get emotion policy details"""
        return self._get(f'/api/v1/emotion/policies/{policy_id}')
    
    def update_emotion_policy(self, policy_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update emotion policy"""
        return self._patch(f'/api/v1/emotion/policies/{policy_id}', json=updates)
    
    def delete_emotion_policy(self, policy_id: str) -> None:
        """Delete emotion policy"""
        self._delete(f'/api/v1/emotion/policies/{policy_id}')
    
    def analyze_emotion(self, text: str) -> Dict[str, Any]:
        """Analyze emotional content of text"""
        return self._post('/api/v1/emotion/analyze', json={'text': text})
    
    # ==========================================================================
    # ADMIN
    # ==========================================================================
    
    def admin_list_users(
        self,
        page: int = 1,
        limit: int = 20,
        tenant_id: str = None,
        status: str = None
    ) -> Dict[str, Any]:
        """List all users (admin only)"""
        params = {'page': page, 'limit': limit}
        if tenant_id:
            params['tenantId'] = tenant_id
        if status:
            params['status'] = status
        return self._get('/api/v1/admin/users', params=params)
    
    def admin_get_user(self, user_id: str) -> Dict[str, Any]:
        """Get user details (admin only)"""
        return self._get(f'/api/v1/admin/users/{user_id}')
    
    def admin_suspend_user(
        self,
        user_id: str,
        reason: str,
        duration: str = None,
        permanent: bool = False
    ) -> Dict[str, Any]:
        """Suspend a user (admin only)"""
        return self._post(f'/api/v1/admin/users/{user_id}/suspend', json={
            'reason': reason,
            'duration': duration,
            'permanent': permanent
        })
    
    def admin_get_system_stats(self) -> Dict[str, Any]:
        """Get system statistics (admin only)"""
        return self._get('/api/v1/admin/system/stats')
    
    def admin_get_system_health(self) -> Dict[str, Any]:
        """Get system health (admin only)"""
        return self._get('/api/v1/admin/system/health')
    
    # ==========================================================================
    # AUDIT
    # ==========================================================================
    
    def query_audit_logs(
        self,
        page: int = 1,
        limit: int = 50,
        **filters
    ) -> Dict[str, Any]:
        """Query audit logs"""
        params = {'page': page, 'limit': limit}
        params.update(filters)
        return self._get('/api/v1/audit/logs', params=params)
    
    def export_audit_logs(
        self,
        format: str,
        from_date: datetime,
        to_date: datetime,
        filters: Dict = None
    ) -> Dict[str, Any]:
        """Export audit logs"""
        return self._post('/api/v1/audit/export', json={
            'format': format,
            'from': from_date.isoformat(),
            'to': to_date.isoformat(),
            'filters': filters or {}
        })
    
    # ==========================================================================
    # PRIVACY
    # ==========================================================================
    
    def request_data_export(
        self,
        include: List[str] = None,
        format: str = 'zip'
    ) -> Dict[str, Any]:
        """Request GDPR-style data export"""
        include = include or ['profile', 'chat_history', 'memories', 'settings']
        return self._post('/api/v1/privacy/export', json={
            'include': include,
            'format': format
        })
    
    def download_export(self, export_id: str, output_path: str) -> None:
        """Download a completed export"""
        url = f"{self.base_url}/api/v1/privacy/export/{export_id}/download"
        response = self.session.get(url, headers={'Authorization': f'Bearer {self._token}'})
        
        if not response.ok:
            raise VirtualCharacterError(
                code='EXPORT_DOWNLOAD_FAILED',
                status=response.status_code,
                message='Failed to download export',
                remediation='Verify the export ID and that it is ready'
            )
        
        with open(output_path, 'wb') as f:
            f.write(response.content)
    
    def request_data_deletion(
        self,
        include: List[str] = None,
        reason: str = None
    ) -> Dict[str, Any]:
        """Request data deletion (right to be forgotten)"""
        include = include or ['profile', 'chat_history', 'memories', 'settings']
        return self._post('/api/v1/privacy/delete', json={
            'confirmation': 'DELETE_ALL_MY_DATA',
            'reason': reason,
            'include': include
        })
    
    def get_consent_preferences(self) -> Dict[str, Any]:
        """Get privacy consent preferences"""
        return self._get('/api/v1/privacy/consent')
    
    def update_consent_preferences(self, preferences: Dict[str, bool]) -> Dict[str, Any]:
        """Update privacy consent preferences"""
        return self._request('PUT', '/api/v1/privacy/consent', json=preferences)


# ==============================================================================
# USAGE EXAMPLES
# ==============================================================================

def example_basic_usage():
    """Basic SDK usage example"""
    client = VirtualCharacterClient()
    
    # Login
    client.login('user@example.com', 'password')
    print(f"Logged in as: {client.get_me()['email']}")
    
    # List characters
    characters = client.list_characters()
    print(f"Found {len(characters['data'])} characters")
    
    # Create a character
    character = client.create_character({
        'name': 'Alice',
        'description': 'A helpful AI assistant',
        'persona': {
            'name': 'Alice',
            'backstory': 'I am Alice, designed to help.',
            'personality': 'Friendly and professional'
        },
        'model': {
            'provider': 'openai',
            'model': 'gpt-4',
            'temperature': 0.7
        }
    })
    print(f"Created character: {character['id']}")
    
    # Create chat session
    session = client.create_chat_session(character['id'], 'My chat with Alice')
    print(f"Created session: {session['id']}")
    
    # Stream chat
    print("\nChat response:")
    message = client.stream_chat_with_callbacks(
        session['id'],
        'Hello! Tell me about yourself.',
        context={'useMemory': True},
        on_token=lambda content, idx, buffer: print(content, end='', flush=True),
        on_complete=lambda data, msg: print(f"\n\n[Complete: {data['tokens']} tokens]")
    )
    
    print(f"\nFull message: {message}")
    
    # Cleanup
    client.delete_chat_session(session['id'])
    client.delete_character(character['id'])
    client.logout()


def example_streaming():
    """Advanced streaming example"""
    client = VirtualCharacterClient()
    client.login('user@example.com', 'password')
    
    # Create or get session
    sessions = client.list_chat_sessions()
    if sessions['data']:
        session_id = sessions['data'][0]['id']
    else:
        characters = client.list_characters(status=CharacterStatus.ACTIVE)
        session = client.create_chat_session(characters['data'][0]['id'])
        session_id = session['id']
    
    # Stream with manual event handling
    print("Streaming response:\n")
    for event in client.stream_chat(session_id, "What can you help me with?"):
        event_type = event['event']
        data = event['data']
        
        if event_type == 'start':
            print(f"[Session: {data['sessionId']}]\n")
        
        elif event_type == 'token':
            print(data['content'], end='', flush=True)
        
        elif event_type == 'complete':
            print(f"\n\n[Complete: {data['tokens']} tokens, {data['latencyMs']}ms]")
        
        elif event_type == 'error':
            print(f"\n\n[Error: {data['code']} - {data['message']}]")
    
    client.logout()


if __name__ == '__main__':
    # Run examples
    # example_basic_usage()
    # example_streaming()
    pass
