/**
 * 灾害数据实时聚合 API —— GET /api/disasters
 *
 * 数据源：
 *   1. USGS 全球地震 GeoJSON feed (过去24h) —— 过滤中国范围内事件
 *   2. Open-Meteo 开放气象 (CC-BY 4.0) —— 基于降雨/高温衍生内涝/林火事件
 *
 * 在 Nuxt Server 环境运行，避开浏览器 CORS 限制。
 */

// —— 工具函数（内联以避免 Nitro 跨目录解析问题）——
function magnitudeToLevel(mag: number): number {
  if (mag >= 5.5) return 1
  if (mag >= 4.5) return 2
  if (mag >= 3.5) return 3
  return 4
}
function rainfallToLevel(mm: number): number {
  if (mm >= 250) return 1
  if (mm >= 100) return 2
  if (mm >= 50) return 3
  return 4
}
function burnAreaToLevel(ha: number): number {
  if (ha >= 100) return 1
  if (ha >= 50) return 2
  if (ha >= 20) return 3
  return 4
}

const CHINA_BBOX = { minLon: 70, maxLon: 140, minLat: 15, maxLat: 55 }

// 关注城市列表，用于天气 API 衍生内涝/林火事件
const MONITOR_CITIES: Array<{ name: string; lon: number; lat: number; region: string }> = [
  { name: '成都', lon: 104.066, lat: 30.67, region: '四川' },
  { name: '北京', lon: 116.407, lat: 39.904, region: '北京' },
  { name: '上海', lon: 121.473, lat: 31.230, region: '上海' },
  { name: '广州', lon: 113.264, lat: 23.129, region: '广东' },
  { name: '武汉', lon: 114.305, lat: 30.593, region: '湖北' },
  { name: '重庆', lon: 106.551, lat: 29.563, region: '重庆' },
  { name: '西安', lon: 108.939, lat: 34.341, region: '陕西' },
  { name: '昆明', lon: 102.833, lat: 24.880, region: '云南' },
  { name: '哈尔滨', lon: 126.642, lat: 45.756, region: '黑龙江' },
  { name: '杭州', lon: 120.155, lat: 30.274, region: '浙江' },
  { name: '南京', lon: 118.796, lat: 32.060, region: '江苏' },
  { name: '郑州', lon: 113.625, lat: 34.746, region: '河南' },
  { name: '南昌', lon: 115.892, lat: 28.682, region: '江西' },
  { name: '福州', lon: 119.296, lat: 26.074, region: '福建' },
  { name: '沈阳', lon: 123.432, lat: 41.805, region: '辽宁' },
  { name: '海口', lon: 110.199, lat: 20.044, region: '海南' },
  { name: '三亚', lon: 109.511, lat: 18.252, region: '海南' },
  { name: '青岛', lon: 120.382, lat: 36.067, region: '山东' },
  { name: '乌鲁木齐', lon: 87.616, lat: 43.825, region: '新疆' },
  { name: '拉萨', lon: 91.140, lat: 29.645, region: '西藏' }
]

