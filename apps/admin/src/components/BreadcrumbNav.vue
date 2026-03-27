<template>
  <el-breadcrumb separator="/">
    <el-breadcrumb-item v-for="(item, index) in breadcrumbs" :key="index">
      <span v-if="index === breadcrumbs.length - 1" class="current">{{ item.title }}</span>
      <a v-else @click="navigate(item.path)">{{ item.title }}</a>
    </el-breadcrumb-item>
  </el-breadcrumb>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

interface Breadcrumb {
  title: string
  path: string
}

const route = useRoute()
const router = useRouter()

const breadcrumbs = computed<Breadcrumb[]>(() => {
  const matched = route.matched.filter((item) => item.meta?.title)
  return matched.map((item) => ({
    title: item.meta.title as string,
    path: item.path,
  }))
})

const navigate = (path: string) => {
  if (path) {
    router.push(path)
  }
}
</script>

<style scoped>
.current {
  color: #606266;
  font-weight: 500;
}

a {
  color: #409eff;
  cursor: pointer;
}

a:hover {
  text-decoration: underline;
}
</style>
