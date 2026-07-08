import { ref } from 'vue'

const AMAP_KEY = 'c2023a9da182ddbaf1b30e386877f15a'

// POI 兴趣点
export interface AmapPOI {
  id: string
  name: string
  type: string
  typeCode?: string
  address: string
  location: number[] // [lon, lat]
  tel?: string
  distance?: number
  district?: string
  pname?: string
  cityname?: string
}

// 路径规划结果
export interface AmapRoute {
  distance: number // 米
  duration: number // 秒
  tolls?: number
  path: number[][] // [[lon, lat], ...]
  steps?: Array<{ instruction: string; distance: number; time: number }>
}

// 天气信息
export interface AmapWeather {
  province: string
  city: string
  adcode: string
  weather: string
  temperature: string
  windDirection: string
  windPower: string
  humidity: string
  reportTime: string
}

// 天气预报
export interface AmapForecast {
  date: string
  week: string
  dayWeather: string
  nightWeather: string
  dayTemp: string
  nightTemp: string
  dayWind: string
  nightWind: string
  dayPower: string
  nightPower: string
}

// 等待 AMap 全局对象可用（最多等待 10 秒）
function waitAMap(): Promise<any> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null)
    
    let attempts = 0
    const MAX_ATTEMPTS = 50
    const INTERVAL = 200
    
    const check = () => {
      const AMap = (window as any).AMap
      if (AMap) return resolve(AMap)
      if (attempts >= MAX_ATTEMPTS) return resolve(null)
      attempts++
      setTimeout(check, INTERVAL)
    }
    check()
  })
}