type DisasterFeature = {
  id: string
  properties: any
  coordinates: number[]
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const useMockFallback = (config.public?.useMockFallback ?? '1') === '1'

  const now = new Date().toISOString()
  const sources: string[] = []
  const features: DisasterFeature[] = []

  // ========== 1) 地震：USGS 全球地震 GeoJSON (过去24h) ==========
  try {
    const url = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'
    const data = await $fetch<any>(url, { timeout: 8000 })
    sources.push('USGS 全球地震 2.5+ (过去24h)')

    const quakeFeatures = (data?.features ?? [])
      .map((f: any) => {
        const [lon, lat, depth] = f.geometry?.coordinates ?? [0, 0, 0]
        const mag = Number(f.properties?.mag ?? 0)
        const timeMs = Number(f.properties?.time ?? Date.now())
        if (
          lon < CHINA_BBOX.minLon || lon > CHINA_BBOX.maxLon ||
          lat < CHINA_BBOX.minLat || lat > CHINA_BBOX.maxLat ||
          mag < 2.5
        ) return null
        const place = f.properties?.place || `${lat.toFixed(2)}, ${lon.toFixed(2)}`
        const level = magnitudeToLevel(mag)
        const timeStr = new Date(timeMs).toISOString().replace('T', ' ').slice(0, 16)
        return {
          id: `eq-${f.id || `usgs-${timeMs}`}`,
          coordinates: [Number(lon.toFixed(4)), Number(lat.toFixed(4))],
          properties: {
            type: 'earthquake' as const,
            name: `${place} M${mag.toFixed(1)} 地震`,
            level,
            time: timeStr,
            description: `USGS 报告 ${place} 发生 M${mag.toFixed(1)} 地震，震源深度约 ${Math.abs(depth) || 10} km。参考烈度已根据震级自动分级。`,
            magnitude: Number(mag.toFixed(1)),
            focal_depth: Number((Math.abs(depth) || 10).toFixed(0)),
            region: place,
            source: 'USGS Earthquake Hazards Program',
            sourceUrl: f.properties?.url || 'https://earthquake.usgs.gov/',
            updatedAt: now,
            isReal: true
          }
        }
      })
      .filter(Boolean) as DisasterFeature[]
    features.push(...quakeFeatures)
  } catch (err: any) {
    console.warn('[api/disasters] USGS 拉取失败:', err?.message || err)
  }

  // ========== 2) Open-Meteo 气象数据 —— 派生内涝/林火事件 ==========
  try {
    const lons = MONITOR_CITIES.map(c => c.lon).join(',')
    const lats = MONITOR_CITIES.map(c => c.lat).join(',')
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,wind_direction_10m&hourly=precipitation&forecast_days=1&timezone=Asia%2FShanghai`
    const data: any = await $fetch(url, { timeout: 8000 })
    sources.push('Open-Meteo 开放气象 (CC-BY 4.0)')

    const results: any[] = Array.isArray(data) ? data : [data]
    for (let i = 0; i < Math.min(results.length, MONITOR_CITIES.length); i++) {
      const r = results[i]
      const city = MONITOR_CITIES[i]
      if (!r?.current) continue
      const temp = Number(r.current.temperature_2m || 0)
      const code = Number(r.current.weather_code || 0)
      const humidity = Number(r.current.relative_humidity_2m || 0)
      const windSpeed = Number(r.current.wind_speed_10m || 0)
      const windDeg = Number(r.current.wind_direction_10m || 0)
      const precList: number[] = Array.isArray(r.hourly?.precipitation) ? r.hourly.precipitation.map(Number) : []
      const precip24h = precList.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0)
      const windDir = windDegToDir(windDeg)

      const heavyRainCodes = [51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]
      const isHeavyRain = heavyRainCodes.includes(code) || precip24h >= 30
      if (isHeavyRain) {
        const waterDepth = Math.max(0.2, Math.min(3, precip24h / 60))
        const level = rainfallToLevel(precip24h)
        features.push({
          id: `flood-${city.name}-${now.slice(0, 10)}`,
          coordinates: [Number(city.lon.toFixed(4)), Number(city.lat.toFixed(4))],
          properties: {
            type: 'flood',
            name: `${city.region}${city.name} 暴雨内涝`,
            level,
            time: now.replace('T', ' ').slice(0, 16),
            description: `基于 Open-Meteo 实时气象：${city.name} 24h 累计降雨 ${precip24h.toFixed(1)} mm，达内涝风险阈值，低洼路段可能积水。`,
            water_depth: Number(waterDepth.toFixed(2)),
            region: `${city.region}${city.name}`,
            source: 'Open-Meteo 开放气象 (CC-BY 4.0)',
            sourceUrl: 'https://open-meteo.com/',
            updatedAt: now,
            isReal: true
          }
        })
      }

      // 林火风险：高温(≥32℃) + 低湿度(≤40%) + 大风(≥15km/h)
      if (temp >= 32 && humidity <= 40 && windSpeed >= 15) {
        const burnArea = Math.round(30 + (temp - 32) * 10 + Math.max(0, 40 - humidity) * 2)
        const level = burnAreaToLevel(burnArea)
        features.push({
          id: `fire-${city.name}-${now.slice(0, 10)}`,
          coordinates: [Number(city.lon.toFixed(4)), Number(city.lat.toFixed(4))],
          properties: {
            type: 'wildfire',
            name: `${city.region}${city.name} 林火高风险`,
            level,
            time: now.replace('T', ' ').slice(0, 16),
            description: `Open-Meteo 显示 ${city.name} 当前气温 ${temp.toFixed(0)}℃，湿度 ${humidity}%，风力 ${windSpeed.toFixed(0)} km/h（${windDir}），满足林火高风险条件，林区需加强巡查。`,
            burn_area: burnArea,
            wind_direction: windDir,
            region: `${city.region}${city.name}`,
            source: 'Open-Meteo 开放气象 (CC-BY 4.0)',
            sourceUrl: 'https://open-meteo.com/',
            updatedAt: now,
            isReal: true
          }
        })
      }
    }
  } catch (err: any) {
    console.warn('[api/disasters] Open-Meteo 拉取失败:', err?.message || err)
  }

  // ========== 3) Fallback：真实源均不可达时返回演示数据 ==========
  if (features.length === 0 && useMockFallback) {
    sources.push('演示数据 (实时 API 暂时不可达)')
    features.push(
      {
        id: 'fallback-1',
        coordinates: [104.066, 30.67],
        properties: {
          type: 'earthquake', name: '【演示数据】成都附近 M4.2 地震', level: 3,
          time: now.replace('T', ' ').slice(0, 16),
          description: '实时数据源当前不可达（可能是网络或 CSP 限制），系统返回演示数据供界面验证。',
          magnitude: 4.2, focal_depth: 12, region: '四川成都',
          source: '演示数据', sourceUrl: '', updatedAt: now, isReal: false
        }
      },
      {
        id: 'fallback-2',
        coordinates: [116.407, 39.904],
        properties: {
          type: 'flood', name: '【演示数据】北京城区暴雨内涝', level: 3,
          time: now.replace('T', ' ').slice(0, 16),
          description: '演示数据：北京城区部分路段出现积水。',
          water_depth: 0.5, region: '北京', source: '演示数据', sourceUrl: '', updatedAt: now, isReal: false
        }
      }
    )
  }

  // 去重 + 按 level 升序 + 时间降序
  const seen = new Set<string>()
  const uniqueFeatures = features.filter(f => (seen.has(f.id) ? false : (seen.add(f.id), true)))
  uniqueFeatures.sort((a, b) => {
    if (a.properties.level !== b.properties.level) return a.properties.level - b.properties.level
    return String(b.properties.time).localeCompare(String(a.properties.time))
  })

  return {
    updatedAt: now,
    sources,
    total: uniqueFeatures.length,
    features: uniqueFeatures
  }
})

function windDegToDir(deg: number): string {
  const dirs = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风']
  const idx = Math.round(((deg % 360) / 45)) % 8
  return dirs[idx] || '无定向风'
}
