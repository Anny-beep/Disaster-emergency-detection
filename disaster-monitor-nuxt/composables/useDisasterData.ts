/**
 * 灾害/设施数据 composable
 * - /api/disasters   → 地震 + 内涝 + 林火
 * - /api/facilities  → 真实 POI 设施
 *
 * 模块级单例：所有组件共享同一份 reactive 状态
 */
import { ref, computed } from 'vue'
import type { DisasterProperties, FacilityProperties, DisasterApiResponse, FacilityApiResponse } from '~/composables/disaster'

export interface DisasterFeature {
  id: string
  properties: DisasterProperties
  coordinates: number[]
}

export interface FacilityFeature {
  id: string
  properties: FacilityProperties
  coordinates: number[]
}

const allDisasters = ref<DisasterFeature[]>([])
const allFacilities = ref<FacilityFeature[]>([])
const filterType = ref<'all' | 'flood' | 'wildfire' | 'earthquake'>('all')
const filterLevel = ref<'all' | '1' | '2' | '3' | '4'>('all')
const selectedDisaster = ref<DisasterFeature | null>(null)
const updatedAt = ref<string>('')
const sources = ref<string[]>([])
const isLoading = ref<boolean>(false)
const error = ref<string>('')
let firstLoadStarted = false

async function refresh() {
  isLoading.value = true
  error.value = ''
  try {
    const [disasterResult, facilityResult] = await Promise.allSettled([
      $fetch<DisasterApiResponse>('/api/disasters', { timeout: 15000 }),
      $fetch<FacilityApiResponse>('/api/facilities', { timeout: 15000 })
    ])

    if (disasterResult.status === 'fulfilled' && disasterResult.value) {
      const d = disasterResult.value
      allDisasters.value = (d.features ?? []).map((x) => ({
        id: x.id,
        coordinates: x.coordinates,
        properties: x.properties
      }))
      if (d.updatedAt) updatedAt.value = d.updatedAt
      if (Array.isArray(d.sources) && d.sources.length) {
        sources.value = d.sources
      }
    }

    if (facilityResult.status === 'fulfilled' && facilityResult.value) {
      const f = facilityResult.value
      allFacilities.value = (f.features ?? []).map((x) => ({
        id: x.id,
        coordinates: x.coordinates,
        properties: x.properties
      }))
      if (!updatedAt.value && f.updatedAt) updatedAt.value = f.updatedAt
      if (f.source) {
        if (!sources.value.includes(f.source)) {
          sources.value.push(f.source)
        }
      }
    }

    // 两个 API 都失败才记录错误
    if (disasterResult.status === 'rejected' && facilityResult.status === 'rejected') {
      error.value = '数据加载失败，请稍后重试'
    }
  } catch (err: any) {
    error.value = err?.message || '数据加载失败'
  } finally {
    isLoading.value = false
  }
}

const filteredDisasters = computed(() => {
  return allDisasters.value.filter((x) => {
    if (filterType.value !== 'all' && x.properties?.type !== filterType.value) return false
    if (filterLevel.value !== 'all' && String(x.properties?.level) !== filterLevel.value) return false
    return true
  })
})

const stats = computed(() => {
  const s = { flood: 0, wildfire: 0, earthquake: 0 }
  for (const f of filteredDisasters.value) {
    const t: string | undefined = f.properties?.type || ''
    if (t === 'flood' || t === 'wildfire' || t === 'earthquake') s[t]++
  }
  return s
})

function selectDisaster(f: DisasterFeature | null) {
  selectedDisaster.value = f
}

// 首次加载（客户端执行一次）
if (typeof window !== 'undefined') {
  if (!firstLoadStarted) {
    firstLoadStarted = true
    refresh()
  }
}

export function useDisasterData() {
  return {
    allDisasters,
    allFacilities,
    filterType,
    filterLevel,
    selectedDisaster,
    filteredDisasters,
    stats,
    updatedAt,
    sources,
    isLoading,
    error,
    selectDisaster,
    refresh
  }
}