// POI 搜索
export function useAmapPOI() {
  const results = ref<AmapPOI[]>([])
  const suggestions = ref<AmapPOI[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function search(keyword: string, city: string = '成都') {
    const AMap = await waitAMap()
    if (!AMap) { error.value = '高德地图 JSAPI 加载失败，请检查网络连接'; return [] }
    loading.value = true
    error.value = null
    return new Promise<AmapPOI[]>((resolve) => {
      try {
        const ps = new AMap.PlaceSearch({
          pageSize: 20,
          pageIndex: 1,
          city,
          extensions: 'base'
        })
        ps.search(keyword, (status: string, result: any) => {
          loading.value = false
          if (status === 'complete' && result?.poiList?.pois) {
            const list = result.poiList.pois.map((p: any) => ({
              id: p.id,
              name: p.name,
              type: p.type || '',
              typeCode: p.typecode || '',
              address: p.address || '',
              tel: p.tel,
              distance: p.distance,
              location: p.location ? [p.location.lng, p.location.lat] : [0, 0],
              district: p.district || '',
              pname: p.pname || '',
              cityname: p.cityname || ''
            }))
            results.value = list
            resolve(list)
          } else if (status === 'no_data') {
            results.value = []
            error.value = null
            resolve([])
          } else {
            results.value = []
            const info = typeof result === 'string' ? result : (result?.info || result?.message || status || '')
            error.value = info ? `搜索失败 (${info})` : '搜索失败'
            if (typeof console !== 'undefined') {
              console.warn('[AMap POI] status=', status, 'result=', result)
            }
            resolve([])
          }
        })
      } catch (e: any) {
        loading.value = false
        error.value = e.message
        resolve([])
      }
    })
  }

  async function searchNearby(keyword: string, center: number[], radius: number = 5000) {
    const AMap = await waitAMap()
    if (!AMap) { error.value = '高德地图 JSAPI 加载失败，请检查网络连接'; return [] }
    loading.value = true
    return new Promise<AmapPOI[]>((resolve) => {
      try {
        const ps = new AMap.PlaceSearch({ pageSize: 25, pageIndex: 1, extensions: 'base' })
        const lnglat = new AMap.LngLat(center[0], center[1])
        ps.searchNearBy(keyword, lnglat, radius, (status: string, result: any) => {
          loading.value = false
          if (status === 'complete' && result?.poiList?.pois) {
            const list = result.poiList.pois.map((p: any) => ({
              id: p.id,
              name: p.name,
              type: p.type || '',
              address: p.address || '',
              tel: p.tel,
              distance: p.distance,
              location: p.location ? [p.location.lng, p.location.lat] : [0, 0]
            }))
            results.value = list
            resolve(list)
          } else if (status === 'no_data') {
            results.value = []
            resolve([])
          } else {
            results.value = []
            error.value = typeof result === 'string' ? result : (result?.info || status || '')
            if (typeof console !== 'undefined') {
              console.warn('[AMap Nearby] status=', status, 'result=', result)
            }
            resolve([])
          }
        })
      } catch (e: any) {
        loading.value = false
        error.value = e.message
        resolve([])
      }
    })
  }

  async function autoComplete(keyword: string, city: string = '成都') {
    if (!keyword) { suggestions.value = []; return [] }
    const AMap = await waitAMap()
    if (!AMap) { error.value = '高德地图 JSAPI 加载失败，请检查网络连接'; return [] }
    return new Promise<AmapPOI[]>((resolve) => {
      try {
        const auto = new AMap.AutoComplete({ city })
        auto.search(keyword, (status: string, result: any) => {
          if (status === 'complete' && result?.tips) {
            const list = (result.tips || [])
              .filter((t: any) => t.location)
              .map((t: any) => ({
                id: t.id || Math.random().toString(36).slice(2),
                name: t.name,
                type: t.district || '',
                address: t.address || '',
                location: t.location ? [t.location.lng, t.location.lat] : [0, 0]
              }))
            suggestions.value = list
            resolve(list)
          } else {
            suggestions.value = []
            resolve([])
          }
        })
      } catch {
        resolve([])
      }
    })
  }

  return { search, searchNearby, autoComplete, results, suggestions, loading, error }
}

// 地理编码/逆地理编码
export function useAmapGeocoder() {
  async function geocode(address: string, city: string = '成都'): Promise<{ location: number[]; formattedAddress?: string } | null> {
    const AMap = await waitAMap()
    if (!AMap) { console.error('高德地图 JSAPI 加载失败，请检查网络连接'); return null }
    return new Promise((resolve) => {
      try {
        const geocoder = new AMap.Geocoder({ city })
        geocoder.getLocation(address, (status: string, result: any) => {
          if (status === 'complete' && result.geocodes && result.geocodes.length) {
            const g = result.geocodes[0]
            resolve({
              location: [g.location.lng, g.location.lat],
              formattedAddress: g.formattedAddress
            })
          } else {
            resolve(null)
          }
        })
      } catch {
        resolve(null)
      }
    })
  }

  async function reverseGeocode(lon: number, lat: number): Promise<string | null> {
    const AMap = await waitAMap()
    if (!AMap) { console.error('高德地图 JSAPI 加载失败，请检查网络连接'); return null }
    return new Promise((resolve) => {
      try {
        const geocoder = new AMap.Geocoder({})
        const lnglat = new AMap.LngLat(lon, lat)
        geocoder.getAddress(lnglat, (status: string, result: any) => {
          if (status === 'complete' && result.regeocode) {
            resolve(result.regeocode.formattedAddress)
          } else {
            resolve(null)
          }
        })
      } catch {
        resolve(null)
      }
    })
  }

  return { geocode, reverseGeocode }
}

// 路径规划
export function useAmapRoute() {
  const route = ref<AmapRoute | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function plan(start: number[], end: number[], mode: 'driving' | 'walking' | 'riding' = 'driving') {
    const AMap = await waitAMap()
    if (!AMap) { error.value = '高德地图 JSAPI 加载失败，请检查网络连接'; return null }
    loading.value = true
    error.value = null
    return new Promise<AmapRoute | null>((resolve) => {
      try {
        const Plugin = mode === 'driving' ? AMap.Driving : mode === 'walking' ? AMap.Walking : AMap.Riding
        const policy = mode === 'driving' ? (AMap.DrivingPolicy?.LEAST_TIME || 0) : undefined
        const dr = policy !== undefined ? new Plugin({ policy }) : new Plugin()
        const startP = new AMap.LngLat(start[0], start[1])
        const endP = new AMap.LngLat(end[0], end[1])
        dr.search(startP, endP, (status: string, result: any) => {
          loading.value = false
          if (status === 'complete' && result?.routes && result.routes.length) {
            const r = result.routes[0]
            const path: number[][] = []
            const steps: Array<{ instruction: string; distance: number; time: number }> = []
            if (r.steps) {
              for (const step of r.steps) {
                if (step.path) {
                  for (const p of step.path) {
                    path.push([p.lng, p.lat])
                  }
                }
                steps.push({
                  instruction: step.instruction || step.road || '',
                  distance: step.distance || 0,
                  time: step.time || 0
                })
              }
            }
            const routeData: AmapRoute = {
              distance: r.distance || 0,
              duration: r.time || 0,
              tolls: r.tolls,
              path,
              steps
            }
            route.value = routeData
            resolve(routeData)
          } else if (status === 'no_data') {
            route.value = null
            error.value = '未找到可行路线'
            resolve(null)
          } else {
            route.value = null
            const info = typeof result === 'string' ? result : (result?.info || status || '')
            error.value = info ? `规划失败 (${info})` : '规划失败'
            if (typeof console !== 'undefined') {
              console.warn('[AMap Route] status=', status, 'result=', result)
            }
            resolve(null)
          }
        })
      } catch (e: any) {
        loading.value = false
        error.value = e.message
        resolve(null)
      }
    })
  }

  function clear() {
    route.value = null
    error.value = null
  }

  return { plan, clear, route, loading, error }
}

// 天气查询（使用 AMap.Weather JSAPI 插件，避免 REST API 跨域问题）
export function useAmapWeather() {
  const realtime = ref<AmapWeather | null>(null)
  const forecasts = ref<AmapForecast[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function query(city: string = '成都') {
    const AMap = await waitAMap()
    if (!AMap) { error.value = '高德地图 JSAPI 加载失败，请检查网络连接'; return null }
    loading.value = true
    error.value = null
    realtime.value = null
    forecasts.value = []

    try {
      // 使用 AMap.Weather 插件 - getLive 获取实时天气
      await new Promise<void>((resolve) => {
        try {
          const weather = new AMap.Weather()
          weather.getLive(city, (err: any, data: any) => {
            if (!err && data) {
              realtime.value = {
                province: data.province || '',
                city: data.city || city,
                adcode: data.adcode || '',
                weather: data.weather || '',
                temperature: data.temperature || '',
                windDirection: data.windDirection || '',
                windPower: data.windPower || '',
                humidity: data.humidity || '',
                reportTime: data.reportTime || data.time || ''
              }
            } else {
              // 实时天气失败不阻断预报，记录错误但不设 error.value
              if (typeof console !== 'undefined') {
                console.warn('[AMap Weather Live]', err)
              }
            }
            resolve()
          })
        } catch (e: any) {
          if (typeof console !== 'undefined') {
            console.warn('[AMap Weather Live] catch:', e)
          }
          resolve()
        }
      })

      // 获取未来 4 天预报
      await new Promise<void>((resolve) => {
        try {
          const weather = new AMap.Weather()
          weather.getForecast(city, (err: any, data: any) => {
            if (!err && data?.forecasts?.length) {
              forecasts.value = data.forecasts.map((f: any) => ({
                date: f.date,
                week: f.week,
                dayWeather: f.dayWeather,
                nightWeather: f.nightWeather,
                dayTemp: f.dayTemp,
                nightTemp: f.nightTemp,
                dayWind: f.dayWind,
                nightWind: f.nightWind,
                dayPower: f.dayPower,
                nightPower: f.nightPower
              }))
            } else {
              if (typeof console !== 'undefined') {
                console.warn('[AMap Weather Forecast]', err)
              }
            }
            resolve()
          })
        } catch (e: any) {
          if (typeof console !== 'undefined') {
            console.warn('[AMap Weather Forecast] catch:', e)
          }
          resolve()
        }
      })

      if (!realtime.value && forecasts.value.length === 0) {
        error.value = '未查询到该城市的天气数据，请检查城市名称'
      }
      return { realtime: realtime.value, forecasts: forecasts.value }
    } catch (e: any) {
      error.value = e.message || '天气查询失败'
      return null
    } finally {
      loading.value = false
    }
  }

  return { query, realtime, forecasts, loading, error }
}

// 高德底图 XYZ 图层 URL（在 OpenLayers 中使用）
export const AMAP_TILE_URLS = {
  standard: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
  satellite: 'https://webst0{1-4}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
  roadnet: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}',
  dark: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}'
}
