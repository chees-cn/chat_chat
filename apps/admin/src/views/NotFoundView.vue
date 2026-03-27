<template>
  <div class="not-found">
    <el-result
      status="404"
      title="404"
      sub-title="Sorry, the page you visited does not exist."
    >
      <template #extra>
        <el-button type="primary" @click="$router.push('/dashboard')">Back Home</el-button>
      </template>
    </el-result>
  </div>
</template>

<script setup lang="ts">
// No additional logic needed for 404 page
</script>

<style scoped>
.not-found {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background-color: #f5f7fa;
}
</style>
