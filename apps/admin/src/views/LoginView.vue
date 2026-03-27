<template>
  <div class="login-page">
    <div class="login-container">
      <div class="login-left">
        <div class="brand">
          <el-icon :size="48" class="brand-icon"><Management /></el-icon>
          <h1 class="brand-title">Admin Console</h1>
          <p class="brand-subtitle">Character Management System</p>
        </div>
        <div class="features">
          <div class="feature">
            <el-icon :size="24"><User /></el-icon>
            <span>Character Management</span>
          </div>
          <div class="feature">
            <el-icon :size="24"><DataLine /></el-icon>
            <span>Analytics & Insights</span>
          </div>
          <div class="feature">
            <el-icon :size="24"><Setting /></el-icon>
            <span>System Configuration</span>
          </div>
        </div>
      </div>

      <div class="login-right">
        <div class="login-form-container">
          <h2 class="form-title">Welcome Back</h2>
          <p class="form-subtitle">Please sign in to continue</p>

          <el-form
            ref="formRef"
            :model="form"
            :rules="rules"
            class="login-form"
            @submit.prevent="handleSubmit"
          >
            <el-form-item prop="username">
              <el-input
                v-model="form.username"
                placeholder="Username"
                size="large"
                :prefix-icon="User"
                @keyup.enter="handleSubmit"
              />
            </el-form-item>

            <el-form-item prop="password">
              <el-input
                v-model="form.password"
                type="password"
                placeholder="Password"
                size="large"
                :prefix-icon="Lock"
                show-password
                @keyup.enter="handleSubmit"
              />
            </el-form-item>

            <el-form-item>
              <el-checkbox v-model="form.remember">Remember me</el-checkbox>
              <a class="forgot-link" href="#">Forgot password?</a>
            </el-form-item>

            <el-form-item>
              <el-button
                type="primary"
                size="large"
                class="submit-btn"
                :loading="authStore.loading"
                @click="handleSubmit"
              >
                Sign In
              </el-button>
            </el-form-item>
          </el-form>

          <el-alert
            v-if="authStore.error"
            :title="authStore.error"
            type="error"
            show-icon
            :closable="false"
            class="error-alert"
          />

          <div class="demo-credentials">
            <el-divider>Demo Credentials</el-divider>
            <p>Username: <code>admin</code> / Password: <code>admin</code></p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { User, Lock, Management, DataLine, Setting } from '@element-plus/icons-vue'

const router = useRouter()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()

const form = reactive({
  username: '',
  password: '',
  remember: false,
})

const rules: FormRules = {
  username: [
    { required: true, message: 'Please enter your username', trigger: 'blur' },
    { min: 3, max: 20, message: 'Length should be 3 to 20 characters', trigger: 'blur' },
  ],
  password: [
    { required: true, message: 'Please enter your password', trigger: 'blur' },
    { min: 4, max: 20, message: 'Length should be 4 to 20 characters', trigger: 'blur' },
  ],
}

async function handleSubmit() {
  if (!formRef.value) return

  await formRef.value.validate(async (valid) => {
    if (valid) {
      const success = await authStore.login({
        username: form.username,
        password: form.password,
      })

      if (success) {
        ElMessage.success('Login successful!')
        router.push('/dashboard')
      }
    }
  })
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
  padding: 20px;
}

.login-container {
  display: grid;
  grid-template-columns: 1fr 1fr;
  max-width: 1000px;
  width: 100%;
  min-height: 600px;
  background: #ffffff;
  border-radius: 20px;
  overflow: hidden;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
}

.login-left {
  background: linear-gradient(135deg, #409eff 0%, #1a1a2e 100%);
  padding: 60px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: #ffffff;
}

.brand {
  text-align: center;
}

.brand-icon {
  color: #ffffff;
  margin-bottom: 20px;
}

.brand-title {
  font-size: 32px;
  font-weight: 700;
  margin-bottom: 8px;
  letter-spacing: 1px;
}

.brand-subtitle {
  font-size: 16px;
  opacity: 0.9;
}

.features {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.feature {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 16px;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  backdrop-filter: blur(10px);
}

.login-right {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 60px;
  background: #ffffff;
}

.login-form-container {
  width: 100%;
  max-width: 360px;
}

.form-title {
  font-size: 28px;
  font-weight: 700;
  color: #1a1a2e;
  margin-bottom: 8px;
  text-align: center;
}

.form-subtitle {
  font-size: 14px;
  color: #606266;
  margin-bottom: 32px;
  text-align: center;
}

.login-form :deep(.el-input__wrapper) {
  padding: 4px 15px;
}

.submit-btn {
  width: 100%;
  height: 44px;
  font-size: 16px;
  font-weight: 500;
}

.forgot-link {
  float: right;
  color: #409eff;
  text-decoration: none;
  font-size: 14px;
}

.forgot-link:hover {
  color: #66b1ff;
}

.error-alert {
  margin-top: 16px;
}

.demo-credentials {
  margin-top: 24px;
  text-align: center;
}

.demo-credentials p {
  font-size: 13px;
  color: #909399;
}

.demo-credentials code {
  background: #f5f7fa;
  padding: 2px 8px;
  border-radius: 4px;
  font-family: monospace;
  color: #409eff;
}

@media (max-width: 768px) {
  .login-container {
    grid-template-columns: 1fr;
  }

  .login-left {
    display: none;
  }

  .login-right {
    padding: 40px 24px;
  }
}
</style>
