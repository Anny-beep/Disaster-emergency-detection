﻿<script setup lang="ts"></script>
<!-- 操作提示面板组件 -->
<template>
  <div class="absolute bottom-4 left-4 bg-white/90 backdrop-blur rounded shadow-lg text-xs text-gray-600 z-10">
    <div class="px-3 py-2 border-b bg-gray-50 rounded-t-lg font-medium"><i class="fa-solid fa-circle-info mr-1"></i>操作提示</div>
    <ul class="px-3 py-2 space-y-1">
      <li><kbd class="px-1 py-0.5 bg-gray-100 rounded text-xs">滚轮</kbd> 缩放地图</li>
      <li><kbd class="px-1 py-0.5 bg-gray-100 rounded text-xs">拖拽</kbd> 平移地图</li>
      <li><kbd class="px-1 py-0.5 bg-gray-100 rounded text-xs">点击</kbd> 查看详情</li>
      <li><kbd class="px-1 py-0.5 bg-gray-100 rounded text-xs">双击</kbd> 缩放至位置</li>
    </ul>
  </div>
</template>


