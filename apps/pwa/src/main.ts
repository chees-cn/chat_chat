import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { useOnlineStatus } from '@vueuse/core'
import router from '@/router'
import App from '@/App.vue'

// Styles
import './styles/index.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// Register service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log('SW registered:', registration)
      })
      .catch((error) => {
        console.log('SW registration failed:', error)
      })
  })
}

// Online status composable
useOnlineStatus()

app.mount('#app')
