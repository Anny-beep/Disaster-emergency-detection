<script setup lang="ts">
const props = defineProps<{
  stats: { flood: number; wildfire: number; earthquake: number }
}>()
</script>
<!-- 灾害统计面板组件 -->
<template>
  <div class="absolute top-4 left-1/2 -translate-x-1/2 bg-white/95 backdrop-blur rounded-lg shadow-lg px-4 py-2 z-10 flex items-center gap-4 text-sm">
    <div class="flex items-center gap-2">
      <span class="w-3 h-3 rounded-full bg-blue-500"></span>
      <span class="text-gray-600">内涝</span>
      <b class="text-blue-600 font-bold">{{ stats.flood }}</b>
    </div>
    <div class="flex items-center gap-2">
      <span class="w-3 h-3 rounded-full bg-orange-500"></span>
      <span class="text-gray-600">火灾</span>
      <b class="text-orange-600 font-bold">{{ stats.wildfire }}</b>
    </div>
    <div class="flex items-center gap-2">
      <span class="w-3 h-3 rounded-full bg-red-600"></span>
      <span class="text-gray-600">地震</span>
      <b class="text-red-600 font-bold">{{ stats.earthquake }}</b>
    </div>
    <div class="border-l border-gray-300 pl-4 text-gray-500 text-xs">
      实时监测中
    </div>
  </div>
</template>
