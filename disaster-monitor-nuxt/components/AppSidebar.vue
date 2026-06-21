<script setup lang="ts">
import { ref, computed, reactive } from 'vue'
import { typeMap, levelMap, getEmergencyAdvice, getSeverity } from '~/composables/disaster'
import type { DisasterFeature } from '~/composables/useDisasterData'
import { useAmapPOI, useAmapRoute, useAmapWeather, useAmapGeocoder } from '~/composables/useAmap'
import type { AmapPOI, AmapRoute, AmapWeather } from '~/composables/useAmap'

const props = defineProps<{
  stats: { flood: number; wildfire: number; earthquake: number }
  disasters: DisasterFeature[]
  selected: DisasterFeature | null
  type: string
  level: string
  analysis: { hospital: number; school: number; residential: number; population: number; total: number; details: Array<{ name: string; type: string; distance: number }>; radius: number; hasFacilities: boolean } | null
  updatedAt?: string
  sources?: string[]
  isLoading?: boolean
  dataError?: string
}>()

const emit = defineEmits<{
  (e: 'update:type', value: string): void
  (e: 'update:level', value: string): void
  (e: 'toggleLayer', name: string, visible: boolean): void
  (e: 'runAnalysis', radius: number): void
  (e: 'clearAnalysis'): void
  (e: 'select', feature: DisasterFeature): void
  (e: 'basemap', index: number): void
  (e: 'searchPOI', pois: AmapPOI[]): void
  (e: 'route', route: AmapRoute | null): void
  (e: 'flyTo', coord: number[]): void
  (e: 'clearSearch'): void
  (e: 'refresh'): void
}>()

const radius = ref(10)
const searchQuery = ref('')
const sortBy = ref<'time' | 'level' | 'name'>('time')
const sortOrder = ref<'asc' | 'desc'>('desc')
const currentPage = ref(1)
const pageSize = ref(5)

// 图层开关
const layerVisible = reactive({
  flood: true, wildfire: true, earthquake: true, facility: true, heatmap: false
})

// 底图按钮
const basemapIndex = ref(0)
function switchBase(i: number) {
  basemapIndex.value = i
  emit('basemap', i)
}

// ---------- 地理信息查询面板（折叠，放在最后） ----------
const activeAmapPanel = ref<'none' | 'poi' | 'route' | 'weather'>('none')
const poiKeyword = ref('')
const poiCity = ref('成都')
const routeStart = ref('')
const routeEnd = ref('')
const routeMode = ref<'driving' | 'walking' | 'riding'>('driving')
const weatherCity = ref('成都')
const routeFromCoord = ref<number[] | null>(null)
const routeToCoord = ref<number[] | null>(null)
const routeStepsExpanded = ref(false)

const weatherIconMap: Record<string, string> = {
  '晴': 'fa-sun', '多云': 'fa-cloud-sun', '阴': 'fa-cloud',
  '小雨': 'fa-cloud-rain', '中雨': 'fa-cloud-showers-heavy', '大雨': 'fa-cloud-showers-heavy',
  '雷阵雨': 'fa-cloud-bolt', '雨': 'fa-cloud-rain', '雪': 'fa-snowflake',
  '雾': 'fa-smog', '霾': 'fa-smog', '沙尘': 'fa-wind'
}

function weatherIcon(weather: string): string {
  if (!weather) return 'fa-cloud'
  for (const key of Object.keys(weatherIconMap)) {
    if (weather.includes(key)) return weatherIconMap[key]
  }
  return 'fa-cloud'
}

function setAsStart(poi: AmapPOI) {
  routeFromCoord.value = poi.location
  routeStart.value = poi.name
  activeAmapPanel.value = 'route'
}

function setAsEnd(poi: AmapPOI) {
  routeToCoord.value = poi.location
  routeEnd.value = poi.name
  activeAmapPanel.value = 'route'
}

function formatDistance(m: number): string {
  if (m >= 1000) return (m / 1000).toFixed(2) + ' km'
  return m.toFixed(0) + ' m'
}

function formatDuration(sec: number): string {
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60)
    return h + ' 小时 ' + m + ' 分钟'
  }
  return Math.round(sec / 60) + ' 分钟'
}

// 计算相对时间（如：2小时前）
function relativeTime(timeStr: string): string {
  if (!timeStr) return ''
  const t = new Date(timeStr.replace(' ', 'T'))
  if (isNaN(t.getTime())) return timeStr
  const diff = Date.now() - t.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return mins + ' 分钟前'
  const hours = Math.floor(mins / 60)
  if (hours < 24) return hours + ' 小时前'
  const days = Math.floor(hours / 24)
  if (days < 30) return days + ' 天前'
  return timeStr.slice(0, 10)
}

// ---------- 筛选与排序 ----------
const filteredDisasters = computed(() => {
  let result = props.disasters.filter(f => f.properties)
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    result = result.filter(f =>
      f.properties.name?.toLowerCase().includes(q) ||
      f.properties.description?.toLowerCase().includes(q)
    )
  }
  result = [...result].sort((a, b) => {
    let cmp = 0
    if (sortBy.value === 'time') cmp = new Date(a.properties.time).getTime() - new Date(b.properties.time).getTime()
    else if (sortBy.value === 'level') cmp = (a.properties.level || 4) - (b.properties.level || 4)
    else cmp = (a.properties.name || '').localeCompare(b.properties.name || '')
    return sortOrder.value === 'desc' ? -cmp : cmp
  })
  return result
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredDisasters.value.length / pageSize.value)))
const paginatedDisasters = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredDisasters.value.slice(start, start + pageSize.value)
})

