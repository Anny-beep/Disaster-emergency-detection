<script setup lang="ts">
const emit = defineEmits<{
  basemap: [index: number]
  reset: []
}>()
</script>
<!-- 地图工具栏组件 -->
<template>
  <div class="absolute top-4 right-4 flex flex-col gap-2 z-10">
    <div class="bg-white rounded shadow-md flex flex-col">
      <button class="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-gray-100 rounded-t" title="标准地图" @click="emit('basemap', 0)">
        <i class="fa-solid fa-map"></i>
      </button>
      <button class="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-gray-100" title="深色地图" @click="emit('basemap', 1)">
        <i class="fa-solid fa-moon"></i>
      </button>
      <button class="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-gray-100 rounded-b" title="卫星影像" @click="emit('basemap', 2)">
        <i class="fa-solid fa-satellite"></i>
      </button>
    </div>
    <button class="w-9 h-9 bg-white rounded shadow-md flex items-center justify-center text-slate-600 hover:bg-gray-100" title="复位视图" @click="emit('reset')">
      <i class="fa-solid fa-house"></i>
    </button>
  </div>
</template>
