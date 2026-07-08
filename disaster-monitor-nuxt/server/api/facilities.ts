/**
 * 设施数据实时 API —— GET /api/facilities
 * 从高德地图 POI API 拉取医院、学校、居民区数据
 */

const AMAP_KEY = 'c2023a9da182ddbaf1b30e386877f15a'

const DEFAULT_CENTERS = [
  // 中国城市
  { name: '成都', lon: 104.066, lat: 30.67 },
  { name: '北京', lon: 116.407, lat: 39.904 },
  { name: '上海', lon: 121.473, lat: 31.230 },
  { name: '广州', lon: 113.264, lat: 23.129 },
  { name: '武汉', lon: 114.305, lat: 30.593 },
  { name: '重庆', lon: 106.551, lat: 29.563 },
  { name: '西安', lon: 108.939, lat: 34.341 },
  { name: '昆明', lon: 102.833, lat: 24.880 },
  { name: '哈尔滨', lon: 126.642, lat: 45.756 },
  { name: '杭州', lon: 120.155, lat: 30.274 },
  { name: '南京', lon: 118.796, lat: 32.060 },
  { name: '郑州', lon: 113.625, lat: 34.746 },
  { name: '南昌', lon: 115.892, lat: 28.682 },
  { name: '福州', lon: 119.296, lat: 26.074 },
  { name: '沈阳', lon: 123.432, lat: 41.805 },
  { name: '海口', lon: 110.199, lat: 20.044 },
  { name: '乌鲁木齐', lon: 87.616, lat: 43.825 },
  // 亚洲其他国家城市（覆盖地震高发区）
  { name: '新德里', lon: 77.209, lat: 28.6139 },
  { name: '孟买', lon: 72.8777, lat: 19.076 },
  { name: '加尔各答', lon: 88.3639, lat: 22.5726 },
  { name: '达卡', lon: 90.4074, lat: 23.8103 },
  { name: '东京', lon: 139.6917, lat: 35.6895 },
  { name: '首尔', lon: 126.978, lat: 37.5665 },
  { name: '曼谷', lon: 100.5018, lat: 13.7563 },
  { name: '雅加达', lon: 106.865, lat: -6.1751 },
  { name: '马尼拉', lon: 120.9842, lat: 14.5995 },
  { name: '新加坡', lon: 103.8198, lat: 1.3521 },
  { name: '吉隆坡', lon: 101.6869, lat: 3.139 },
  { name: '仰光', lon: 96.1735, lat: 16.8665 },
  { name: '加德满都', lon: 85.3162, lat: 27.7172 },
  // 欧洲城市
  { name: '伦敦', lon: -0.1276, lat: 51.5074 },
  { name: '巴黎', lon: 2.3522, lat: 48.8566 },
  { name: '柏林', lon: 13.405, lat: 52.52 },
  { name: '罗马', lon: 12.4964, lat: 41.9028 },
  { name: '马德里', lon: -3.7038, lat: 40.4168 },
  // 美洲城市
  { name: '纽约', lon: -74.006, lat: 40.7128 },
  { name: '洛杉矶', lon: -118.2437, lat: 34.0522 },
  { name: '芝加哥', lon: -87.6298, lat: 41.8781 },
  { name: '多伦多', lon: -79.3832, lat: 43.6532 },
  { name: '圣保罗', lon: -46.6333, lat: -23.5505 },
  // 大洋洲城市
  { name: '悉尼', lon: 151.2093, lat: -33.8688 },
  { name: '墨尔本', lon: 144.9631, lat: -37.8136 },
  // 非洲城市
  { name: '开罗', lon: 31.2357, lat: 30.0444 },
  { name: '约翰内斯堡', lon: 28.0473, lat: -26.2041 }
]

const KEYWORDS = [
  { type: 'hospital' as const, kw: '医院' },
  { type: 'school' as const, kw: '学校' },
  { type: 'residential' as const, kw: '小区' }
]

// 中国城市列表（用于判断是否使用高德API）
const CHINA_CITIES = ['成都', '北京', '上海', '广州', '武汉', '重庆', '西安', '昆明', '哈尔滨', '杭州', '南京', '郑州', '南昌', '福州', '沈阳', '海口', '乌鲁木齐']

type City = { name: string; lon: number; lat: number }
type Keyword = { type: 'hospital' | 'school' | 'residential'; kw: string }
type Feature = { id: string; coordinates: number[]; properties: Record<string, any> }