// ---------- 统计：按等级 ----------
const levelStats = computed(() => {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const f of props.disasters) {
    const lvl = f.properties.level || 4
    if (lvl >= 1 && lvl <= 4) counts[lvl]++
  }
  return counts
})

// ---------- 紧急事件（I级和II级，按时间排序的前5个） ----------
const criticalEvents = computed(() => {
  return [...props.disasters]
    .filter(f => f.properties.level <= 2)
    .sort((a, b) => new Date(b.properties.time).getTime() - new Date(a.properties.time).getTime())
    .slice(0, 5)
})

// ---------- 最近事件 ----------
const recentEvents = computed(() => {
  return [...props.disasters]
    .sort((a, b) => new Date(b.properties.time).getTime() - new Date(a.properties.time).getTime())
    .slice(0, 3)
})

function toggleSort(field: 'time' | 'level' | 'name') {
  if (sortBy.value === field) sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  else { sortBy.value = field; sortOrder.value = 'desc' }
  currentPage.value = 1
}

// ---------- 高德地图服务 ----------
const poiService = useAmapPOI()
const routeService = useAmapRoute()
const weatherService = useAmapWeather()
const geocoderService = useAmapGeocoder()

async function handleSearchPOI() {
  if (!poiKeyword.value.trim()) return
  const results = await poiService.search(poiKeyword.value, poiCity.value)
  emit('searchPOI', results)
}

async function handleRoutePlan() {
  if (!routeStart.value.trim() || !routeEnd.value.trim()) { routeService.error.value = '请输入起点和终点'; return }
  let startCoord = routeFromCoord.value
  let endCoord = routeToCoord.value
  if (!startCoord) {
    const startAddr = await geocoderService.geocode(routeStart.value, poiCity.value)
    if (startAddr) startCoord = startAddr.location
    else { routeService.error.value = '未找到起点位置，请尝试其他地址'; return }
  }
  if (!endCoord) {
    const endAddr = await geocoderService.geocode(routeEnd.value, poiCity.value)
    if (endAddr) endCoord = endAddr.location
    else { routeService.error.value = '未找到终点位置，请尝试其他地址'; return }
  }
  if (startCoord && endCoord) {
    routeService.error.value = null
    const result = await routeService.plan(startCoord, endCoord, routeMode.value)
    emit('route', result)
  }
}

async function handleWeatherQuery() {
  if (!weatherCity.value.trim()) return
  await weatherService.query(weatherCity.value)
}

function handleClearSearch() {
  poiService.results.value = []
  routeService.route.value = null
  weatherService.realtime.value = null
  weatherService.forecasts.value = []
  routeFromCoord.value = null
  routeToCoord.value = null
  emit('clearSearch')
}

// 获取选择的灾害的应急建议
const selectedAdvice = computed(() => {
  if (!props.selected?.properties) return null
  return getEmergencyAdvice(props.selected.properties.type, props.selected.properties.level)
})

// 获取灾害关键指标展示
function disasterMetric(f: DisasterFeature): { label: string; value: string }[] {
  const p = f.properties
  if (p.type === 'flood') {
    return [{ label: '积水深度', value: (p.water_depth ? p.water_depth + ' m' : '—') }]
  }
  if (p.type === 'earthquake') {
    return [
      { label: '震级', value: p.magnitude ? 'M' + p.magnitude : '—' },
      { label: '震源深度', value: p.focal_depth ? p.focal_depth + ' km' : '—' }
    ]
  }
  if (p.type === 'wildfire') {
    return [
      { label: '过火面积', value: p.burn_area ? p.burn_area + ' 公顷' : '—' },
      { label: '风向', value: p.wind_direction || '—' }
    ]
  }
  return []
}
</script>

