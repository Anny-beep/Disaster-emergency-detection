<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { typeMap, levelMap, getEmergencyAdvice, getSeverity } from '~/composables/disaster'
import type { AmapPOI, AmapRoute } from '~/composables/useAmap'
import { toLonLat } from 'ol/proj'

const mapEl = ref<HTMLElement | null>(null)
const popupEl = ref<HTMLElement | null>(null)
const now = ref('')

const {
  allDisasters,
  allFacilities,
  filteredDisasters,
  filterType,
  filterLevel,
  stats,
  selectedDisaster,
  selectDisaster,
  updatedAt,
  sources,
  isLoading,
  error: dataError,
  refresh
} = useDisasterData()

const {
  clickedFeature,
  mouseCoordinate,
  analysisResult,
  initMap,
  setDisasterFeatures,
  setFacilityFeatures,
  toggleLayer,
  switchBasemap,
  resetView,
  runBufferAnalysis,
  clearBufferAnalysis,
  flyTo,
  renderPOIs,
  renderRoute,
  renderMarker,
  clearSearchLayers
} = useMap()

// 时钟 & 清理：必须在 setup 同步上下文中注册
const tick = () => { now.value = new Date().toLocaleString('zh-CN') }
tick()
const clockId = ref<number | null>(null)
onMounted(() => { clockId.value = window.setInterval(tick, 1000) })
onUnmounted(() => { if (clockId.value) window.clearInterval(clockId.value) })

// 地图初始化 & 首次加载数据
onMounted(async () => {
  if (mapEl.value && popupEl.value) {
    initMap(mapEl.value, popupEl.value)
    // 等待 DOM 完全渲染后再加载数据
    await nextTick()
    setDisasterFeatures(filteredDisasters.value)
    setFacilityFeatures(allFacilities.value)
  }
})

// 只在筛选条件变化时重新渲染灾害要素（避免每次 computed 返回新数组就刷新地图）
// 用 watch 精确监听 filterType/filterLevel 的变化
watch(
  [() => filterType.value, () => filterLevel.value],
  () => {
    if (!mapEl.value) return
    setDisasterFeatures(filteredDisasters.value)
  },
  { flush: 'post' }
)

// 监听设施数据的变化（只在从服务器加载完成后触发一次）
watch(
  () => allFacilities.value,
  (list) => {
    if (mapEl.value && list && list.length > 0) {
      setFacilityFeatures(list)
    }
  },
  { flush: 'post' }
)

// 监听灾害数据的变化（只在从服务器加载完成后触发一次）
watch(
  () => allDisasters.value,
  (list) => {
    if (mapEl.value && list && list.length > 0) {
      setDisasterFeatures(filteredDisasters.value)
    }
  },
  { flush: 'post' }
)

function onSelectDisaster(feature: any) {
  selectDisaster(feature)
  // 注意：不在这里调用 flyTo，让 runBufferAnalysis 的 fit 统一控制视图
  // 用户如果想看灾害点，可以点击卡片的"定位"按钮或地图要素
}

function onRunAnalysis(radius: number) {
  if (selectedDisaster.value) runBufferAnalysis(selectedDisaster.value, radius)
}

function setAnalysisTarget() {
  const f = clickedFeature.value
  if (!f) return
  const geom = f.getGeometry()
  const projectedCoord = geom?.getCoordinates?.()
  const lonLatCoord = projectedCoord ? toLonLat(projectedCoord) : [116.4, 39.9]
  const target = {
    id: f.get('id'),
    properties: f.getProperties(),
    coordinates: lonLatCoord
  }
  selectDisaster(target)
  clickedFeature.value = null
  // 关键修复：设置目标后立即自动计算影响范围（默认10km半径）
  runBufferAnalysis(target, 10)
}

function onSearchPOI(pois: AmapPOI[]) {
  renderPOIs(pois)
}

function onRoute(route: AmapRoute | null) {
  renderRoute(route)
}

function onFlyTo(coord: number[]) {
  flyTo(coord)
}

function onClearSearch() {
  clearSearchLayers()
}
</script>

