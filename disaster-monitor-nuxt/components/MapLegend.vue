<script setup lang="ts">
const items = [
  { label: '暴雨内涝', color: 'bg-blue-500' },
  { label: '森林火灾', color: 'bg-orange-500' },
  { label: '地震', color: 'bg-red-600' },
  { label: '医院', color: 'bg-red-500' },
  { label: '学校', color: 'bg-blue-500' },
  { label: '居民区', color: 'bg-emerald-500' },
  { label: '影响范围', color: 'bg-red-300/50', border: true }
]
</script>
<!-- 地图图例组件 -->
<template>
  <div class="absolute bottom-4 right-4 bg-white/90 backdrop-blur rounded shadow-md p-3 text-xs z-10">
    <div class="font-bold mb-2 text-slate-700">图例</div>
    <div v-for="item in items" :key="item.label" class="flex items-center gap-2 mb-1">
      <span class="w-3 h-3 rounded-full" :class="[item.color, item.border ? 'border border-red-500' : '']"></span>
      <span>{{ item.label }}</span>
    </div>
  </div>
</template>
