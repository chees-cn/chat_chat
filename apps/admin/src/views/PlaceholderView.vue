<template>
  <div class="placeholder-view">
    <el-empty
      :image-size="200"
      :description="`The ${$route.meta.title || pageTitle} feature is coming soon`"
    >
      <template #image>
        <el-icon size="80" color="#c0c4cc"><Box /></el-icon>
      </template>
      <el-button type="primary" @click="$router.push('/dashboard')">Back to Dashboard</el-button>
    </el-empty>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Box } from '@element-plus/icons-vue'

const route = useRoute()
const pageTitle = computed(() => route.name as string || 'Page')
</script>

<style scoped>
.placeholder-view {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 400px;
}
</style>