<template>
  <div class="h-screen w-screen flex flex-col overflow-hidden bg-gray-100 text-gray-800">
    <header class="h-14 bg-slate-800 text-white flex items-center justify-between px-4 shadow-md z-20 relative shrink-0">
      <div class="flex items-center gap-3">
        <i class="fa-solid fa-house-crack text-red-400 text-xl"></i>
        <div>
          <h1 class="text-base font-bold tracking-wide leading-tight">灾害应急监测 WebGIS 系统</h1>
          <p class="text-[10px] text-slate-400 leading-tight">
            <span v-if="updatedAt">数据更新: {{ new Date(updatedAt).toLocaleString('zh-CN', { hour12: false }) }}</span>
            <span v-else>数据源初始化中...</span>
            <span v-if="sources && sources.length" class="ml-1 text-slate-500">· 来源: {{ sources.slice(0, 3).join(' / ') }}{{ sources.length > 3 ? ' ...' : '' }}</span>
          </p>
        </div>
      </div>
      <div class="flex items-center gap-6 text-sm">
        <span class="text-gray-300">{{ now }}</span>
        <span class="text-gray-400 text-xs">内涝:<b class="text-blue-400 ml-1">{{ stats.flood }}</b></span>
        <span class="text-gray-400 text-xs">火灾:<b class="text-orange-400 ml-1">{{ stats.wildfire }}</b></span>
        <span class="text-gray-400 text-xs">地震:<b class="text-red-400 ml-1">{{ stats.earthquake }}</b></span>
        <button class="text-[11px] px-2.5 py-1 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded transition flex items-center gap-1" @click="refresh">
          <i class="fa-solid fa-arrows-rotate" :class="{ 'animate-spin': isLoading }"></i>
          {{ isLoading ? '刷新中' : '刷新数据' }}
        </button>
      </div>
    </header>

    <div class="flex flex-1 overflow-hidden">
      <AppSidebar
        :stats="stats"
        :disasters="filteredDisasters"
        :selected="selectedDisaster"
        v-model:type="filterType"
        v-model:level="filterLevel"
        :analysis="analysisResult"
        :updatedAt="updatedAt"
        :sources="sources"
        :isLoading="isLoading"
        :dataError="dataError"
        @toggleLayer="(n, v) => toggleLayer(n, v)"
        @runAnalysis="onRunAnalysis"
        @clearAnalysis="clearBufferAnalysis"
        @select="onSelectDisaster"
        @basemap="(i: number) => switchBasemap(i)"
        @searchPOI="onSearchPOI"
        @route="onRoute"
        @flyTo="onFlyTo"
        @clearSearch="onClearSearch"
        @refresh="refresh"
      />

      <main class="flex-1 relative overflow-hidden min-w-0 min-h-0">
        <div ref="mapEl" class="w-full h-full absolute inset-0"></div>

        <div ref="popupEl" class="popup-overlay absolute z-20 bg-white rounded-lg shadow-2xl w-72 border border-slate-200 pointer-events-auto overflow-hidden">
          <template v-if="clickedFeature">
            <!-- 灾害事件 -->
            <template v-if="['flood', 'wildfire', 'earthquake'].includes(clickedFeature.get('type'))">
              <!-- 标题栏 -->
              <div class="flex justify-between items-center p-2.5 border-b" :style="{ background: typeMap[clickedFeature.get('type')]?.color + '15' }">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <div class="shrink-0 w-8 h-8 rounded flex items-center justify-center text-white shadow-sm" :style="{ background: typeMap[clickedFeature.get('type')]?.color }">
                    <i :class="typeMap[clickedFeature.get('type')]?.icon" class="text-sm"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <h3 class="font-bold text-sm text-slate-800 truncate">{{ clickedFeature.get('name') }}</h3>
                    <div class="flex items-center gap-1 mt-0.5">
                      <span class="text-[9px] px-1 py-0.5 rounded text-white font-bold shrink-0" :style="{ background: levelMap[clickedFeature.get('level')]?.color }">{{ levelMap[clickedFeature.get('level')]?.shortLabel }} · {{ getSeverity(clickedFeature.get('level')) }}</span>
                      <span class="text-[9px] text-slate-500 shrink-0">{{ typeMap[clickedFeature.get('type')]?.label }}</span>
                    </div>
                  </div>
                </div>
                <button class="text-slate-400 hover:text-slate-700 ml-1 shrink-0" @click="clickedFeature = null"><i class="fa-solid fa-xmark"></i></button>
              </div>

              <!-- 描述 -->
              <div class="p-2.5 border-b">
                <p class="text-xs text-slate-600 leading-relaxed">{{ clickedFeature.get('description') }}</p>
              </div>

              <!-- 关键指标 -->
              <div class="p-2.5 border-b bg-slate-50/60">
                <div class="text-[10px] text-slate-500 mb-1.5 flex items-center"><i class="fa-solid fa-gauge-high mr-1"></i>关键指标</div>
                <div class="text-xs text-slate-700 space-y-1">
                  <div class="flex items-center"><i class="fa-regular fa-clock mr-2 w-3 text-slate-400"></i><span class="text-slate-500">发生时间</span><span class="ml-auto font-bold">{{ clickedFeature.get('time') }}</span></div>
                  <template v-if="clickedFeature.get('type') === 'flood'">
                    <div class="flex items-center"><i class="fa-solid fa-water mr-2 w-3 text-blue-500"></i><span class="text-slate-500">积水深度</span><span class="ml-auto font-bold text-blue-600">{{ clickedFeature.get('water_depth') }} m</span></div>
                  </template>
                  <template v-else-if="clickedFeature.get('type') === 'earthquake'">
                    <div class="flex items-center"><i class="fa-solid fa-ruler-vertical mr-2 w-3 text-red-500"></i><span class="text-slate-500">震级</span><span class="ml-auto font-bold text-red-600">M {{ clickedFeature.get('magnitude') }}</span></div>
                    <div class="flex items-center"><i class="fa-solid fa-arrow-down mr-2 w-3 text-orange-500"></i><span class="text-slate-500">震源深度</span><span class="ml-auto font-bold text-orange-600">{{ clickedFeature.get('focal_depth') }} km</span></div>
                  </template>
                  <template v-else-if="clickedFeature.get('type') === 'wildfire'">
                    <div class="flex items-center"><i class="fa-solid fa-fire mr-2 w-3 text-orange-500"></i><span class="text-slate-500">过火面积</span><span class="ml-auto font-bold text-orange-600">{{ clickedFeature.get('burn_area') }} 公顷</span></div>
                    <div class="flex items-center"><i class="fa-solid fa-wind mr-2 w-3 text-teal-500"></i><span class="text-slate-500">风向</span><span class="ml-auto font-bold text-teal-600">{{ clickedFeature.get('wind_direction') }}</span></div>
                  </template>
                </div>
              </div>

              <!-- 应急响应建议 -->
              <div class="p-2.5 border-b bg-amber-50/80">
                <div class="text-[10px] font-bold text-amber-700 mb-1.5 flex items-center">
                  <i class="fa-solid fa-triangle-exclamation mr-1"></i>{{ getEmergencyAdvice(clickedFeature.get('type'), clickedFeature.get('level'))?.level || '应急响应建议' }}
                </div>
                <div class="space-y-1">
                  <div v-for="(item, idx) in getEmergencyAdvice(clickedFeature.get('type'), clickedFeature.get('level'))?.priority || []" :key="idx" class="text-[10px] text-slate-700 flex items-start gap-1">
                    <span class="shrink-0 w-3.5 h-3.5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[8px] font-bold mt-0.5">{{ idx + 1 }}</span>
                    <span class="leading-snug">{{ item }}</span>
                  </div>
                  <div class="text-[9px] text-slate-500 leading-relaxed italic pt-1 border-t border-amber-200/60 mt-1">
                    {{ getEmergencyAdvice(clickedFeature.get('type'), clickedFeature.get('level'))?.response || '' }}
                  </div>
                </div>
              </div>

              <!-- 操作按钮 -->
              <div class="p-2.5 bg-gradient-to-b from-amber-50 to-slate-50">
                <button class="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs py-2 rounded-lg hover:from-amber-600 hover:to-orange-600 transition font-bold shadow-md active:scale-98" @click="setAnalysisTarget">
                  <i class="fa-solid fa-bullseye mr-1"></i>设为目标 · 计算影响范围
                </button>
                <p class="text-[9px] text-slate-400 text-center mt-1.5 leading-tight">点击后地图将显示影响区域圆，侧边栏将展示设施统计</p>
              </div>
            </template>
            <!-- POI 兴趣点 -->
            <template v-else-if="clickedFeature.get('type') === 'poi'">
              <div class="flex justify-between items-center p-2.5 border-b bg-blue-50/70">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <div class="shrink-0 w-8 h-8 bg-blue-500 rounded flex items-center justify-center text-white shadow-sm">
                    <i class="fa-solid fa-location-dot text-sm"></i>
                  </div>
                  <h3 class="font-bold text-sm text-slate-800 truncate">{{ clickedFeature.get('name') }}</h3>
                </div>
                <button class="text-slate-400 hover:text-slate-700 ml-1 shrink-0" @click="clickedFeature = null"><i class="fa-solid fa-xmark"></i></button>
              </div>
              <div class="p-2.5 text-xs space-y-1 bg-white">
                <div v-if="clickedFeature.get('address')" class="text-slate-600 flex items-start gap-2">
                  <i class="fa-solid fa-location-dot text-blue-500 mt-0.5"></i>{{ clickedFeature.get('address') }}
                </div>
                <div v-if="clickedFeature.get('poiType')" class="text-slate-500 text-[11px] flex items-start gap-2">
                  <i class="fa-solid fa-tag mt-0.5 text-slate-400"></i>{{ clickedFeature.get('poiType').split(';')[0] }}
                </div>
                <div v-if="clickedFeature.get('tel')" class="text-slate-500 text-[11px] flex items-start gap-2">
                  <i class="fa-solid fa-phone mt-0.5 text-slate-400"></i>{{ clickedFeature.get('tel') }}
                </div>
                <div v-if="clickedFeature.get('pname') || clickedFeature.get('cityname')" class="text-slate-400 text-[10px] flex items-start gap-2">
                  <i class="fa-solid fa-city mt-0.5"></i>{{ clickedFeature.get('pname') }} {{ clickedFeature.get('cityname') }} {{ clickedFeature.get('adname') }}
                </div>
                <div class="text-slate-400 text-[10px] pt-1.5 border-t mt-1.5">
                  <i class="fa-solid fa-lightbulb mr-1 text-amber-500"></i>可在侧边栏 POI 列表中设为路线起/终点
                </div>
              </div>
            </template>
            <!-- 路径标记点 -->
            <template v-else-if="clickedFeature.get('type') === 'marker'">
              <div class="flex justify-between items-center p-2.5 border-b" :class="clickedFeature.get('label') === '起点' ? 'bg-green-50' : 'bg-red-50'">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <div class="shrink-0 w-8 h-8 rounded flex items-center justify-center text-white shadow-sm" :class="clickedFeature.get('label') === '起点' ? 'bg-green-500' : 'bg-red-500'">
                    <i :class="clickedFeature.get('label') === '起点' ? 'fa-solid fa-flag-checkered' : 'fa-solid fa-flag'" class="text-sm"></i>
                  </div>
                  <h3 class="font-bold text-sm truncate" :class="clickedFeature.get('label') === '起点' ? 'text-green-700' : 'text-red-700'">{{ clickedFeature.get('label') }}</h3>
                </div>
                <button class="text-slate-400 hover:text-slate-700 shrink-0" @click="clickedFeature = null"><i class="fa-solid fa-xmark"></i></button>
              </div>
              <div class="p-2.5 text-xs text-slate-600">
                <i class="fa-solid fa-map-pin mr-1 text-slate-400"></i>路径规划的{{ clickedFeature.get('label') }}位置
              </div>
            </template>
            <!-- 设施点 -->
            <template v-else>
              <div class="flex justify-between items-center p-2.5 border-b bg-slate-50">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <div class="shrink-0 w-8 h-8 rounded flex items-center justify-center text-white shadow-sm" :style="{ background: typeMap[clickedFeature.get('type')]?.color || '#64748b' }">
                    <i :class="typeMap[clickedFeature.get('type')]?.icon || 'fa-solid fa-building'" class="text-sm"></i>
                  </div>
                  <h3 class="font-bold text-sm text-slate-800 truncate">{{ clickedFeature.get('name') }}</h3>
                </div>
                <button class="text-slate-400 hover:text-slate-700 shrink-0" @click="clickedFeature = null"><i class="fa-solid fa-xmark"></i></button>
              </div>
              <div class="p-2.5 text-xs text-slate-600 bg-white">
                <i class="fa-solid fa-building mr-1 text-slate-400"></i>设施类型：{{ typeMap[clickedFeature.get('type')]?.label || '设施' }}
              </div>
            </template>
          </template>
        </div>

        <MapToolbar @basemap="(i: number) => switchBasemap(i)" @reset="resetView" />
        <StatsPanel :stats="stats" />
        <MapLegend />
        <div v-if="mouseCoordinate" class="absolute bottom-4 right-48 bg-white/90 backdrop-blur rounded px-3 py-1.5 text-xs text-gray-600 z-10 font-mono">
          {{ mouseCoordinate.lon.toFixed(5) }}°E, {{ mouseCoordinate.lat.toFixed(5) }}°N
        </div>
        <HelpPanel />
      </main>
    </div>
  </div>
</template>
