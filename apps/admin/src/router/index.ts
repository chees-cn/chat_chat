import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import MainLayout from '@/layouts/MainLayout.vue'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/LoginView.vue'),
    meta: { public: true },
  },
  {
    path: '/',
    component: MainLayout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { title: 'Dashboard', icon: 'Odometer' },
      },
      {
        path: 'characters',
        name: 'Characters',
        component: () => import('@/views/PlaceholderView.vue'),
        meta: { title: 'Characters', icon: 'User' },
      },
      {
        path: 'users',
        name: 'Users',
        component: () => import('@/views/PlaceholderView.vue'),
        meta: { title: 'Users', icon: 'UserFilled' },
      },
      {
        path: 'analytics',
        name: 'Analytics',
        component: () => import('@/views/PlaceholderView.vue'),
        meta: { title: 'Analytics', icon: 'TrendCharts' },
      },
      {
        path: 'settings',
        name: 'Settings',
        component: () => import('@/views/PlaceholderView.vue'),
        meta: { title: 'Settings', icon: 'Setting' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFoundView.vue'),
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()

  if (!to.meta.public && !authStore.isAuthenticated) {
    next('/login')
  } else if (to.path === '/login' && authStore.isAuthenticated) {
    next('/dashboard')
  } else {
    next()
  }
})

export default router