<template>
  <aside class="w-80 h-full bg-white shadow-lg flex flex-col z-10 overflow-hidden min-h-0">

    <!-- ============================================================
         一、实时监测总览 （接入 USGS / Open-Meteo / 高德 POI）
         ============================================================ -->
    <div class="border-b shrink-0 bg-gradient-to-br from-slate-800 to-slate-700 text-white">
      <div class="px-4 pt-3 pb-2 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <i class="fa-solid fa-triangle-exclamation text-yellow-400"></i>
          <h2 class="font-bold">实时监测总览</h2>
          <!-- 状态徽章 -->
          <span v-if="props.isLoading" class="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-blue-500 animate-pulse flex items-center gap-1">
            <i class="fa-solid fa-circle-notch fa-spin"></i> 数据加载中
          </span>
          <span v-else-if="props.dataError" class="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-red-500 flex items-center gap-1" :title="props.dataError">
            <i class="fa-solid fa-circle-exclamation"></i> 数据异常
          </span>
          <span v-else class="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-green-500 flex items-center gap-1">
            <i class="fa-solid fa-circle-check"></i> 实时
          </span>
          <button class="ml-1 text-[10px] px-2 py-0.5 rounded border border-slate-500/60 hover:bg-slate-600 transition" @click="emit('refresh')">
            <i class="fa-solid fa-arrows-rotate mr-0.5"></i> 刷新
          </button>
        </div>
        <span class="text-xs text-slate-400">{{ disasters.length }} 条事件</span>
      </div>

      <!-- 数据来源 / 更新时间 -->
      <div v-if="props.sources && props.sources.length" class="px-3 pb-2 text-[10px] text-slate-300/80 flex items-center gap-1 overflow-hidden">
        <i class="fa-solid fa-database shrink-0 text-slate-400"></i>
        <span class="shrink-0">数据来源:</span>
        <span class="truncate">{{ props.sources.join(' · ') }}</span>
        <span v-if="props.updatedAt" class="shrink-0 ml-1 text-slate-400">· 更新于 {{ new Date(props.updatedAt).toLocaleTimeString('zh-CN', { hour12: false }) }}</span>
      </div>

      <!-- 按类型统计 -->
      <div class="grid grid-cols-3 gap-2 px-3 pb-2">
        <div class="bg-blue-500/90 rounded p-2 text-center shadow-sm cursor-pointer hover:bg-blue-400 transition" @click="emit('update:type', props.type === 'flood' ? 'all' : 'flood'); emit('update:level', 'all')">
          <i class="fa-solid fa-water text-lg block mb-0.5"></i>
          <div class="text-xl font-bold leading-tight">{{ stats.flood }}</div>
          <div class="text-[10px] opacity-90">暴雨内涝</div>
        </div>
        <div class="bg-red-500/90 rounded p-2 text-center shadow-sm cursor-pointer hover:bg-red-400 transition" @click="emit('update:type', props.type === 'earthquake' ? 'all' : 'earthquake'); emit('update:level', 'all')">
          <i class="fa-solid fa-house-crack text-lg block mb-0.5"></i>
          <div class="text-xl font-bold leading-tight">{{ stats.earthquake }}</div>
          <div class="text-[10px] opacity-90">地震</div>
        </div>
        <div class="bg-orange-500/90 rounded p-2 text-center shadow-sm cursor-pointer hover:bg-orange-400 transition" @click="emit('update:type', props.type === 'wildfire' ? 'all' : 'wildfire'); emit('update:level', 'all')">
          <i class="fa-solid fa-fire text-lg block mb-0.5"></i>
          <div class="text-xl font-bold leading-tight">{{ stats.wildfire }}</div>
          <div class="text-[10px] opacity-90">森林火灾</div>
        </div>
      </div>

      <!-- 按等级统计 -->
      <div class="px-3 pb-3 flex items-center gap-1 text-[10px]">
        <span class="opacity-70 shrink-0">等级:</span>
        <span class="flex-1 flex items-center justify-center gap-1 bg-red-900/40 rounded px-1.5 py-0.5">
          <span class="w-2 h-2 bg-red-500 rounded-full shrink-0"></span>I级 <b>{{ levelStats[1] }}</b>
        </span>
        <span class="flex-1 flex items-center justify-center gap-1 bg-orange-900/40 rounded px-1.5 py-0.5">
          <span class="w-2 h-2 bg-orange-500 rounded-full shrink-0"></span>II级 <b>{{ levelStats[2] }}</b>
        </span>
        <span class="flex-1 flex items-center justify-center gap-1 bg-yellow-900/40 rounded px-1.5 py-0.5">
          <span class="w-2 h-2 bg-yellow-500 rounded-full shrink-0"></span>III级 <b>{{ levelStats[3] }}</b>
        </span>
        <span class="flex-1 flex items-center justify-center gap-1 bg-green-900/40 rounded px-1.5 py-0.5">
          <span class="w-2 h-2 bg-green-500 rounded-full shrink-0"></span>IV级 <b>{{ levelStats[4] }}</b>
        </span>
      </div>

      <!-- 紧急事件滚动条 -->
      <div v-if="criticalEvents.length > 0" class="border-t border-slate-600/50">
        <div class="px-3 py-2 flex items-center gap-2">
          <span class="shrink-0 text-[10px] font-bold px-1.5 py-0.5 bg-red-600 rounded animate-pulse">紧急</span>
          <div class="flex-1 overflow-hidden">
            <div class="text-[11px] text-slate-200 truncate">
              <template v-for="(e, idx) in criticalEvents" :key="e.id">
                <span v-if="idx === 0">
                  <i :class="typeMap[e.properties.type]?.icon" class="mr-1 text-yellow-300"></i>
                  <b class="text-yellow-300">{{ e.properties.name }}</b>
                  <span class="opacity-70"> · {{ levelMap[e.properties.level]?.shortLabel }} · {{ relativeTime(e.properties.time) }}</span>
                </span>
                <span v-else class="opacity-60"> | {{ e.properties.name }}</span>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ============================================================
         二、灾害事件列表 （富信息卡片）
         ============================================================ -->
    <div class="p-3 border-b shrink-0 bg-slate-50">
      <div class="flex items-center justify-between mb-2">
        <h2 class="font-bold text-slate-700 text-sm flex items-center"><i class="fa-solid fa-list-ul mr-1.5 text-slate-500"></i>灾害事件列表</h2>
        <span class="text-[11px] text-slate-500">共 <b class="text-slate-700">{{ filteredDisasters.length }}</b> 条</span>
      </div>

      <div class="flex items-center gap-1.5 mb-2">
        <input v-model="searchQuery" type="text" placeholder="搜索灾害名称或描述..." class="flex-1 border rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400">
      </div>

      <div class="flex gap-1 text-[11px]">
        <button class="px-2 py-1 rounded border transition" :class="sortBy === 'time' ? 'bg-blue-100 border-blue-300 text-blue-700 font-bold' : 'bg-white hover:bg-gray-50'" @click="toggleSort('time')">
          <i class="fa-regular fa-clock mr-0.5"></i>时间
          <i v-if="sortBy === 'time'" class="fa-solid ml-0.5" :class="sortOrder === 'desc' ? 'fa-arrow-down' : 'fa-arrow-up'"></i>
        </button>
        <button class="px-2 py-1 rounded border transition" :class="sortBy === 'level' ? 'bg-red-100 border-red-300 text-red-700 font-bold' : 'bg-white hover:bg-gray-50'" @click="toggleSort('level')">
          <i class="fa-solid fa-flag mr-0.5"></i>等级
          <i v-if="sortBy === 'level'" class="fa-solid ml-0.5" :class="sortOrder === 'desc' ? 'fa-arrow-down' : 'fa-arrow-up'"></i>
        </button>
        <button class="px-2 py-1 rounded border transition" :class="sortBy === 'name' ? 'bg-gray-100 border-gray-300 text-gray-700 font-bold' : 'bg-white hover:bg-gray-50'" @click="toggleSort('name')">
          <i class="fa-solid fa-font mr-0.5"></i>名称
        </button>
      </div>
    </div>

    <!-- 列表滚动区域 -->
    <div class="flex-1 overflow-y-auto min-h-0">
      <div v-if="paginatedDisasters.length === 0" class="text-center text-slate-400 py-8 text-xs flex flex-col items-center">
        <i class="fa-solid fa-inbox text-3xl mb-2 text-slate-300"></i>
        <span>未找到匹配的灾害记录</span>
      </div>

      <div v-for="f in paginatedDisasters" :key="f.id"
        class="mx-3 mb-2 p-3 rounded-lg border shadow-sm bg-white cursor-pointer transition hover:shadow-md hover:border-blue-300"
        :class="selected?.id === f.id ? 'ring-2 ring-blue-400 border-blue-400' : 'border-slate-200'"
        @click="emit('select', f)">

        <!-- 顶部：类型图标 + 名称 + 等级 -->
        <div class="flex items-start gap-2 mb-1.5">
          <div class="shrink-0 w-8 h-8 rounded flex items-center justify-center text-white shadow-sm" :style="{ background: typeMap[f.properties.type]?.color }">
            <i :class="typeMap[f.properties.type]?.icon" class="text-sm"></i>
          </div>
          <div class="flex-1 min-w-0">
            <div class="font-bold text-slate-700 text-sm truncate">{{ f.properties.name }}</div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-[10px] px-1.5 py-0.5 rounded text-white shrink-0" :style="{ background: levelMap[f.properties.level]?.color }">{{ levelMap[f.properties.level]?.shortLabel }} · {{ getSeverity(f.properties.level) }}</span>
              <span class="text-[10px] text-slate-500 truncate">{{ typeMap[f.properties.type]?.label }}</span>
            </div>
          </div>
        </div>

        <!-- 描述 -->
        <p class="text-[11px] text-slate-600 leading-relaxed mb-2 line-clamp-2">{{ f.properties.description }}</p>

        <!-- 关键指标 -->
        <div class="flex flex-wrap gap-1.5 mb-2">
          <div v-for="m in disasterMetric(f)" :key="m.label" class="text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">
            {{ m.label }}: <b class="text-slate-700">{{ m.value }}</b>
          </div>
        </div>

        <!-- 底部：时间 + 定位 + 快速分析 -->
        <div class="flex items-center justify-between pt-1.5 border-t border-slate-100">
          <div class="text-[10px] text-slate-500 flex items-center gap-1">
            <i class="fa-regular fa-clock"></i>
            <span>{{ relativeTime(f.properties.time) }}</span>
            <span class="opacity-60">({{ f.properties.time }})</span>
          </div>
          <div class="flex items-center gap-2">
            <button class="text-[10px] text-blue-500 hover:text-blue-700 transition" @click.stop="emit('flyTo', f.coordinates)">
              <i class="fa-solid fa-location-crosshairs mr-0.5"></i>定位
            </button>
            <button class="text-[10px] text-amber-600 hover:text-amber-800 transition font-bold" @click.stop="emit('select', f); emit('runAnalysis', 10)">
              <i class="fa-solid fa-bullseye mr-0.5"></i>分析
            </button>
          </div>
        </div>
      </div>

      <!-- 分页 -->
      <div v-if="totalPages > 1" class="flex items-center justify-center gap-2 mt-3 pb-3 mx-3">
        <button class="px-2 py-1 rounded bg-white border text-xs disabled:opacity-40 hover:bg-gray-50 transition" :disabled="currentPage === 1" @click="currentPage--">
          <i class="fa-solid fa-chevron-left mr-0.5"></i>上一页
        </button>
        <span class="text-xs text-slate-600 font-bold">第 {{ currentPage }} / {{ totalPages }} 页</span>
        <button class="px-2 py-1 rounded bg-white border text-xs disabled:opacity-40 hover:bg-gray-50 transition" :disabled="currentPage === totalPages" @click="currentPage++">
          下一页<i class="fa-solid fa-chevron-right ml-0.5"></i>
        </button>
      </div>

    <!-- ============================================================
         三、属性查询（筛选）
         ============================================================ -->
    <div class="p-3 border-b shrink-0">
      <h2 class="font-bold text-slate-700 text-sm mb-2 flex items-center"><i class="fa-solid fa-filter mr-1.5 text-slate-500"></i>属性筛选</h2>
      <div class="grid grid-cols-2 gap-2 text-xs">
        <div>
          <label class="block text-slate-500 text-[10px] mb-1">灾害类型</label>
          <select :value="props.type" @change="emit('update:type', ($event.target as HTMLSelectElement).value)" class="w-full border rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400">
            <option value="all">全部</option>
            <option value="flood">暴雨内涝</option>
            <option value="wildfire">森林火灾</option>
            <option value="earthquake">地震</option>
          </select>
        </div>
        <div>
          <label class="block text-slate-500 text-[10px] mb-1">灾害等级</label>
          <select :value="props.level" @change="emit('update:level', ($event.target as HTMLSelectElement).value)" class="w-full border rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-400">
            <option value="all">全部</option>
            <option value="1">I级（特别严重）</option>
            <option value="2">II级（严重）</option>
            <option value="3">III级（较重）</option>
            <option value="4">IV级（一般）</option>
          </select>
        </div>
      </div>
      <button v-if="props.type !== 'all' || props.level !== 'all'" class="mt-2 w-full text-[10px] text-blue-500 hover:text-blue-700 transition py-1 bg-blue-50 rounded border border-blue-200" @click="emit('update:type', 'all'); emit('update:level', 'all')">
        <i class="fa-solid fa-xmark mr-0.5"></i>清除筛选条件
      </button>
    </div>

    <!-- ============================================================
         四、影响范围分析
         ============================================================ -->
    <div class="p-3 border-b shrink-0 bg-gradient-to-br from-amber-50 to-orange-50" :class="selected ? 'ring-1 ring-amber-300' : ''">
      <h2 class="font-bold text-slate-700 text-sm mb-2 flex items-center">
        <i class="fa-solid fa-bullseye mr-1.5 text-amber-600"></i>影响范围分析
        <span v-if="selected" class="ml-auto text-[9px] text-green-600 flex items-center"><i class="fa-solid fa-circle-check mr-0.5"></i>已选择目标</span>
        <span v-else class="ml-auto text-[9px] text-slate-400">请先选择灾害事件</span>
      </h2>

      <div v-if="selected && selected.properties" class="mb-2 p-2 rounded-lg border bg-white shadow-sm">
        <div class="flex items-center gap-2 mb-1">
          <span class="px-1.5 py-0.5 rounded text-white text-[10px] shrink-0" :style="{ background: typeMap[selected.properties.type]?.color }">{{ typeMap[selected.properties.type]?.label }}</span>
          <span class="font-bold text-slate-700 truncate text-xs">{{ selected.properties.name }}</span>
        </div>
        <div class="text-slate-500 text-[10px]">📍 中心坐标: {{ selected.coordinates[0].toFixed(4) }}°E, {{ selected.coordinates[1].toFixed(4) }}°N</div>
      </div>
      <div v-else class="mb-2 p-2 rounded-lg border border-dashed border-amber-300 bg-white text-[11px] text-slate-500 text-center">
        <i class="fa-solid fa-hand-pointer mr-1 text-amber-500"></i>请在上方列表或地图上点击选择一个灾害事件
      </div>

      <div class="mb-2">
        <div class="flex items-center justify-between mb-1">
          <label class="text-[10px] text-slate-500">分析半径</label>
          <span class="text-xs font-bold text-amber-700">{{ radius }} km</span>
        </div>
        <input v-model.number="radius" type="range" min="1" max="50" class="w-full accent-amber-500">
        <div class="flex justify-between text-[9px] text-slate-400">1 km<span>25 km</span>50 km</div>
      </div>

      <div class="flex gap-1.5">
        <button class="flex-1 bg-amber-600 text-white py-2 rounded-lg hover:bg-amber-700 transition disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold shadow-md active:scale-95" :disabled="!selected" @click="emit('runAnalysis', radius)">
          <i class="fa-solid fa-calculator mr-1"></i>计算影响范围
        </button>
        <button class="px-3 py-2 bg-white text-slate-600 rounded-lg hover:bg-slate-100 transition text-xs border shadow-sm" @click="emit('clearAnalysis')">
          <i class="fa-solid fa-eraser mr-0.5"></i>清除
        </button>
      </div>

      <!-- 分析结果 —— 改进版：突出影响人口 + 设施详情 -->
      <div v-if="analysis" class="mt-3 space-y-2">
        <!-- 大数字：影响人口 -->
        <div class="p-3 bg-gradient-to-br from-red-100 to-amber-50 rounded-lg border-2 border-red-300 shadow-md">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold text-red-700 flex items-center"><i class="fa-solid fa-people-group mr-1"></i>影响人口</span>
            <span class="text-[9px] text-slate-500">半径 {{ analysis.radius }} km</span>
          </div>
          <div class="text-center py-1.5">
            <span class="text-2xl font-bold text-red-700">{{ analysis.population.toLocaleString() }}</span>
            <span class="text-[11px] text-slate-600 ml-0.5">人</span>
          </div>
        </div>

        <!-- 各类设施统计 -->
        <div class="grid grid-cols-3 gap-1.5">
          <div class="p-2 bg-red-50 rounded-lg border border-red-200 text-center">
            <i class="fa-solid fa-hospital text-red-500 text-sm"></i>
            <div class="text-base font-bold text-red-700 mt-0.5">{{ analysis.hospital }}</div>
            <div class="text-[9px] text-slate-500">医院</div>
          </div>
          <div class="p-2 bg-blue-50 rounded-lg border border-blue-200 text-center">
            <i class="fa-solid fa-school text-blue-500 text-sm"></i>
            <div class="text-base font-bold text-blue-700 mt-0.5">{{ analysis.school }}</div>
            <div class="text-[9px] text-slate-500">学校</div>
          </div>
          <div class="p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-center">
            <i class="fa-solid fa-house-chimney text-emerald-500 text-sm"></i>
            <div class="text-base font-bold text-emerald-700 mt-0.5">{{ analysis.residential }}</div>
            <div class="text-[9px] text-slate-500">居民区</div>
          </div>
        </div>

        <div class="pt-2 border-t text-center text-xs bg-gradient-to-r from-amber-50 to-orange-50 rounded-md py-1.5">
          <span class="text-slate-600">影响范围内设施共</span>
          <b class="text-amber-700 text-base mx-0.5">{{ analysis.total }}</b>
          <span class="text-slate-600">处</span>
        </div>

        <!-- 受影响设施名称列表（新格式：包含名称、类型和距离） -->
        <div v-if="analysis.details && analysis.details.length > 0" class="text-[10px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200">
          <div class="font-bold text-slate-500 mb-1"><i class="fa-solid fa-list-ul mr-1"></i>受影响设施（{{ analysis.details.length }}项）：</div>
          <div class="text-slate-700 leading-relaxed space-y-0.5">
            <div v-for="(d, i) in analysis.details" :key="i" class="flex items-start">
              <span class="mr-1">·</span>
              <span>
                <b>{{ d.name }}</b>
                <span class="text-slate-500">
                  <span v-if="d.type === 'hospital'">(医院)</span>
                  <span v-else-if="d.type === 'school'">(学校)</span>
                  <span v-else>(居民区)</span>
                  <span class="text-slate-400"> · 距中心 {{ d.distance }} km</span>
                </span>
              </span>
            </div>
          </div>
        </div>

        <!-- 无受影响设施时的提示 -->
        <div v-else class="text-[10px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200 text-center">
          <i class="fa-solid fa-circle-info mr-1 text-slate-400"></i>
          <span v-if="analysis.hasFacilities">半径 {{ analysis.radius }} km 内无相关设施，可增大分析半径查看更多结果</span>
          <span v-else>暂无设施数据可供分析</span>
        </div>

        <!-- 针对不同灾害类型的差异化提示 -->
        <div v-if="selected && selected.properties" class="text-[11px] text-slate-700 bg-amber-100/70 p-2 rounded-lg border border-amber-200 leading-relaxed">
          <i class="fa-solid fa-lightbulb mr-1 text-amber-600"></i>
          <span v-if="selected.properties.type === 'flood'">内涝影响。低洼区域居民需紧急疏散，重点关注{{ analysis.hospital }}处医院、{{ analysis.school }}处学校和{{ analysis.residential }}处居民区的安全；</span>
          <span v-else-if="selected.properties.type === 'earthquake'">地震影响。建筑可能造成人员伤亡，{{ analysis.residential }}处居民区和{{ analysis.school }}处学校是重点救援区域；</span>
          <span v-else-if="selected.properties.type === 'wildfire'">火灾影响。{{ analysis.residential }}处居民区可能需要疏散，请关注火势蔓延方向；</span>
          <span v-else>受影响区域。请关注该区域设施的安全状况；</span>
        </div>
      </div>
    </div>

    <!-- ============================================================
         五、图层控制 & 底图切换
         ============================================================ -->
    <div class="p-3 border-b shrink-0">
      <h2 class="font-bold text-slate-700 text-sm mb-2 flex items-center"><i class="fa-solid fa-layer-group mr-1.5 text-slate-500"></i>图层控制</h2>
      <div class="grid grid-cols-2 gap-1.5 text-xs">
        <label class="flex items-center gap-1.5 p-1.5 rounded border hover:bg-blue-50 transition cursor-pointer" :class="layerVisible.flood ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200'">
          <input type="checkbox" v-model="layerVisible.flood" class="accent-blue-600" @change="emit('toggleLayer', 'flood', layerVisible.flood)">
          <i class="fa-solid fa-water text-blue-500 text-xs"></i>
          <span class="text-slate-700">内涝点</span>
        </label>
        <label class="flex items-center gap-1.5 p-1.5 rounded border hover:bg-red-50 transition cursor-pointer" :class="layerVisible.earthquake ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'">
          <input type="checkbox" v-model="layerVisible.earthquake" class="accent-red-600" @change="emit('toggleLayer', 'earthquake', layerVisible.earthquake)">
          <i class="fa-solid fa-house-crack text-red-500 text-xs"></i>
          <span class="text-slate-700">地震点</span>
        </label>
        <label class="flex items-center gap-1.5 p-1.5 rounded border hover:bg-orange-50 transition cursor-pointer" :class="layerVisible.wildfire ? 'bg-orange-50 border-orange-200' : 'bg-white border-slate-200'">
          <input type="checkbox" v-model="layerVisible.wildfire" class="accent-orange-600" @change="emit('toggleLayer', 'wildfire', layerVisible.wildfire)">
          <i class="fa-solid fa-fire text-orange-500 text-xs"></i>
          <span class="text-slate-700">火灾点</span>
        </label>
        <label class="flex items-center gap-1.5 p-1.5 rounded border hover:bg-slate-50 transition cursor-pointer" :class="layerVisible.facility ? 'bg-slate-100 border-slate-300' : 'bg-white border-slate-200'">
          <input type="checkbox" v-model="layerVisible.facility" class="accent-slate-600" @change="emit('toggleLayer', 'facility', layerVisible.facility)">
          <i class="fa-solid fa-building text-slate-500 text-xs"></i>
          <span class="text-slate-700">设施</span>
        </label>
        <label class="col-span-2 flex items-center gap-1.5 p-1.5 rounded border hover:bg-purple-50 transition cursor-pointer" :class="layerVisible.heatmap ? 'bg-purple-50 border-purple-200' : 'bg-white border-slate-200'">
          <input type="checkbox" v-model="layerVisible.heatmap" class="accent-purple-600" @change="emit('toggleLayer', 'heatmap', layerVisible.heatmap)">
          <i class="fa-solid fa-temperature-half text-purple-500 text-xs"></i>
          <span class="text-slate-700">热力图</span>
          <span class="text-[9px] text-slate-400 ml-auto">（聚合展示）</span>
        </label>
      </div>
    </div>

    <div class="p-3 border-b shrink-0">
      <h2 class="font-bold text-slate-700 text-sm mb-2 flex items-center"><i class="fa-solid fa-map mr-1.5 text-slate-500"></i>底图切换</h2>
      <div class="grid grid-cols-3 gap-1.5 text-[11px]">
        <button v-for="(m, i) in [
            { name: '高德标准', icon: 'fa-map', color: 'text-blue-500' },
            { name: '高德卫星', icon: 'fa-satellite', color: 'text-green-600' },
            { name: '高德路网', icon: 'fa-road', color: 'text-slate-600' }
        ]" :key="i" class="px-1.5 py-2 rounded border transition" :class="basemapIndex === i ? 'bg-blue-50 border-blue-300 text-blue-700 font-bold' : 'bg-white hover:bg-gray-50 border-slate-200'" @click="switchBase(i)">
          <i :class="['fa-solid', m.icon, m.color]" class="mr-1"></i>{{ m.name }}
        </button>
      </div>
    </div>

    <!-- ============================================================
         六、地理信息查询 （折叠式，放在最后）
         ============================================================ -->
    <div class="p-3 border-b shrink-0">
      <h2 class="font-bold text-slate-700 text-sm mb-2 flex items-center"><i class="fa-solid fa-location-dot mr-1.5 text-slate-500"></i>地理信息查询</h2>
      <div class="space-y-1.5 text-xs">
        <button v-if="activeAmapPanel !== 'poi'" class="w-full px-2 py-1.5 rounded border hover:bg-blue-50 transition text-left flex items-center" @click="activeAmapPanel = 'poi'">
          <i class="fa-solid fa-search mr-2 text-blue-500"></i>POI 兴趣点搜索
        </button>
        <div v-else class="p-2 bg-blue-50 rounded border border-blue-200">
          <div class="flex justify-between items-center mb-2">
            <span class="font-bold text-blue-700 text-xs"><i class="fa-solid fa-map-location-dot mr-1"></i>POI 搜索</span>
            <button class="text-[10px] text-slate-500 hover:text-red-500" @click="activeAmapPanel = 'none'">收起</button>
          </div>
          <div class="space-y-1.5">
            <input v-model="poiKeyword" type="text" placeholder="如: 医院、学校..." class="w-full border rounded px-2 py-1 text-xs" @keyup.enter="handleSearchPOI">
            <div class="flex gap-1">
              <input v-model="poiCity" type="text" placeholder="城市" class="flex-1 border rounded px-2 py-1 text-xs">
              <button class="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 whitespace-nowrap" @click="handleSearchPOI">搜索</button>
            </div>
            <div v-if="poiService.results.value.length > 0" class="max-h-40 overflow-y-auto space-y-1 mt-1.5">
              <div v-for="(p, idx) in poiService.results.value.slice(0, 5)" :key="p.id" class="p-1.5 bg-white rounded border text-[10px] cursor-pointer hover:bg-blue-100 transition" @click="emit('flyTo', p.location)">
                <div class="font-bold text-slate-700 truncate">{{ idx + 1 }}. {{ p.name }}</div>
                <div class="text-slate-500 text-[9px] truncate mt-0.5">{{ p.address || '-' }}</div>
                <div class="flex gap-1 mt-1">
                  <button class="text-[9px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded hover:bg-green-200 transition" @click.stop="setAsStart(p)"><i class="fa-solid fa-flag-checkered mr-0.5"></i>起点</button>
                  <button class="text-[9px] px-1.5 py-0.5 bg-red-100 text-red-700 rounded hover:bg-red-200 transition" @click.stop="setAsEnd(p)"><i class="fa-solid fa-flag mr-0.5"></i>终点</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <button v-if="activeAmapPanel !== 'route'" class="w-full px-2 py-1.5 rounded border hover:bg-green-50 transition text-left flex items-center" @click="activeAmapPanel = 'route'">
          <i class="fa-solid fa-route mr-2 text-green-500"></i>路径规划
        </button>
        <div v-else class="p-2 bg-green-50 rounded border border-green-200">
          <div class="flex justify-between items-center mb-2">
            <span class="font-bold text-green-700 text-xs"><i class="fa-solid fa-route mr-1"></i>路径规划</span>
            <button class="text-[10px] text-slate-500 hover:text-red-500" @click="activeAmapPanel = 'none'">收起</button>
          </div>
          <div class="space-y-1.5">
            <input v-model="routeStart" type="text" placeholder="起点" class="w-full border rounded px-2 py-1 text-xs">
            <input v-model="routeEnd" type="text" placeholder="终点" class="w-full border rounded px-2 py-1 text-xs">
            <div class="flex gap-1">
              <button v-for="m in ['driving', 'walking', 'riding']" :key="m" class="flex-1 px-1 py-1 rounded border text-[10px] transition" :class="routeMode === m ? 'bg-green-600 text-white border-green-700 font-bold' : 'bg-white'" @click="routeMode = m as any">
                <i :class="m === 'driving' ? 'fa-solid fa-car' : m === 'walking' ? 'fa-solid fa-person-walking' : 'fa-solid fa-bicycle'" class="mr-0.5"></i>{{ m === 'driving' ? '驾车' : m === 'walking' ? '步行' : '骑行' }}
              </button>
            </div>
            <button class="w-full px-3 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700 transition font-bold" @click="handleRoutePlan">
              <i class="fa-solid fa-location-arrow mr-1"></i>规划路线
            </button>
            <div v-if="routeService.route.value" class="p-1.5 bg-white rounded border text-[10px]">
              <div class="font-bold text-green-700 mb-0.5">{{ formatDistance(routeService.route.value.distance) }} · {{ formatDuration(routeService.route.value.duration) }}</div>
              <div class="text-slate-500 text-[9px]">路线已在地图上绘制</div>
            </div>
            <div v-if="routeService.error.value" class="text-[10px] text-red-500 p-1.5 bg-red-50 rounded border border-red-200">
              <i class="fa-solid fa-triangle-exclamation mr-0.5"></i>{{ routeService.error.value }}
            </div>
          </div>
        </div>

        <button v-if="activeAmapPanel !== 'weather'" class="w-full px-2 py-1.5 rounded border hover:bg-orange-50 transition text-left flex items-center" @click="activeAmapPanel = 'weather'">
          <i class="fa-solid fa-cloud-sun mr-2 text-orange-500"></i>天气查询
        </button>
        <div v-else class="p-2 bg-orange-50 rounded border border-orange-200">
          <div class="flex justify-between items-center mb-2">
            <span class="font-bold text-orange-700 text-xs"><i class="fa-solid fa-cloud-sun mr-1"></i>天气查询</span>
            <button class="text-[10px] text-slate-500 hover:text-red-500" @click="activeAmapPanel = 'none'">收起</button>
          </div>
          <div class="space-y-1.5">
            <div class="flex gap-1">
              <input v-model="weatherCity" type="text" placeholder="城市名" class="flex-1 border rounded px-2 py-1 text-xs" @keyup.enter="handleWeatherQuery">
              <button class="px-3 py-1 bg-orange-500 text-white rounded text-xs hover:bg-orange-600 whitespace-nowrap font-bold" @click="handleWeatherQuery">查询</button>
            </div>
            <div class="flex flex-wrap gap-1">
              <button v-for="c in ['成都', '北京', '上海', '广州']" :key="c" class="text-[9px] px-1.5 py-0.5 bg-white rounded border transition" :class="weatherCity === c ? 'bg-orange-100 border-orange-300 text-orange-700 font-bold' : 'hover:bg-orange-50'" @click="weatherCity = c; handleWeatherQuery()">{{ c }}</button>
            </div>
            <div v-if="weatherService.realtime.value" class="p-2 bg-white rounded border text-center">
              <i :class="'fa-solid ' + weatherIcon(weatherService.realtime.value.weather)" class="text-xl text-orange-500"></i>
              <div class="text-lg font-bold text-orange-600">{{ weatherService.realtime.value.temperature }}°C</div>
              <div class="text-[10px] text-slate-500">{{ weatherService.realtime.value.city }} · {{ weatherService.realtime.value.weather }}</div>
              <div class="text-[9px] text-slate-400 mt-1">{{ weatherService.realtime.value.windDirection }}风 · 湿度{{ weatherService.realtime.value.humidity }}%</div>
            </div>
          </div>
        </div>

        <button class="w-full px-2 py-1 bg-slate-100 text-slate-600 rounded border hover:bg-slate-200 transition text-[11px] mt-1" @click="handleClearSearch">
          <i class="fa-solid fa-eraser mr-1"></i>清除搜索标记
        </button>
      </div>
    </div>
    </div>

  </aside>
</template>