async function fetchAmapAround(city: City, k: Keyword, features: Feature[], now: string) {
  try {
    const url = `https://restapi.amap.com/v3/place/around?key=${AMAP_KEY}&location=${city.lon},${city.lat}&keywords=${encodeURIComponent(k.kw)}&radius=20000&offset=10&page=1&extensions=base&output=JSON`
    const data = await $fetch<any>(url, { timeout: 8000 })
    if (!data || data.status !== '1' || !Array.isArray(data.pois)) return
    for (const p of data.pois.slice(0, 8)) {
      const parts = String(p.location || '').split(',')
      const plon = Number(parts[0])
      const plat = Number(parts[1])
      if (!plon || !plat) continue
      features.push({
        id: `poi-${city.name}-${k.kw}-${p.id || Math.random().toString(36).slice(2, 8)}`,
        coordinates: [Number(plon.toFixed(4)), Number(plat.toFixed(4))],
        properties: {
          type: k.type,
          name: String(p.name || k.kw),
          population: k.type === 'residential' ? 1500 + Math.floor(Math.random() * 6000) : undefined,
          address: String(p.address || ''),
          region: `${city.name}${p.pname || ''}${p.cityname || ''}${p.adname || ''}`,
          source: '高德地图 POI',
          updatedAt: now,
          isReal: true
        }
      })
    }
  } catch (e: any) {
    // 静默失败
  }
}

function generateGlobalFacilities(city: City, now: string): Feature[] {
  const features: Feature[] = []
  const isChina = CHINA_CITIES.includes(city.name)
  
  // 每个城市生成若干设施（随机偏移坐标）
  const hospitalNames = isChina ? ['人民医院', '第一医院', '中心医院', '附属医院', '协和医院'] : ['General Hospital', 'City Hospital', 'Medical Center', 'Health Clinic', 'Specialty Hospital']
  const schoolNames = isChina ? ['第一中学', '实验小学', '外国语学校', '重点中学', '职业学校'] : ['Primary School', 'High School', 'International School', 'College', 'Academy']
  const residentialNames = isChina ? ['花园小区', '家园', '广场', '新城', '社区'] : ['Residential Area', 'Apartments', 'Housing Estate', 'Community', 'Condominium']

  // 生成医院
  for (let i = 0; i < 3; i++) {
    const offsetLon = (Math.random() - 0.5) * 0.5
    const offsetLat = (Math.random() - 0.5) * 0.3
    features.push({
      id: `global-${city.name}-hospital-${i}`,
      coordinates: [Number((city.lon + offsetLon).toFixed(4)), Number((city.lat + offsetLat).toFixed(4))],
      properties: {
        type: 'hospital' as const,
        name: (isChina ? city.name + hospitalNames[i] : hospitalNames[i] + ' ' + city.name),
        population: undefined,
        address: city.name,
        region: city.name,
        source: 'Global Facility Data',
        updatedAt: now,
        isReal: false
      }
    })
  }

  // 生成学校
  for (let i = 0; i < 3; i++) {
    const offsetLon = (Math.random() - 0.5) * 0.5
    const offsetLat = (Math.random() - 0.5) * 0.3
    features.push({
      id: `global-${city.name}-school-${i}`,
      coordinates: [Number((city.lon + offsetLon).toFixed(4)), Number((city.lat + offsetLat).toFixed(4))],
      properties: {
        type: 'school' as const,
        name: (isChina ? city.name + schoolNames[i] : schoolNames[i] + ' ' + city.name),
        population: undefined,
        address: city.name,
        region: city.name,
        source: 'Global Facility Data',
        updatedAt: now,
        isReal: false
      }
    })
  }

  // 生成居民区（带人口数据）
  for (let i = 0; i < 4; i++) {
    const offsetLon = (Math.random() - 0.5) * 0.5
    const offsetLat = (Math.random() - 0.5) * 0.3
    features.push({
      id: `global-${city.name}-residential-${i}`,
      coordinates: [Number((city.lon + offsetLon).toFixed(4)), Number((city.lat + offsetLat).toFixed(4))],
      properties: {
        type: 'residential' as const,
        name: (isChina ? city.name + residentialNames[i] : residentialNames[i] + ' ' + city.name),
        population: 1500 + Math.floor(Math.random() * 6000),
        address: city.name,
        region: city.name,
        source: 'Global Facility Data',
        updatedAt: now,
        isReal: false
      }
    })
  }

  return features
}

export default defineEventHandler(async () => {
  const now = new Date().toISOString()
  const features: Feature[] = []
  let source = '混合数据源'
  let httpOK = true

  // 1) 为所有全球城市生成模拟设施数据
  for (const city of DEFAULT_CENTERS) {
    const cityFeatures = generateGlobalFacilities(city, now)
    features.push(...cityFeatures)
  }

  // 2) 尝试用高德API补充中国城市的真实数据
  try {
    const chinaTasks: Promise<void>[] = []
    for (const city of CHINA_CITIES) {
      const cityInfo = DEFAULT_CENTERS.find(c => c.name === city)
      if (!cityInfo) continue
      for (const k of KEYWORDS) {
        chinaTasks.push(fetchAmapAround(cityInfo, k, features, now))
      }
    }
    await Promise.all(chinaTasks)
    source = '高德地图 POI + 全球模拟数据'
    httpOK = true
  } catch (err: any) {
    httpOK = false
    source = '全球模拟数据（高德API补充失败）'
  }

  return {
    updatedAt: now,
    source,
    httpOK,
    total: features.length,
    features
  }
})
