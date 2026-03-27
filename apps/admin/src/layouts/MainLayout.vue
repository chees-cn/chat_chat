<template>
  <el-container class="main-layout">
    <el-aside width="220px" class="sidebar">
      <div class="logo">
        <el-icon :size="28" class="logo-icon"><Management /></el-icon>
        <span class="logo-text">Admin Console</span>
      </div>

      <el-menu
        :default-active="$route.path"
        class="sidebar-menu"
        router
        background-color="#1a1a2e"
        text-color="#a0a3bd"
        active-text-color="#409eff"
      >
        <el-menu-item v-for="item in menuItems" :key="item.path" :index="item.path">
          <el-icon>
            <component :is="item.icon" />
          </el-icon>
          <span>{{ item.title }}</span>
        </el-menu-item>
      </el-menu>

      <div class="sidebar-footer">
        <el-divider />
        <div class="user-info">
          <el-avatar :size="32" :icon="UserFilled" />
          <div class="user-details">
            <span class="username">{{ authStore.user?.username }}</span>
            <span class="role">{{ authStore.user?.role }}</span>
          </div>
          <el-button type="danger" text :icon="SwitchButton" @click="handleLogout">
            Logout
          </el-button>
        </div>
      </div>
    </el-aside>

    <el-container class="main-container">
      <el-header class="main-header">
        <breadcrumb-nav />
        <div class="header-actions">
          <el-button text :icon="FullScreen" @click="toggleFullscreen">
            Fullscreen
          </el-button>
          <el-button text :icon="Bell">
            Notifications
          </el-button>
        </div>
      </el-header>

      <el-main class="main-content">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  Odometer,
  User,
  UserFilled,
  TrendCharts,
  Setting,
  Management,
  SwitchButton,
  FullScreen,
  Bell,
} from '@element-plus/icons-vue'
import BreadcrumbNav from '@/components/BreadcrumbNav.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const menuItems = computed(() => [
  { path: '/dashboard', title: 'Dashboard', icon: Odometer },
  { path: '/characters', title: 'Characters', icon: User },
  { path: '/users', title: 'Users', icon: UserFilled },
  { path: '/analytics', title: 'Analytics', icon: TrendCharts },
  { path: '/settings', title: 'Settings', icon: Setting },
])

function handleLogout() {
  authStore.logout()
  router.push('/login')
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen()
  } else {
    document.exitFullscreen()
  }
}
</script>

<style scoped>
.main-layout {
  height: 100vh;
}

.sidebar {
  background: #1a1a2e;
  display: flex;
  flex-direction: column;
}

.logo {
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 0 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.logo-icon {
  color: #409eff;
}

.logo-text {
  font-size: 18px;
  font-weight: 600;
  color: #ffffff;
  letter-spacing: 0.5px;
}

.sidebar-menu {
  flex: 1;
  border-right: none;
}

.sidebar-menu :deep(.el-menu-item) {
  font-size: 14px;
  height: 50px;
  line-height: 50px;
}

.sidebar-menu :deep(.el-menu-item:hover) {
  background-color: rgba(64, 158, 255, 0.1) !important;
}

.sidebar-footer {
  padding: 16px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
}

.user-details {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.username {
  font-size: 14px;
  font-weight: 500;
  color: #ffffff;
}

.role {
  font-size: 12px;
  color: #a0a3bd;
  text-transform: capitalize;
}

.main-container {
  background: #f5f7fa;
}

.main-header {
  height: 64px;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}

.header-actions {
  display: flex;
  gap: 8px;
}

.main-content {
  padding: 24px;
  overflow-y: auto;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
