<template>
  <div class="dashboard">
    <!-- Welcome Section -->
    <el-row :gutter="20">
      <el-col :span="24">
        <el-card class="welcome-card">
          <div class="welcome-content">
            <h1>Welcome back, {{ authStore.user?.username }}! 👋</h1>
            <p>Here's what's happening in your admin console today.</p>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- Stats Cards -->
    <el-row :gutter="20" class="stats-row">
      <el-col :xs="24" :sm="12" :lg="6">
        <el-card class="stat-card">
          <div class="stat-icon characters">
            <el-icon size="32"><User /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">--</div>
            <div class="stat-label">Total Characters</div>
          </div>
        </el-card>
      </el-col>

      <el-col :xs="24" :sm="12" :lg="6">
        <el-card class="stat-card">
          <div class="stat-icon users">
            <el-icon size="32"><UserFilled /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">--</div>
            <div class="stat-label">Active Users</div>
          </div>
        </el-card>
      </el-col>

      <el-col :xs="24" :sm="12" :lg="6">
        <el-card class="stat-card">
          <div class="stat-icon conversations">
            <el-icon size="32"><ChatDotRound /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">--</div>
            <div class="stat-label">Conversations</div>
          </div>
        </el-card>
      </el-col>

      <el-col :xs="24" :sm="12" :lg="6">
        <el-card class="stat-card">
          <div class="stat-icon messages">
            <el-icon size="32"><Message /></el-icon>
          </div>
          <div class="stat-info">
            <div class="stat-value">--</div>
            <div class="stat-label">Messages Today</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- Quick Actions -->
    <el-row :gutter="20" class="actions-row">
      <el-col :xs="24" :lg="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>Quick Actions</span>
            </div>
          </template>
          <div class="quick-actions">
            <el-button type="primary" size="large" @click="$router.push('/characters')">
              <el-icon><Plus /></el-icon>
              Create Character
            </el-button>
            <el-button size="large" @click="$router.push('/users')">
              <el-icon><View /></el-icon>
              View Users
            </el-button>
            <el-button size="large" @click="$router.push('/analytics')">
              <el-icon><TrendCharts /></el-icon>
              View Analytics
            </el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :xs="24" :lg="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>System Status</span>
              <el-tag type="success">Operational</el-tag>
            </div>
          </template>
          <div class="system-status">
            <div class="status-item">
              <span class="status-label">API Server</span>
              <el-tag type="success" size="small">Online</el-tag>
            </div>
            <div class="status-item">
              <span class="status-label">Database</span>
              <el-tag type="success" size="small">Connected</el-tag>
            </div>
            <div class="status-item">
              <span class="status-label">WebSocket</span>
              <el-tag type="success" size="small">Active</el-tag>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import {
  User,
  UserFilled,
  ChatDotRound,
  Message,
  Plus,
  View,
  TrendCharts,
} from '@element-plus/icons-vue'

const authStore = useAuthStore()
</script>

<style scoped>
.dashboard {
  padding-bottom: 24px;
}

.welcome-card {
  margin-bottom: 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border: none;
}

.welcome-card :deep(.el-card__body) {
  padding: 30px;
}

.welcome-content h1 {
  margin: 0 0 8px;
  font-size: 28px;
  color: #ffffff;
}

.welcome-content p {
  margin: 0;
  font-size: 16px;
  color: rgba(255, 255, 255, 0.9);
}

.stats-row {
  margin-bottom: 20px;
}

.stat-card :deep(.el-card__body) {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
}

.stat-icon {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
}

.stat-icon.characters {
  background: linear-gradient(135deg, #409eff 0%, #1677ff 100%);
}

.stat-icon.users {
  background: linear-gradient(135deg, #67c23a 0%, #52c41a 100%);
}

.stat-icon.conversations {
  background: linear-gradient(135deg, #e6a23c 0%, #faad14 100%);
}

.stat-icon.messages {
  background: linear-gradient(135deg, #f56c6c 0%, #ff4d4f 100%);
}

.stat-value {
  font-size: 28px;
  font-weight: 600;
  color: #303133;
  line-height: 1;
  margin-bottom: 4px;
}

.stat-label {
  font-size: 14px;
  color: #909399;
}

.actions-row {
  margin-top: 20px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.system-status {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.status-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid #ebeef5;
}

.status-item:last-child {
  border-bottom: none;
}

.status-label {
  font-size: 14px;
  color: #606266;
}
</style>
