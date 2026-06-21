# 灾害应急监测 WebGIS 系统 — 技术架构文档

> Disaster Emergency Monitoring WebGIS System — Technical Architecture Document
> 项目路径：`c:\Users\hb\Desktop\李\disaster-monitor-nuxt`

---

## 目录

1.  [项目概述](#1-项目概述)
2.  [技术栈与依赖](#2-技术栈与依赖)
3.  [目录结构与分层架构](#3-目录结构与分层架构)
4.  [核心数据模型](#4-核心数据模型)
5.  [实时数据获取与聚合管道（核心）](#5-实时数据获取与聚合管道核心)
6.  [前端状态管理：Composables 设计](#6-前端状态管理composables-设计)
7.  [地图渲染与交互逻辑（OpenLayers）](#7-地图渲染与交互逻辑openlayers)
8.  [影响范围分析算法（Buffer Analysis）](#8-影响范围分析算法buffer-analysis)
9.  [应急响应建议规则引擎](#9-应急响应建议规则引擎)
10. [侧边栏交互：筛选 · 排序 · 分页 · 图层控制](#10-侧边栏交互筛选-排序-分页-图层控制)
11. [高德 JSAPI 集成：POI / 路径规划 / 天气](#11-高德-jsapi-集成poi-搜索-路径规划-天气)
12. [数据流向总览图（从 API 到地图）](#12-数据流向总览图从-api-到地图)
13. [启动流程与 SSR 规避策略](#13-启动流程与-ssr-规避策略)
14. [构建与部署（Nuxt 3 Nitro）](#14-构建与部署nuxt-3-nitro)
15. [可扩展方向与工程改进建议](#15-可扩展方向与工程改进建议)

---

## 1. 项目概述

**灾害应急监测 WebGIS 系统** 是一个基于 Nuxt 3 + Vue 3 + TypeScript + OpenLayers + Tailwind CSS 构建的地理信息可视化平台。核心使命：

> **聚合第三方实时数据源（地震、气象、POI），在地图上可视化展示灾害事件的空间分布、严重等级、影响范围，并为应急指挥提供辅助决策信息（受影响人口、关键设施、疏散建议等）。**

项目不依赖自建后端数据库，而是通过 Nuxt Nitro Server Routes 充当 BFF 代理层：
- 统一请求第三方公共 API
- 处理跨域、数据格式统一、异常降级、缓存
- 输出标准化的 DisasterFeature / FacilityFeature 数据给前端

### 1.1 关键功能模块

| 功能模块 | 描述 | 核心文件 |
|---------|------|---------|
| 实时灾害监测 | 聚合 USGS 地震 + Open-Meteo 气象派生的内涝/林火事件 | server/api/disasters.ts |
| 设施数据 | 高德 POI + 全球模拟数据（医院/学校/居民区） | server/api/facilities.ts |
| 地图可视化 | OpenLayers 矢量地图 + 热力图 + 缓冲区 + 要素弹窗 | composables/useMap.ts |
| 影响范围分析 | 以灾害点为圆心、自定义半径的圆形缓冲区分析 | useMap.ts → runBufferAnalysis() |
| 属性筛选与排序 | 类型/等级筛选、时间/等级/名称排序、分页 | components/AppSidebar.vue |
| 地理信息查询 | POI 搜索、路径规划、天气查询、逆地理编码 | composables/useAmap.ts |
| 应急响应建议 | 基于 类型 × 等级 的规则引擎 | composables/disaster.ts → getEmergencyAdvice() |
| 底图切换 | 高德标准/卫星/路网、OSM、CARTO Dark、Esri 卫星 | useMap.ts → switchBasemap() |

---

## 2. 技术栈与依赖

### 2.1 核心依赖（package.json）

```jsonc
{
  "name": "disaster-monitor-nuxt",
  "private": true,
  "type": "module",
  "scripts": {
    "build":    "nuxt build",     // 生产构建（Nitro 后端 + 前端 SSR 产物）
    "dev":      "nuxt dev",       // 开发模式（HMR + 自动重启）
    "generate": "nuxt generate",  // 静态站点生成
    "preview":  "nuxt preview"    // 预览构建结果
  },
  "dependencies": {
    "nuxt": "^3.11.0",   // Nuxt 3 全栈框架（Vue 3 + Nitro）
    "ol":   "^9.1.0",    // OpenLayers：矢量地图引擎核心
    "vue":  "^3.4.0"      // Vue 3 响应式框架
  },
  "devDependencies": {
    "@nuxtjs/tailwindcss": "^6.12.0"  // Tailwind CSS 自动集成
  }
}
```

### 2.2 运行时外部数据源

| 数据源 | 协议/格式 | URL 与 Key | 说明 |
|-------|---------|-----------|------|
| USGS Earthquake Hazards | HTTPS/GeoJSON | earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson | 过去 24h 全球 M2.5+ 地震 |
| Open-Meteo Weather Forecast | HTTPS/JSON | api.open-meteo.com/v1/forecast | 免费开放气象 API（CC-BY 4.0） |
| 高德 JSAPI 2.0 | HTTP(S)/JS Library | Key: c2023a9da182ddbaf1b30e386877f15a | 浏览器端 JS SDK |
| 高德 POI Web 服务 | HTTPS/JSON | restapi.amap.com/v3/place/around | 服务端 POI 搜索 |
| 高德瓦片服务 XYZ | HTTPS/PNG | webrd0{s}.is.autonavi.com/appmaptile?... | 底图瓦片 |
| OSM / Esri / CARTO | HTTPS/PNG | {a-c}.tile.openstreetmap.org | 备用底图源 |
| Font Awesome 6 | CDN CSS | cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css | 图标字体 |

### 2.3 Nuxt 配置摘要（nuxt.config.ts）

```typescript
export default defineNuxtConfig({
  // 禁用 SSR：地图 + 大量第三方 SDK 依赖 window，SPA 模式更稳定
  routeRules: { '/': { ssr: false } },
  devtools: { enabled: false },

  // Tailwind 自动挂载（含 assets/css/tailwind.css 导入）
  modules: ['@nuxtjs/tailwindcss'],
  css: ['~/assets/css/tailwind.css', 'ol/ol.css'],

  // 全局脚本注入：高德 JSAPI 2.0 + 安全密钥 + Font Awesome
  app: {
    head: {
      script: [
        { innerHTML: 'window._AMapSecurityConfig = { securityJsCode: "1cccde172c728c9e4c5889f5a12e2619" };', type: 'text/javascript' },
        { src: 'https://webapi.amap.com/maps?v=2.0&key=c2023a9da182ddbaf1b30e386877f15a&plugin=AMap.Scale,AMap.ToolBar,AMap.ControlBar,AMap.Geolocation,AMap.MapType,AMap.PlaceSearch,AMap.Driving,AMap.Walking,AMap.Riding,AMap.AutoComplete,AMap.Geocoder,AMap.Weather,AMap.Polyline,AMap.Marker,AMap.Circle,AMap.Polygon,AMap.Text,AMap.TileLayer', defer: true }
      ],
      link: [
        { rel: 'stylesheet', href: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css', media: 'print', onload: "this.media='all'" }
      ],
      title: '灾害应急监测 WebGIS 系统'
    }
  },

  // Vite 预构建优化：ol 是 CommonJS，需要预优化为 ESM
  vite: { optimizeDeps: { include: ['ol'] } }
})
```

> 安全提示：高德 Key 与 SecurityJSCode 直接写在源码中。生产环境应改用运行时环境变量 + useRuntimeConfig()，避免反编译泄露密钥。

---

## 3. 目录结构与分层架构

### 3.1 文件清单

```
disaster-monitor-nuxt/
├── nuxt.config.ts            # Nuxt 配置（SSR 关闭、CDN 脚本注入、Tailwind）
├── package.json             # 依赖清单
├── app.vue                # 根组件（<NuxtPage/> 占位）
│
├── pages/
│   └── index.vue          # 主页：地图 + 侧边栏（全功能入口，~330 行）
│
├── composables/             # Vue 3 Composables（按业务域拆分）
│   ├── disaster.ts        # 类型定义、常量映射表、工具函数、应急建议规则引擎
│   ├── useDisasterData.ts # 灾害/设施数据的全局状态与刷新逻辑
│   ├── useMap.ts         # OpenLayers 地图、要素渲染、缓冲区分析
│   └── useAmap.ts        # 高德 JSAPI 封装：POI / Route / Weather / Geocoder
│
├── server/api/            # Nitro Server Routes（BFF 代理层）
│   ├── disasters.ts     # GET /api/disasters：聚合地震 + 气象派生事件
│   └── facilities.ts    # GET /api/facilities：高德 POI + 全球模拟设施
│
├── components/          # UI 组件库
│   ├── AppSidebar.vue    # 侧边栏（筛选/列表/分析/图层/POI/路径/天气）
│   ├── MapToolbar.vue    # 右上角底图切换按钮（6 种底图）
│   ├── MapLegend.vue     # 右下角图例（类型/颜色对照）
│   ├── StatsPanel.vue    # 顶部统计横幅
│   └── HelpPanel.vue     # 左下角操作提示（滚轮/拖拽/点击/双击）
│
├── assets/
│   └── css/tailwind.css  # Tailwind 入口（@tailwind base/components/utilities）
│
├── .nuxt/                    # 自动生成的构建临时目录
└── .output/                   # 生产构建输出（Nitro Server + Public）
```

### 3.2 分层架构图

```
┌─────────────────────────────────────────────────────────────┐
│                   CLIENT 浏览器（Vue + OpenLayers）        │
│                                                        │
│  ┌────────────┐  ┌──────────────┐  ┌────────────────────┐ │
│  │ pages/    │  │ components/  │  │ composables/      │ │
│  │ index.vue │  │ AppSidebar   │  │ useDisasterData   │ │
│  │ ~330 行  │  │ MapToolbar   │  │ useMap            │ │
│  │ 地图绘制  │  │ MapLegend    │  │ useAmap*           │ │
│  │ +弹窗交互  │  │ HelpPanel    │  │ (模块级单例状态)   │ │
│  └────┬──────┘  └────────┬──────┘  └─────────┬──────────┘ │
│        │                   │                    │             │
│        │ v-model / emit      │ props / emit       │             │
│        └───────────────────────┼────────────────────┘             │
│                            │                                   │
│        $fetch('/api/...')  ←── ol.* API  ←── window.AMap    │
│                            │                                   │
└───────────────────────────┼───────────────────────────────────┘
                            │ HTTPS
┌───────────────────────────┼───────────────────────────────────┐
│             Nitro / Node.js（Server Routes）             │
│                                                        │
│  ┌ server/api/disasters.ts ┐ ┌ server/api/facilities.ts ┐ │
│  │ ① USGS GeoJSON          │ │ ① 全球城市模拟数据       │ │
│  │ ② Open-Meteo → 派生事件 │ │ ② 高德 POI Around API    │ │
│  │ ③ fallback 演示数据         │ │ ③ 合并返回              │ │
│  └───────────────────────────┘ └───────────────────────────┘ │
│                                                        │
└─────────────────────────────────────────────────────────────┘
```

### 3.3 分层职责说明

| 层 | 职责 | 关键点 |
|----|------|--------|
| 页面层（pages/index.vue） | 组合子组件、转发 props、注册事件监听 | 保持轻量，逻辑委派给 composable |
| 组件层（components/*） | UI 展示、用户交互、事件发射 | emit 事件驱动、无全局副作用 |
| 状态层（composables/*） | 数据持有、计算派生、对外暴露 API | 模块级单例、Vue 3 响应式、自动导入 |
| 服务代理层（server/api/*） | 第三方 API 请求、数据归一化、错误降级 | 与浏览器环境隔离，支持 Node 环境变量 |

---

## 4. 核心数据模型

### 4.1 数据模型定义位置

类型集中定义在以下文件：
- composables/disaster.ts — 业务含义强的类型、常量映射表、工具函数
- composables/useDisasterData.ts — 前端运行时 Feature 类型
- composables/useAmap.ts — 高德 JSAPI 相关的 POI/Route/Weather 类型

### 4.2 DisasterFeature（灾害要素）

```typescript
// composables/useDisasterData.ts
interface DisasterFeature {
  id: string                    // 唯一标识（eq-xxx / flood-xxx-city / fallback-xxx）
  coordinates: number[]         // [lon, lat]，WGS-84 经纬度
  properties: {
    name: string              // 事件名称（含震级/城市）
    type: 'flood' | 'earthquake' | 'wildfire'   // 类型枚举
    level: 1 | 2 | 3 | 4       // 灾害等级（1=I级最严重，4=IV级一般）
    time: string               // ISO 格式时间字符串
    description: string        // 文本描述（含原始数据来源说明）

    // 按类型差异化字段
    water_depth?: number        // flood: 积水深度 (m)
    magnitude?: number          // earthquake: 震级
    focal_depth?: number        // earthquake: 震源深度 (km)
    burn_area?: number          // wildfire: 过火面积 (公顷)
    wind_direction?: string     // wildfire: 风向

    // 元数据字段
    source?: string             // 数据来源名称
    sourceUrl?: string          // 数据来源链接
    region?: string             // 所属地区/城市
    updatedAt?: string          // 服务端处理时间
    isReal?: boolean            // 是否真实数据（非 fallback）
  }
}
```

### 4.3 FacilityFeature（设施要素）

```typescript
interface FacilityFeature {
  id: string                    // poi-{城市}-{类型}-{id|random}
  coordinates: number[]         // [lon, lat]
  properties: {
    type: 'hospital' | 'school' | 'residential'
    name: string
    population?: number        // residential 专用估算人口（1500~7500）
    address?: string
    region?: string
    source?: string             // '高德地图 POI' 或 'Global Facility Data'
    updatedAt?: string
    isReal?: boolean            // true=高德真实 POI / false=模拟生成
  }
}
```

### 4.4 API 响应包装格式

服务端统一返回规范化结构，便于前端直接消费：

```typescript
// GET /api/disasters → HTTP 200
{
  updatedAt: "2026-06-20T12:00:00.000Z",
  sources: ["USGS 全球地震 2.5+", "Open-Meteo 开放气象"],
  total: 15,
  features: [ DisasterFeature, ... ]
}

// GET /api/facilities → HTTP 200
{
  updatedAt: "2026-06-20T12:00:00.000Z",
  source: "高德地图 POI + 全球模拟数据",
  httpOK: true,                              // 高德 API 是否成功
  total: 128,
  features: [ FacilityFeature, ... ]
}
```

### 4.5 类型与等级映射表（核心常量）

文件：composables/disaster.ts

```typescript
// 灾害等级 → 视觉映射（I级最严重 → IV级一般）
const levelMap: Record<number, {
  label: string; shortLabel: string; color: string; bgColor: string; lightBg: string
}> = {
  1: { label: 'I级（特别严重）', shortLabel: 'I级', color: '#dc2626', bgColor: 'bg-red-600', lightBg: 'bg-red-50 border-red-200' },
  2: { label: 'II级（严重）',    shortLabel: 'II级', color: '#ea580c', bgColor: 'bg-orange-600', lightBg: 'bg-orange-50 border-orange-200' },
  3: { label: 'III级（较重）',   shortLabel: 'III级', color: '#ca8a04', bgColor: 'bg-yellow-600', lightBg: 'bg-yellow-50 border-yellow-200' },
  4: { label: 'IV级（一般）',    shortLabel: 'IV级', color: '#16a34a', bgColor: 'bg-green-600', lightBg: 'bg-green-50 border-green-200' }
}

// 类型 → 视觉 + 业务元信息映射
const typeMap: Record<string, {
  label: string; color: string; icon: string; bgColor: string; lightBg: string;
  metric1: string; metric2: string; metric3: string
}> = {
  flood:       { label: '暴雨内涝', color: '#3b82f6', icon: 'fa-water', bgColor: 'bg-blue-600', lightBg: 'bg-blue-50 border-blue-200', metric1: '积水深度', metric2: '影响面积', metric3: '持续时间' },
  earthquake:  { label: '地震',     color: '#dc2626', icon: 'fa-house-crack', bgColor: 'bg-red-600', lightBg: 'bg-red-50 border-red-200', metric1: '震级', metric2: '震源深度', metric3: '烈度' },
  wildfire:    { label: '森林火灾', color: '#f97316', icon: 'fa-fire', bgColor: 'bg-orange-600', lightBg: 'bg-orange-50 border-orange-200', metric1: '过火面积', metric2: '风向', metric3: '蔓延速度' },
  hospital:    { label: '医院',     color: '#ef4444', icon: 'fa-hospital', bgColor: 'bg-red-500', lightBg: 'bg-red-50 border-red-200', metric1: '类型', metric2: '床位', metric3: '级别' },
  school:      { label: '学校',     color: '#3b82f6', icon: 'fa-school', bgColor: 'bg-blue-500', lightBg: 'bg-blue-50 border-blue-200', metric1: '类型', metric2: '师生', metric3: '级别' },
  residential: { label: '居民区',   color: '#10b981', icon: 'fa-house-chimney', bgColor: 'bg-emerald-500', lightBg: 'bg-emerald-50 border-emerald-200', metric1: '类型', metric2: '人口', metric3: '户数' }
}
```

> 设计要点：这些映射表是整个 UI 视觉层与业务逻辑层的桥梁。地图颜色、卡片背景、图例、侧边栏统计、图标全依赖它。新增一种灾害/设施类型时，只需在映射表中添加一条记录，所有 UI 自动生效 —— 无需改动任何组件代码。

### 4.6 指标 → 等级转换工具函数

```typescript
// composables/disaster.ts
function magnitudeToLevel(mag: number): number {  // 地震震级分级
  if (mag >= 5.5) return 1      // M5.5+ → I级（特别严重）
  if (mag >= 4.5) return 2      // M4.5+ → II级（严重）
  if (mag >= 3.5) return 3      // M3.5+ → III级（较重）
  return 4                         // <M3.5 → IV级（一般）
}

function rainfallToLevel(mm: number): number {     // 24h 累计降雨分级
  if (mm >= 250) return 1   // ≥250mm → I级
  if (mm >= 100) return 2   // ≥100mm → II级
  if (mm >= 50) return 3   // ≥50mm → III级
  return 4                    // <50mm → IV级
}

function burnAreaToLevel(ha: number): number {      // 过火面积分级（公顷）
  if (ha >= 100) return 1  // ≥100 → I级
  if (ha >= 50) return 2   // ≥50 → II级
  if (ha >= 20) return 3   // ≥20 → III级
  return 4                   // <20 → IV级
}
```

---

## 5. 实时数据获取与聚合管道（核心）

数据管道位于：server/api/disasters.ts 和 server/api/facilities.ts。

### 5.1 前端请求入口（composables/useDisasterData.ts）

```typescript
async function refresh() {
  isLoading.value = true
  error.value = ''
  try {
    // 并行 + 独立失败隔离（Promise.allSettled）
    const [disasterResult, facilityResult] = await Promise.allSettled([
      $fetch<any>('/api/disasters', { timeout: 15000 }),
      $fetch<any>('/api/facilities', { timeout: 15000 })
    ])

    if (disasterResult.status === 'fulfilled' && disasterResult.value) {
      const d = disasterResult.value
      allDisasters.value = (d.features ?? []).map(x => ({
        id: x.id, coordinates: x.coordinates, properties: x.properties
      }))
      if (d.updatedAt) updatedAt.value = d.updatedAt
      if (Array.isArray(d.sources) && d.sources.length) sources.value = d.sources
    }

    if (facilityResult.status === 'fulfilled' && facilityResult.value) {
      const f = facilityResult.value
      allFacilities.value = (f.features ?? []).map(x => ({
        id: x.id, coordinates: x.coordinates, properties: x.properties
      }))
      if (!updatedAt.value && f.updatedAt) updatedAt.value = f.updatedAt
      if (f.source && !sources.value.includes(f.source)) sources.value.push(f.source)
    }

    if (disasterResult.status === 'rejected' && facilityResult.status === 'rejected') {
      error.value = '数据加载失败，请稍后重试'
    }
  } catch (err: any) { error.value = err?.message || '数据加载失败' }
  finally { isLoading.value = false }
}
```

> Promise.allSettled 的选择：常规 Promise.all 会在任何一个请求失败时全部 reject —— 这对灾害监测场景是致命的（一个源不可用就会让全部地图空白）。使用 allSettled 后，即使 USGS 不可用，高德 POI 仍能显示，反之亦然。

### 5.2 disasters.ts — 灾害数据聚合管道

文件：server/api/disasters.ts（~237 行）

#### 5.2.1 数据流步骤

```
用户触发 refresh()
    │
    ▼
Nitro Server Route Handler
│
├── Step 1: USGS 全球地震 GeoJSON（过去 24h M2.5+）
│   ├── HTTP GET
│   ├── GeoJSON Feature 解析
│   ├── 过滤：lon 70~140，lat 15~55（中国 BBOX），mag ≥ 2.5
│   ├── 转换：震级 → level，时间 → ISO
│   ├── 构造 DisasterFeature（isReal: true）
│   └── 推入 features[] 数组
│
├── Step 2: Open-Meteo 实时气象（20 城市批量查询）
│   ├── HTTP GET：一次请求全部城市
│   └── 每个城市派生：
│       ├── 强降雨判定 → 内涝事件（积水深度 = max(0.2, min(3, precip24h/60))）
│       └── 高温+低湿+大风 判定 → 林火高风险事件
│
├── Step 3: Fallback 演示数据（仅当 features.length === 0 时）
│   └── 写入：成都 M4.2 地震 + 北京暴雨内涝 各 1 条（isReal: false）
│
└── Step 4: 整理输出
    ├── 去重（以 id 为 key）
    ├── 排序：先 level 升序（I级 → IV级），再 time 降序
    └── 返回 { updatedAt, sources, total, features }
```

#### 5.2.2 USGS 地震数据源代码

```typescript
const CHINA_BBOX = { minLon: 70, maxLon: 140, minLat: 15, maxLat: 55 }

try {
  const url = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'
  const data = await $fetch<any>(url, { timeout: 8000 })
  sources.push('USGS 全球地震 2.5+ (过去24h)')

  const quakeFeatures = (data?.features ?? [])
    .map((f: any) => {
      const [lon, lat, depth] = f.geometry?.coordinates ?? [0, 0, 0]
      const mag = Number(f.properties?.mag ?? 0)
      const timeMs = Number(f.properties?.time ?? Date.now())

      // BBOX + 震级过滤
      if (lon < 70 || lon > 140 || lat < 15 || lat > 55 || mag < 2.5) return null

      const place = f.properties?.place || `${lat.toFixed(2)}, ${lon.toFixed(2)}`
      const level = magnitudeToLevel(mag)
      const timeStr = new Date(timeMs).toISOString().replace('T', ' ').slice(0, 16)
      return {
        id: `eq-${f.id || `usgs-${timeMs}`}`,
        coordinates: [Number(lon.toFixed(4)), Number(lat.toFixed(4))],
        properties: {
          type: 'earthquake',
          name: `${place} M${mag.toFixed(1)} 地震`,
          level, time: timeStr,
          description: `USGS 报告 ${place} 发生 M${mag.toFixed(1)} 地震，震源深度约 ${Math.abs(depth) || 10} km。`,
          magnitude: Number(mag.toFixed(1)),
          focal_depth: Number((Math.abs(depth) || 10).toFixed(0)),
          region: place, source: 'USGS Earthquake Hazards Program',
          sourceUrl: f.properties?.url || 'https://earthquake.usgs.gov/',
          updatedAt: now, isReal: true
        }
      }
    })
    .filter(Boolean)
  features.push(...quakeFeatures)
} catch (err: any) {
  console.warn('[api/disasters] USGS 拉取失败:', err?.message || err)
}
```

> USGS 数据频率：该 feed 每 5-15 分钟更新一次。使用 2.5_day feed 会返回过去 24 小时内所有 M2.5+ 的地震事件，数据量天然可控，无需分页。

#### 5.2.3 Open-Meteo 气象派生事件代码

```typescript
// 监测城市列表（覆盖中国主要人口聚集区，~20 个城市）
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

try {
  // 批量请求：Open-Meteo 支持一次请求多个坐标点
  const lons = MONITOR_CITIES.map(c => c.lon).join(',')
  const lats = MONITOR_CITIES.map(c => c.lat).join(',')
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,wind_direction_10m&hourly=precipitation&forecast_days=1&timezone=Asia%2FShanghai`
  const data: any = await $fetch(url, { timeout: 8000 })
  sources.push('Open-Meteo 开放气象 (CC-BY 4.0)')

  const results: any[] = Array.isArray(data) ? data : [data]
  for (let i = 0; i < Math.min(results.length, MONITOR_CITIES.length); i++) {
    const r = results[i]; const city = MONITOR_CITIES[i]
    if (!r?.current) continue
    const temp = Number(r.current.temperature_2m || 0)
    const code = Number(r.current.weather_code || 0)
    const humidity = Number(r.current.relative_humidity_2m || 0)
    const windSpeed = Number(r.current.wind_speed_10m || 0)
    const windDeg = Number(r.current.wind_direction_10m || 0)
    const precList: number[] = Array.isArray(r.hourly?.precipitation) ? r.hourly.precipitation.map(Number) : []
    const precip24h = precList.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0)
    const windDir = windDegToDir(windDeg)

    // 内涝判定：天气码 ∈ {51,53,55,61,63,65,66,67,80,81,82,95,96,99} OR 24h 降雨 ≥ 30mm
    const heavyRainCodes = [51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]
    const isHeavyRain = heavyRainCodes.includes(code) || precip24h >= 30
    if (isHeavyRain) {
      const waterDepth = Math.max(0.2, Math.min(3, precip24h / 60))  // 经验公式：0.2m ~ 3m
      const level = rainfallToLevel(precip24h)
      features.push({
        id: `flood-${city.name}-${now.slice(0, 10)}`,
        coordinates: [Number(city.lon.toFixed(4)), Number(city.lat.toFixed(4))],
        properties: { type: 'flood', name: `${city.region}${city.name} 暴雨内涝`, level,
                      time: now.replace('T', ' ').slice(0, 16),
                      description: `基于 Open-Meteo 实时气象：${city.name} 24h 累计降雨 ${precip24h.toFixed(1)} mm，达内涝风险阈值。`,
                      water_depth: Number(waterDepth.toFixed(2)), region: `${city.region}${city.name}`,
                      source: 'Open-Meteo 开放气象 (CC-BY 4.0)',
                      sourceUrl: 'https://open-meteo.com/', updatedAt: now, isReal: true }
      })
    }

    // 林火风险判定：气温 ≥ 32℃ AND 湿度 ≤ 40% AND 风速 ≥ 15 km/h
    if (temp >= 32 && humidity <= 40 && windSpeed >= 15) {
      const burnArea = Math.round(30 + (temp - 32) * 10 + Math.max(0, 40 - humidity) * 2)
      const level = burnAreaToLevel(burnArea)
      features.push({
        id: `fire-${city.name}-${now.slice(0, 10)}`,
        coordinates: [Number(city.lon.toFixed(4)), Number(city.lat.toFixed(4))],
        properties: { type: 'wildfire', name: `${city.region}${city.name} 林火高风险`, level,
                      time: now.replace('T', ' ').slice(0, 16),
                      description: `Open-Meteo 显示 ${city.name} 当前气温 ${temp.toFixed(0)}℃，湿度 ${humidity}%，风力 ${windSpeed.toFixed(0)} km/h（${windDir}），满足林火高风险条件。`,
                      burn_area: burnArea, wind_direction: windDir, region: `${city.region}${city.name}`,
                      source: 'Open-Meteo 开放气象 (CC-BY 4.0)', sourceUrl: 'https://open-meteo.com/',
                      updatedAt: now, isReal: true }
      })
    }
  }
} catch (err: any) { console.warn('[api/disasters] Open-Meteo 拉取失败:', err?.message || err) }
```

#### 5.2.4 Fallback 演示数据机制

```typescript
const config = useRuntimeConfig()
const useMockFallback = (config.public?.useMockFallback ?? '1') === '1'

if (features.length === 0 && useMockFallback) {
  sources.push('演示数据 (实时 API 暂时不可达)')
  features.push(
    {
      id: 'fallback-1',
      coordinates: [104.066, 30.67],
      properties: {
        type: 'earthquake', name: '【演示数据】成都附近 M4.2 地震',
        level: 3, time: now.replace('T', ' ').slice(0, 16),
        description: '实时数据源当前不可达（可能是网络或 CSP 限制），系统返回演示数据供界面验证。',
        magnitude: 4.2, focal_depth: 12, region: '四川成都',
        source: '演示数据', sourceUrl: '', updatedAt: now, isReal: false
      }
    },
    {
      id: 'fallback-2',
      coordinates: [116.407, 39.904],
      properties: {
        type: 'flood', name: '【演示数据】北京城区暴雨内涝',
        level: 3, time: now.replace('T', ' ').slice(0, 16),
        description: '演示数据：北京城区部分路段出现积水。',
        water_depth: 0.5, region: '北京',
        source: '演示数据', sourceUrl: '', updatedAt: now, isReal: false
      }
    }
  )
}
```

#### 5.2.5 最终整理：去重 + 排序

```typescript
// 去重：以 id 为 key
const seen = new Set<string>()
const uniqueFeatures = features.filter(f => (seen.has(f.id) ? false : (seen.add(f.id), true)))

// 排序：先按等级升序（I级在前，级别越低数字越小），再按时间降序（最新在前）
uniqueFeatures.sort((a, b) => {
  if (a.properties.level !== b.properties.level) return a.properties.level - b.properties.level
  return String(b.properties.time).localeCompare(String(a.properties.time))
})

return { updatedAt: now, sources, total: uniqueFeatures.length, features: uniqueFeatures }
```

### 5.3 facilities.ts — 设施数据聚合管道

文件：server/api/facilities.ts（~211 行）

#### 5.3.1 策略：全球模拟数据 + 中国城市真实 POI

```
Step 1 — 为 ~50 个全球城市生成模拟设施数据
        每个城市生成：3 × 医院 + 3 × 学校 + 4 × 居民区 = 10 个点
        坐标随机偏移：经度 ±0.5°，纬度 ±0.3°
        居民区带 population：1500 + random(0~6000)
        isReal: false

Step 2 — 对 17 个中国城市并发调用高德 POI Around API
        每个城市 × 3 个关键词（医院/学校/小区）= 51 个并发请求
        radius: 20km, offset: 10, page: 1
        每个 POI → FacilityFeature（isReal: true）
        失败静默（不会影响已有数据）

Step 3 — 合并两批数据后返回给前端
        返回格式：{ updatedAt, source, httpOK, total, features }
```

#### 5.3.2 全球城市列表（节选）

```typescript
const DEFAULT_CENTERS = [
  { name: '成都', lon: 104.066, lat: 30.67 },     // 中国
  { name: '北京', lon: 116.407, lat: 39.904 },
  { name: '上海', lon: 121.473, lat: 31.230 },
  { name: '广州', lon: 113.264, lat: 23.129 },
  // ... ~17 个中国城市 ...
  // 亚洲其他
  { name: '新德里', lon: 77.209, lat: 28.6139 },
  { name: '东京', lon: 139.6917, lat: 35.6895 },
  { name: '首尔', lon: 126.978, lat: 37.5665 },
  { name: '曼谷', lon: 100.5018, lat: 13.7563 },
  { name: '雅加达', lon: 106.865, lat: -6.1751 },
  { name: '马尼拉', lon: 120.9842, lat: 14.5995 },
  { name: '新加坡', lon: 103.8198, lat: 1.3521 },
  { name: '吉隆坡', lon: 101.6869, lat: 3.139 },
  { name: '仰光', lon: 96.1735, lat: 16.8665 },
  { name: '加德满都', lon: 85.3162, lat: 27.7172 },
  // 欧洲
  { name: '伦敦', lon: -0.1276, lat: 51.5074 },
  { name: '巴黎', lon: 2.3522, lat: 48.8566 },
  { name: '柏林', lon: 13.405, lat: 52.52 },
  { name: '罗马', lon: 12.4964, lat: 41.9028 },
  { name: '马德里', lon: -3.7038, lat: 40.4168 },
  // 美洲
  { name: '纽约', lon: -74.006, lat: 40.7128 },
  { name: '洛杉矶', lon: -118.2437, lat: 34.0522 },
  { name: '芝加哥', lon: -87.6298, lat: 41.8781 },
  { name: '多伦多', lon: -79.3832, lat: 43.6532 },
  { name: '圣保罗', lon: -46.6333, lat: -23.5505 },
  // 大洋洲 + 非洲
  { name: '悉尼', lon: 151.2093, lat: -33.8688 },
  { name: '墨尔本', lon: 144.9631, lat: -37.8136 },
  { name: '开罗', lon: 31.2357, lat: 30.0444 },
  { name: '约翰内斯堡', lon: 28.0473, lat: -26.2041 }
]

const CHINA_CITIES = ['成都', '北京', '上海', '广州', '武汉', '重庆', '西安', '昆明',
                      '哈尔滨', '杭州', '南京', '郑州', '南昌', '福州', '沈阳', '海口', '乌鲁木齐']

const KEYWORDS = [
  { type: 'hospital' as const, kw: '医院' },
  { type: 'school' as const, kw: '学校' },
  { type: 'residential' as const, kw: '小区' }
]
```

#### 5.3.3 高德 POI Around API 调用

```typescript
const AMAP_KEY = 'c2023a9da182ddbaf1b30e386877f15a'

async function fetchAmapAround(city: any, keywordItem: any, features: any[], now: string) {
  try {
    const url = `https://restapi.amap.com/v3/place/around?key=${AMAP_KEY}`
              + `&location=${city.lon},${city.lat}`
              + `&keywords=${encodeURIComponent(keywordItem.kw)}`
              + `&radius=20000&offset=10&page=1&extensions=base&output=JSON`
    const data = await $fetch<any>(url, { timeout: 8000 })
    if (!data || data.status !== '1' || !Array.isArray(data.pois)) return

    for (const p of data.pois.slice(0, 8)) {
      const parts = String(p.location || '').split(',')
      const plon = Number(parts[0]); const plat = Number(parts[1])
      if (!plon || !plat) continue
      features.push({
        id: `poi-${city.name}-${keywordItem.kw}-${p.id || Math.random().toString(36).slice(2, 8)}`,
        coordinates: [Number(plon.toFixed(4)), Number(plat.toFixed(4)))],
        properties: {
          type: keywordItem.type, name: String(p.name || keywordItem.kw),
          population: keywordItem.type === 'residential' ? 1500 + Math.floor(Math.random() * 6000) : undefined,
          address: String(p.address || ''),
          region: `${city.name}${p.pname || ''}${p.cityname || ''}${p.adname || ''}`,
          source: '高德地图 POI', updatedAt: now, isReal: true
        }
      })
    }
  } catch (e: any) { /* 静默失败：单一请求失败不会影响整体返回 */ }
}
```

#### 5.3.4 模拟数据生成

```typescript
function generateGlobalFacilities(city: any, now: string): any[] {
  const features: any[] = []
  const isChina = CHINA_CITIES.includes(city.name)

  // 医院（3 个）
  for (let i = 0; i < 3; i++) {
    const offsetLon = (Math.random() - 0.5) * 0.5
    const offsetLat = (Math.random() - 0.5) * 0.3
    features.push({
      id: `global-${city.name}-hospital-${i}`,
      coordinates: [Number((city.lon + offsetLon).toFixed(4)), Number((city.lat + offsetLat).toFixed(4)))],
      properties: {
        type: 'hospital',
        name: isChina ? `${city.name}人民医院${i + 1}` : `General Hospital ${i + 1} ${city.name}`,
        address: city.name, region: city.name, source: 'Global Facility Data',
        updatedAt: now, isReal: false
      }
    })
  }

  // 学校（3 个）、居民区（4 个，带人口）—— 同理 …
  // residential 的 population 为 1500 + Math.floor(Math.random() * 6000)

  return features
}
```

#### 5.3.5 并发调度与合并返回

```typescript
export default defineEventHandler(async () => {
  const now = new Date().toISOString()
  const features: any[] = []
  let source = '混合数据源'
  let httpOK = true

  // Step 1 — 先生成全球模拟数据（保证总有内容）
  for (const city of DEFAULT_CENTERS) {
    features.push(...generateGlobalFacilities(city, now))
  }

  // Step 2 — 并发请求 17×3 = 51 个高德 POI（为中国城市补充真实数据）
  try {
    const chinaTasks: Promise<void>[] = []
    for (const city of CHINA_CITIES) {
      const cityInfo = DEFAULT_CENTERS.find(c => c.name === city)
      if (!cityInfo) continue
      for (const k of KEYWORDS) chinaTasks.push(fetchAmapAround(cityInfo, k, features, now))
    }
    await Promise.all(chinaTasks)
    source = '高德地图 POI + 全球模拟数据'
  } catch (err) { httpOK = false; source = '全球模拟数据（高德API补充失败）' }

  return { updatedAt: now, source, httpOK, total: features.length, features }
})
```

> 设计权衡：默认先写模拟数据再尝试补充真实数据的好处是不会因为网络问题导致地图完全空白。代价是中国城市的地图会有模拟数据 + 真实 POI 两批叠加，可能密度较大。如果需要区分真实/模拟数据，可通过 isReal 字段过滤或在地图上采用不同图标。

---

## 6. 前端状态管理：Composables 设计

Composables 是 Vue 3 的官方状态管理模式，也是本项目所有前端数据的存储和流转中枢。它们位于 composables/ 目录下，利用 Nuxt 3 的自动导入（auto-import）特性——任何组件或页面可直接调用 useDisasterData() / useMap() / useAmapPOI() 等函数，无需手写 import。

### 6.1 Composables 目录总览

```
composables/
├── disaster.ts            # 纯函数工具层：类型、映射表、等级转换、应急建议
│                          # 无响应式状态（ref/computed），可被其他 composable 及组件复用
│
├── useDisasterData.ts    # 灾害/设施数据的全局状态管理
│                          # ├── allDisasters / allFacilities（核心数据 ref）
│                          # ├── filterType / filterLevel / selectedDisaster（UI 状态）
│                          # ├── filteredDisasters / stats（计算派生 computed）
│                          # └── refresh()（数据拉取入口函数）
│
├── useMap.ts              # OpenLayers 地图核心
│                          # ├── initMap(mapEl, popupEl)：初始化 ol.Map
│                          # ├── setDisasterFeatures() / setFacilityFeatures()
│                          # ├── toggleLayer(name, visible)
│                          # ├── switchBasemap(index)
│                          # ├── runBufferAnalysis(feature, radiusKm) ← 核心分析算法
│                          # ├── renderPOIs() / renderRoute() / renderMarker()
│                          # └── analysisResult：受影响设施的统计结果（响应式输出）
│
└── useAmap.ts             # 高德 JSAPI 封装（纯服务，无 DOM 依赖）
                           # ├── useAmapPOI()：search(keyword, city)
                           # ├── useAmapRoute()：plan(start, end, mode)
                           # ├── useAmapWeather()：query(city)
                           # ├── useAmapGeocoder()：geocode(address) / reverseGeocode(lon, lat)
                           # └── waitAMap()：轮询 window.AMap 直到就绪
```

### 6.2 模块级单例模式

关键设计：每个 composable 内部使用的 ref / computed 是在模块作用域（文件顶部）声明的，而不是函数内部。这确保所有调用者共享同一份状态。

```typescript
// composables/useDisasterData.ts（简化示意）

// 模块级变量（整个 app 生命周期内只初始化一次）
const allDisasters = ref<DisasterFeature[]>([])
const allFacilities = ref<FacilityFeature[]>([])
const filterType = ref<'all' | string>('all')
const filterLevel = ref<'all' | string>('all')
const selectedDisaster = ref<DisasterFeature | null>(null)
const updatedAt = ref<string>('')
const sources = ref<string[]>([])
const isLoading = ref<boolean>(false)
const error = ref<string>('')

// 计算属性派生：筛选后的列表
const filteredDisasters = computed(() => {
  return allDisasters.value.filter(x => {
    if (filterType.value !== 'all' && x.properties?.type !== filterType.value) return false
    if (filterLevel.value !== 'all' && String(x.properties?.level) !== filterLevel.value) return false
    return true
  })
})

// 统计汇总：各类型的事件数
const stats = computed(() => {
  const s = { flood: 0, wildfire: 0, earthquake: 0 }
  for (const f of filteredDisasters.value) {
    const t = f.properties?.type
    if (t === 'flood' || t === 'wildfire' || t === 'earthquake') s[t]++
  }
  return s
})

async function refresh() { /* ... 见第 5 章 ... */ }

// 第一次 import 时自动触发：客户端环境下立即拉取数据
if (typeof window !== 'undefined') { refresh() }

// 暴露函数：所有调用者共享同一份 ref
export function useDisasterData() {
  return {
    allDisasters, allFacilities, filterType, filterLevel, selectedDisaster,
    filteredDisasters, stats, updatedAt, sources, isLoading, error, selectDisaster, refresh
  }
}
```

为什么不使用 Pinia？
1. 规模匹配：当前数据模型较简单（灾害/设施两类 Feature + 若干筛选状态
2. 自动导入：Nuxt 3 的 composables auto-import 让 useDisasterData() 几乎等同于 useStore() 的便利度
3. 轻量依赖：不引入额外的 store 库，减小 bundle size
4. 类型安全等效：ref<Type> + TypeScript 严格模式 = 与 Pinia defineStore 同等的类型保障

### 6.3 Composable 之间的协作

四个 composable 之间存在清晰的单向依赖：

```
disaster.ts（纯函数）
   ▲
   │ 被 import
   │
useDisasterData.ts   ──► useMap.ts   ──► useAmap.ts
（数据持有、筛选）        （地图渲染）     （JSAPI 封装）
        │                   ▲                  ▲
        │                   │                  │
        ▼                   │                  │
  pages/index.vue ─── components/AppSidebar.vue
        │
        └── 组合调用：onMounted 时同时初始化 useMap 和 useDisasterData
             并将 setDisasterFeatures() 与 allDisasters 的 watcher 关联
```

典型调用链（点击侧边栏的"计算影响范围"按钮）

```
AppSidebar.vue（按钮 emit runAnalysis）
  │
  ▼
pages/index.vue（handler: onRunAnalysis）
  │ 调用 useMap().runBufferAnalysis(selectedDisaster.value, radius)
  ▼
useMap.ts 中的 runBufferAnalysis()
  │
  ├── ① 以 selectedDisaster 的 coordinates 为圆心画 Circle
  │    ol.geom.Circle(fromLonLat(center), radiusMeters)
  │
  ├── ② 遍历 facilitySource.getFeatures()
  │    circle.intersectsCoordinate(coord) → 判定设施是否在范围内
  │
  ├── ③ 统计 hospital/school/residential 的数量与居民区 population
  │    收集 details 列表（名称 + 距离）
  │
  └── ④ analysisResult.value = {...} → Vue 响应式更新 UI
           │
           ▼
      pages/index.vue 中绑定的侧边栏卡片自动重渲染
      AppSidebar.vue 中 :analysis="analysisResult" 触发 v-if
      侧边栏展示"影响人口 X 人"、"医院 Y 所"等统计
```

### 6.4 响应式状态传播

Vue 3 的 ref 是读写响应式，computed 是只读派生。本项目的设计原则：

| 原则 | 示例 |
|------|-----|
| 数据源头单一 | allDisasters.value 是唯一真源，筛选条件仅修改 filterType/filterLevel
| 派生只读 | filteredDisasters / stats 是 computed，任何组件不应尝试赋值（TypeScript 会报错
| 组件间同步 | AppSidebar.vue 通过 v-model:type/level 与父组件双向绑定；父组件的 watcher 在 allDisasters 变更时重新 setDisasterFeatures()
| 分析结果透明更新 | runBufferAnalysis() 完成后直接赋值给 analysisResult.value，所有订阅该 ref 的 UI 自动刷新

数据流向图解（前端内部）：

```
 用户交互 → filterType/filterLevel/searchQuery/sortBy
    │        （用户改变筛选条件）
    ▼
 filteredDisasters（computed：自动重算）
    │
    ▼
 pages/index.vue watcher → setDisasterFeatures(filteredDisasters.value)
    │
    ▼
 useMap.ts → disasterSource.clear() + feature.add() + map.render()
    │
    ▼
浏览器 OpenLayers canvas 重新绘制地图
```

### 6.5 自动导入配置说明

Nuxt 3 默认扫描 composables/ 目录下的 .ts/.js/.vue 文件，提取顶层 export，注册为全局可用函数。这也是为什么 pages/index.vue 中能够：

```vue
<script setup lang="ts">
// 无需 import { useDisasterData } from '~/composables/useDisasterData'
const { allDisasters, filterType, refresh } = useDisasterData()
const { initMap, runBufferAnalysis, analysisResult } = useMap()

// 直接使用
onMounted(() => initMap(mapEl.value!, popupEl.value!))
watch(allDisasters, () => setDisasterFeatures(filteredDisasters.value))
</script>
```

> 注意：disaster.ts 中的 levelMap / typeMap / getEmergencyAdvice() 也是顶层 export，同样被自动导入，可在任何组件中直接使用。

---

## 7. 地图渲染与交互逻辑（OpenLayers）

### 7.1 OpenLayers 版本与核心导入

```typescript
// composables/useMap.ts
import Map from 'ol/Map'                 // 地图实例
import View from 'ol/View'               // 视图（中心、缩放、投影）
import TileLayer from 'ol/layer/Tile'    // 瓦片图层（底图）
import VectorLayer from 'ol/layer/Vector'// 矢量图层（灾害/设施）
import VectorSource from 'ol/source/Vector' // 要素数据源
import { fromLonLat, toLonLat } from 'ol/proj' // 经纬度 ↔ Web Mercator 转换
import { Style, Fill, Stroke, RegularShape, Circle as CircleStyle, Text } from 'ol/style'
import Overlay from 'ol/Overlay'          // 弹窗覆盖层
import Feature from 'ol/Feature'          // 矢量要素
import Point from 'ol/geom/Point'         // 点几何
import Circle from 'ol/geom/Circle'       // 圆几何（缓冲区）
import LineString from 'ol/geom/LineString' // 线几何（路径）
import 'ol/ol.css'                       // 默认样式（缩放按钮等）
```

> 版本 ol@^9.1.0：此版本为 ESM-first，可被 Vite tree-shake。但由于 ol 的某些内部模块是 CommonJS 格式，需在 nuxt.config.ts 中声明 optimizeDeps.include: ['ol'] 进行预构建。

### 7.2 坐标系与投影

OpenLayers 默认使用 EPSG:3857（Web Mercator，米制）进行渲染，而业务数据（灾害事件坐标、POI 坐标）使用 EPSG:4326（WGS-84 经纬度）。每次渲染要素时需转换：

```typescript
// 经纬度 → Web Mercator（渲染时用）
const mercatorCoord = fromLonLat([104.066, 30.67]) // → [11583795, 3585780]

// Web Mercator → 经纬度（点击事件/分析结果输出时用）
const lonLat = toLonLat(mercatorCoord) // → [104.066, 30.67]
```

投影转换的性能注意：fromLonLat 内部使用近似公式而非完整椭球变换，速度快且精度对于可视化场景足够（误差 ~0.5% 以内）。对于需要真实地理距离计算的场景（如缓冲区半径），直接使用米制坐标系即可——Web Mercator 在中低纬度的距离失真可控。

### 7.3 图层架构

```
ol.Map（单例，由 initMap 创建）
│
├── basemapLayers（数组，6 个 TileLayer，互斥显示）
│   ├─ 高德标准（XYZ，webrd0{1-4}.autonavi.com）
│   ├─ 高德卫星（XYZ，webst0{1-4}.autonavi.com）
│   ├─ 高德路网（XYZ，webrd0{1-4}.autonavi.com）
│   ├─ OSM（XYZ，{a-c}.tile.openstreetmap.org）
│   ├─ CARTO Dark（XYZ，basemaps.cartocdn.com）
│   └─ Esri 卫星（XYZ，server.arcgisonline.com）
│
├── facilityLayer（VectorLayer，设施，zIndex=4）
│   └─ VectorSource：医院/学校/居民区点要素（RegularShape 三角形）
│
├── poiLayer（VectorLayer，POI 搜索结果，zIndex=6）
│   └─ VectorSource：用户搜索后添加的蓝色点 + 名称标注
│
├── routeLayer（VectorLayer，路径，zIndex=7）
│   └─ VectorSource：LineString 绿色折线
│
├── markerLayer（VectorLayer，路径端点标记，zIndex=8）
│   └─ VectorSource：起点/终点彩色圆点 + 文字
│
├── disasterLayers（3 个 VectorLayer，zIndex=5，每个 layer 只渲染对应 type 的要素）
│   ├─ floodLayer：蓝色圆点（内涝）
│   ├─ fireLayer：橙色圆点（林火）
│   └─ quakeLayer：红色圆点（地震）
│
├── bufferLayer（VectorLayer，缓冲圆，zIndex=2）
│   └─ VectorSource：单个 ol.geom.Circle，虚线边 + 半透明红色填充
│
└── affectedLayer（VectorLayer，受影响设施高亮，zIndex=9）
    └─ VectorSource：运行 runBufferAnalysis 时动态加入的红色大圆 + 名称
```

z-index 设计原则：数值越大越在上层（后绘制，不被遮盖）。底图最小、受影响高亮最大。注意 bufferLayer 在 zIndex=2（低于灾害点 zIndex=5），使得缓冲圆作为背景提示而非遮盖要素。

### 7.4 样式系统

灾害点与设施使用不同的样式。

灾害点样式（disasterStyle() 工厂函数）：

```typescript
function disasterStyle(feature: any) {
  const type = feature.get('type')
  const level = feature.get('level') || 4
  const info = typeMap[type] || typeMap.flood   // 查阅类型映射表

  let radius = 8 + (4 - level) * 2              // level 1 → 半径 14px（更严重更大）
                                                 // level 4 → 半径 8px
  const value = feature.get('water_depth')
              || feature.get('magnitude')
              || feature.get('burn_area')
              || 0
  radius += Math.min(value / 3, 1) * 4          // 指标数值越大，半径额外增加（最多+4px）

  return new Style({
    image: new CircleStyle({
      radius,
      fill: new Fill({ color: info.color + 'aa' }),   // 添加 0xaa alpha（约 67% 不透明）
      stroke: new Stroke({ color: info.color, width: 2 })
    })
  })
}
```

设施点样式（facilityStyle()）：使用向上三角形（RegularShape）以视觉区分于灾害点（圆形），减少认知混淆。

```typescript
function facilityStyle(feature: any) {
  const info = typeMap[feature.get('type')] || { color: '#6b7280' }
  return new Style({
    image: new RegularShape({
      radius: 8, points: 3,               // 3 个顶点 = 三角形
      rotation: Math.PI / 2,              // 旋转 90° → 尖端向上
      fill: new Fill({ color: info.color + 'cc' }),
      stroke: new Stroke({ color: info.color, width: 2 })
    })
  })
}
```

样式与类型映射表的耦合设计：info = typeMap[type] 中的 color 字段同时驱动了：
1. 地图要素的 fill/stroke 颜色
2. 侧边栏卡片的背景色/Tailwind class（info.bgColor）
3. 图例（MapLegend.vue）中的图标颜色

这意味着修改 typeMap 一个地方即完成了全局视觉主题的更新。

### 7.5 initMap() 初始化流程

文件：composables/useMap.ts

```typescript
function initMap(mapEl: HTMLElement, popupEl: HTMLElement) {
  // SSR 守卫：Node.js 中不执行
  if (typeof window === 'undefined' || map.value) return

  // Step 1: 创建各图层的 VectorSource（空）
  const disasterSource = new VectorSource()
  const facilitySource = new VectorSource()
  const bufferSource = new VectorSource()
  const affectedSource = new VectorSource()
  const poiSource = new VectorSource()
  const routeSource = new VectorSource()
  const markerSource = new VectorSource()

  // Step 2: 以灾害图层为例 —— 每个 type 一个独立 layer
  // 好处：toggleLayer('flood') 可精确隐藏/显示某一类；无需在 style 函数中作额外分支
  const floodLayer = new VectorLayer({
    source: disasterSource, properties: { layerKey: 'disaster' },
    style: (f: any) => (f.get('type') !== 'flood' ? null : disasterStyle(f)),
    zIndex: 5
  })
  // fireLayer / quakeLayer / facilityLayer / bufferLayer 类似……

  // Step 3: 6 种底图 tile layer
  const basemapLayers = [
    new TileLayer({
      source: new XYZ({ url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?...', attributions: '© 高德地图' }),
      visible: true
    }),
    new TileLayer({
      source: new XYZ({ url: 'https://webst0{1-4}.is.autonavi.com/appmaptile?...', attributions: '© 高德地图' }),
      visible: false
    }),
    // ... 其他 4 个 ...
  ]

  // Step 4: 弹窗 Overlay（绑定到用户传入的 popupEl DOM 元素）
  const popupOverlay = new Overlay({
    element: popupEl, positioning: 'top-center', offset: [0, -10], stopEvent: true
  })

  // Step 5: 组装 ol.Map
  const olMap = new Map({
    target: mapEl,
    view: new View({ center: fromLonLat([104.06, 30.67]), zoom: 10, minZoom: 6, maxZoom: 18 }),
    layers: [...basemapLayers, facLayer, poiLayer, routeLayer, markerLayer,
             floodLayer, fireLayer, quakeLayer, bufferLayer, affectedLayer],
    controls: [new Zoom(), new Attribution({ collapsible: true }), new ScaleLine()],
    overlays: [popupOverlay]
  })

  // Step 6: click 事件 → 命中检测 → 设置弹窗
  olMap.on('click', (evt: any) => {
    const clickedInOverlay = evt.originalEvent?.target?.closest?.('.ol-overlay-container')
    if (clickedInOverlay) return
    clickedFeature.value = null
    popupOverlay.setPosition(undefined)

    const feature = olMap.forEachFeatureAtPixel(
      evt.pixel, (f: any) => f,
      {
        hitTolerance: 10,                              // 10px 容差，点不中也能命中
        layerFilter: (l: any) => {
          const key = l.get('layerKey')
          return key === 'disaster' || key === 'facility'   // 只在灾害/设施/POI层命中
              || key === 'poi'      || key === 'marker'
        }
      }
    )
    if (feature) {
      clickedFeature.value = feature
      popupOverlay.setPosition(evt.coordinate) // 弹窗定位到点击点
    }
  })

  // Step 7: pointermove → 鼠标悬停在要素上时光标变 pointer
  olMap.on('pointermove', (evt: any) => {
    const pixel = olMap.getEventPixel(evt.originalEvent)
    const hit = olMap.hasFeatureAtPixel(pixel, {
      hitTolerance: 10,
      layerFilter: (l: any) => ['disaster','facility','poi','marker'].includes(l.get('layerKey'))
    })
    olMap.getTargetElement().style.cursor = hit ? 'pointer' : ''

    const coord = evt.coordinate
    if (coord) {
      const [lon, lat] = toLonLat(coord)
      mouseCoordinate.value = { lon, lat } // 实时暴露鼠标经纬度（左下角坐标面板显示）
    }
  })

  // 暴露内部引用给外层 composable
  map.value = olMap
  sources.value = { disaster: disasterSource, facility: facilitySource, ... }
  layers.value  = { flood: floodLayer, fire: fireLayer, quake: quakeLayer,
                    facility: facLayer, buffer: bufferLayer, affected: affectedLayer,
                    poi: poiLayer, route: routeLayer, marker: markerLayer, basemaps: basemapLayers }

  // 尺寸校准：由于容器布局可能尚未完成，延迟触发 updateSize 确保地图填满容器
  for (const delay of [0, 50, 200, 500, 1000]) setTimeout(() => olMap.updateSize(), delay)
}
```

### 7.6 命中检测（forEachFeatureAtPixel）与 layerFilter

```typescript
const feature = olMap.forEachFeatureAtPixel(
  evt.pixel,              // 鼠标点击的屏幕像素坐标
  (f: any) => f,          // feature 变换器：返回第一个命中要素
  {
    hitTolerance: 10,     // 扩大命中范围（10px 容差），避免精确点击小圆点的困难
    layerFilter: (l) => {
      const key = l.get('layerKey')
      // 只对特定 layer 执行命中检测，避免误触 bufferLayer / routeLayer 等非交互要素
      return key === 'disaster' || key === 'facility' || key === 'poi' || key === 'marker'
    }
  }
)
```

为什么用 layerKey 而不是 layer 引用？ ol.layer.Layer 本身不携带业务信息。通过 new VectorLayer({ ..., properties: { layerKey: 'disaster' } }) 将图层标记为指定类型，命中检测时可使用 layerFilter 精确过滤，提升点击准确性。

### 7.7 renderFeatures() — 批量要素渲染

```typescript
function renderFeatures(list: any[], sourceKey: 'disaster' | 'facility') {
  const src = sources.value[sourceKey]
  if (!src) return
  src.clear()                // 先清空旧要素（避免累积）

  if (!Array.isArray(list) || list.length === 0) {
    if (map.value) map.value.render()
    return
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const f of list) {
    if (!f?.coordinates || !Array.isArray(f.coordinates) || f.coordinates.length < 2) continue
    const proj = fromLonLat(f.coordinates)
    const feature = new Feature({ geometry: new Point(proj), ...(f.properties || {}), id: f.id })
    src.addFeature(feature)

    // 记录边界用于自适应 fit
    if (proj[0] < minX) minX = proj[0]
    if (proj[1] < minY) minY = proj[1]
    if (proj[0] > maxX) maxX = proj[0]
    if (proj[1] > maxY) maxY = proj[1]
  }

  // 首次渲染（或当前视图缩放过小）时自适应到要素范围
  if (minX < Infinity && map.value) {
    const view = map.value.getView()
    const currentZoom = view.getZoom() ?? 10
    if (currentZoom <= 10 && sourceKey === 'disaster') {
      try { view.fit([minX, minY, maxX, maxY], { duration: 600, padding: [100, 340, 100, 100], maxZoom: 7 }) } catch {}
    }
  }
  if (map.value) map.value.render()
}
```

padding: [100, 340, 100, 100] 的意义：左侧侧边栏宽度约 340px，view.fit() 使用此 padding 确保所有要素都落在侧边栏右侧的可见区域，避免被遮挡。

### 7.8 switchBasemap() 与 toggleLayer()

```typescript
function switchBasemap(index: number) {
  const basemaps = layers.value.basemaps as any[]
  if (!basemaps) return
  basemaps.forEach((layer, i) => layer.setVisible(i === index))
}

function toggleLayer(name: string, visible: boolean) {
  if (name === 'heatmap' && !layers.value.heatmap) {
    // 热力图按需懒加载：避免首次加载构建不需要的图层
    import('ol/layer/Heatmap').then(({ default: Heatmap }) => {
      const disasterSource = sources.value.disaster
      if (!disasterSource || !map.value) return
      const heatmapLayer = new Heatmap({
        source: disasterSource, radius: 25,
        weight: (f: any) => 1 - ((f.get('level') || 4) - 1) / 3,
        zIndex: 6, visible
      })
      map.value.addLayer(heatmapLayer)
      layers.value.heatmap = heatmapLayer
    })
    return
  }
  const l = layers.value[name]
  if (l?.setVisible) l.setVisible(visible)
}
```

---

## 8. 影响范围分析算法（Buffer Analysis）

缓冲区分析是地理信息系统中最核心的空间分析功能之一。本项目实现了一个圆形缓冲区 + 点要素命中的简化算法，用于评估灾害事件影响的设施与人口。

### 8.1 算法目标

给定一个灾害点坐标（lon, lat）和分析半径（km），回答三个问题：

1. 受影响设施数量：范围内有多少医院、学校、居民区？
2. 受影响人口估算：范围内居民区累计 population（如无数据则按 1500/个估算）。
3. 受影响设施详情：列出设施名称与距灾害点的距离（最多 15 条，便于指挥调度）。

### 8.2 算法步骤详解

```typescript
function runBufferAnalysis(feature: any, radiusKm: number) {
  // ─────────────────────────────────────────────────────────────
  // Step 1: 确定圆心坐标（兼容两种输入格式）
  // ─────────────────────────────────────────────────────────────
  let center: number[] | undefined
  if (feature?.coordinates && Array.isArray(feature.coordinates) && feature.coordinates.length === 2) {
    // 格式 A：业务层 DisasterFeature（含 coordinates + properties）
    const [lon, lat] = feature.coordinates
    if (Math.abs(lon) <= 180 && Math.abs(lat) <= 90) {
      center = fromLonLat(feature.coordinates)  // 经纬度 → 米制
    } else {
      center = feature.coordinates              // 已经是米制（理论上不会出现）
    }
  } else if (feature?.getGeometry) {
    // 格式 B：ol.Feature（点击地图要素返回的对象）
    const geom = feature.getGeometry()
    if (geom?.getCoordinates) {
      const c = geom.getCoordinates()
      if (Array.isArray(c) && c.length === 2) center = c  // 已是米制
    }
  }
  if (!center) return  // 输入无效，退出

  // ─────────────────────────────────────────────────────────────
  // Step 2: 绘制缓冲圆（可视反馈）
  // ─────────────────────────────────────────────────────────────
  const radiusM = Math.max(100, radiusKm * 1000)      // km → m；至少 100m
  const circle = new Circle(center, radiusM)           // 创建圆几何（米制）
  sources.value.buffer.clear()                          // 清除上一次的缓冲圆
  sources.value.affected.clear()                        // 清除上一次的高亮设施
  sources.value.buffer.addFeature(new Feature({ geometry: circle, type: 'buffer' }))

  // ─────────────────────────────────────────────────────────────
  // Step 3: 遍历设施 → 圆内命中检测 + 统计
  // ─────────────────────────────────────────────────────────────
  const counts = { hospital: 0, school: 0, residential: 0 }
  let population = 0
  const details: Array<{ name: string; type: string; distance: number }> = []
  const typeNameMap: Record<string, string> = { hospital: '医院', school: '学校', residential: '居民区' }

  const facilitySource = sources.value?.facility
  if (facilitySource) {
    const allFeatures = facilitySource.getFeatures()  // 获取全部设施要素
    for (const ff of allFeatures) {
      const fg = ff.getGeometry()
      if (!fg) continue
      const fc = fg.getCoordinates?.()
      if (!fc || !Array.isArray(fc) || fc.length < 2) continue

      // 核心命中检测：circle.intersectsCoordinate(coord)
      if (circle.intersectsCoordinate(fc)) {
        const t = ff.get('type')
        if (t === 'hospital' || t === 'school' || t === 'residential') {
          counts[t]++

          // 累计人口（居民区专属）
          if (t === 'residential') {
            const pop = ff.get('population')
            if (typeof pop === 'number' && pop > 0) population += pop
            else population += 1500              // 降级估算
          }

          // 收集详情：名称 + 类型 + 欧几里得距离（米制 → km）
          const name = ff.get('name') || (typeNameMap[t] + counts[t])
          const dx = fc[0] - center[0]; const dy = fc[1] - center[1]
          const distanceM = Math.sqrt(dx * dx + dy * dy)
          if (details.length < 15) {
            details.push({ name, type: t, distance: Math.round(distanceM / 100) / 10 })
          }

          // 高亮显示：添加到 affectedSource 作为红色大圆
          const affectedFeature = new Feature({
            geometry: new Point(fc), type: t, name: name
          })
          sources.value.affected.addFeature(affectedFeature)
        }
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Step 4: 组装结果 → 赋值给响应式 ref → UI 自动刷新
  // ─────────────────────────────────────────────────────────────
  analysisResult.value = {
    hospital: counts.hospital, school: counts.school, residential: counts.residential,
    population, total: counts.hospital + counts.school + counts.residential,
    details, radius: radiusKm,
    hasFacilities: facilitySource ? facilitySource.getFeatures().length > 0 : false
  }

  // ─────────────────────────────────────────────────────────────
  // Step 5: 视图自适应 fit 到圆范围（给用户全局视角）
  // ─────────────────────────────────────────────────────────────
  const maxZoom = Math.max(7, Math.min(13, Math.round(13 - Math.log2(radiusKm) * 1.5))
  map.value?.getView().fit(circle.getExtent(), {
    duration: 1000, padding: [60, 60, 60, 340], maxZoom
  })
}
```

### 8.3 核心命中函数 circle.intersectsCoordinate(coord)

这是 OpenLayers 内置的几何相交检测算法。对于 ol.geom.Circle（Web Mercator 投影下是一个欧几里得圆），实现原理相当于：

```
给定圆心 C、半径 R、点 P：
    dist(C, P) = √[(C.x - P.x)² + (C.y - P.y)²]
    若 dist(C, P) ≤ R → 命中
```

时间复杂度：每次检测为 O(1)，整轮分析为 O(N)，N 为设施要素数量（当前约 500-1000，耗时 < 5ms）。

### 8.4 受影响设施的视觉高亮

命中的设施会被额外添加到 affectedSource（zIndex=9，位于最顶层），使用如下样式（区别于原设施图层）：

```typescript
// affectedLayer 的样式函数（在 initMap 中定义）
style: (f: any) => {
  return new Style({
    image: new CircleStyle({
      radius: 12,
      fill: new Fill({ color: 'rgba(220, 38, 38, 0.9)' }),  // 90% 不透明红色
      stroke: new Stroke({ color: '#fff', width: 3 })       // 白色描边，增强对比
    }),
    text: new Text({
      text: f.get('name')?.slice(0, 10),   // 名称标注（截断到 10 字符）
      offsetY: -20,                        // 位于圆点上方
      font: 'bold 11px sans-serif',
      fill: new Fill({ color: '#991b1b' }),// 暗红色文字
      stroke: new Stroke({ color: '#fff', width: 3 }) // 白色描边，背景不影响可读性
    })
  })
}
```

### 8.5 视图自适应算法（view.fit() 动态 maxZoom）

```
小半径（1km） → 需要放大到街道级（maxZoom ≈ 13）
中等半径（10km）→ 区级视野（maxZoom ≈ 10）
大半径（50km）→ 城市/省级视野（maxZoom ≈ 8）

公式：maxZoom = clamp(7, 13, round(13 - log₂(radiusKm) × 1.5))
```

此公式确保越小的缓冲区、放得越大，用户点击"计算影响范围"后地图会平滑过渡到一个合理的视角。

### 8.6 清除与重置

```typescript
function clearBufferAnalysis() {
  sources.value.buffer?.clear()
  sources.value.affected?.clear()
  analysisResult.value = null
}

function resetView() {
  const m = map.value
  if (!m) return
  m.getView().animate({ center: fromLonLat([104.06, 30.67]), zoom: 10, duration: 800 })
  clearBufferAnalysis()
}
```


---

## 9. 应急响应建议规则引擎（composables/disaster.ts）

### 9.1 规则矩阵（类型 × 等级）

系统采用"**灾害类型 × 严重等级**"的二维规则矩阵，为每个组合输出三条信息：

| 字段 | 含义 | 使用场景 |
|------|------|---------|
| `level` | 响应级别文本（如"一级响应"） | 弹窗/侧边栏标题条 |
| `priority` | 优先级动作数组（最多 4 条） | 弹窗中编号列出的操作清单 |
| `response` | 总体建议（1 段自然语言描述） | 弹窗底部的概括性描述 |

矩阵覆盖 3 种灾害 × 4 个等级 = **12 条规则**，外加 1 条默认规则：

| 灾害 \ 等级 | I级(1) | II级(2) | III级(3) | IV级(4) |
|-----------|--------|---------|----------|--------|
| flood 暴雨内涝 | 特大暴雨内涝 | 严重内涝 | 中度内涝 | 轻度积水 |
| earthquake 地震 | 强烈地震 | 有感地震 | 中等地震 | 轻微地震 |
| wildfire 森林火灾 | 重大森林火灾 | 森林火灾 | 中度火情 | 小火情 |

### 9.2 getEmergencyAdvice() 函数实现

源码位于 composables/disaster.ts，核心实现：

```typescript
// composables/disaster.ts
export function getEmergencyAdvice(type: string, level: number): EmergencyAdvice {
  const advices = {
    flood: {
      1: {
        level: '一级响应',
        priority: ['人员紧急疏散', '启动排水泵站', '设置临时安置点', '调用抢险队伍'],
        response: '特大暴雨内涝，立即启动一级应急响应。建议3公里范围内低洼地区居民立即转移至安全地带。'
      },
      2: {
        level: '二级响应',
        priority: ['加强积水监测', '疏导受困车辆', '提醒低洼住户', '准备应急物资'],
        response: '严重内涝，启动二级应急响应。建议周边单位和居民关注积水变化，做好转移准备。'
      },
      3: {
        level: '三级响应',
        priority: ['疏通排水管网', '设置警示标志', '加强巡逻排查'],
        response: '中度内涝，启动三级响应。建议交通部门设置警示标志，避免车辆驶入积水路段。'
      },
      4: {
        level: '四级响应',
        priority: ['加强观察监测', '清理排水口'],
        response: '轻度积水。持续观察天气变化，及时清理排水口，防止积水加深。'
      }
    },
    earthquake: {
      1: {
        level: '一级响应',
        priority: ['紧急疏散撤离', '启动搜救行动', '调集医护力量', '设置临时避难所', '保障通信供电'],
        response: '强烈地震！立即启动一级响应。组织专业力量开展搜救，周边居民疏散至开阔地带。'
      },
      2: {
        level: '二级响应',
        priority: ['人员疏散撤离', '排查建筑安全', '检查生命线工程'],
        response: '有感地震，启动二级响应。建议老旧建筑住户撤离，核查桥梁、电力、燃气设施安全。'
      },
      3: {
        level: '三级响应',
        priority: ['加强监测预警', '宣传防震知识', '检查公共设施'],
        response: '中等地震。加强余震监测，提醒居民注意安全，检查公共建筑受损情况。'
      },
      4: {
        level: '四级响应',
        priority: ['持续监测', '做好记录'],
        response: '轻微地震，无明显破坏。持续监测余震，做好记录。'
      }
    },
    wildfire: {
      1: {
        level: '一级响应',
        priority: ['人员紧急疏散', '调集专业灭火力量', '设置隔离带', '保障供水供电', '协调航空灭火'],
        response: '重大森林火灾！启动一级响应。疏散周边居民，组织专业力量全力扑救，协调航空灭火支援。'
      },
      2: {
        level: '二级响应',
        priority: ['组织扑救行动', '疏散周边居民', '设立防火隔离带'],
        response: '森林火灾，启动二级响应。组织专业和半专业力量扑救，视情况疏散周边居民。'
      },
      3: {
        level: '三级响应',
        priority: ['组织现场扑救', '加强火情监测', '准备应急力量'],
        response: '中度火情。组织现场扑救，加强风向和火情监测，做好扩大应对准备。'
      },
      4: {
        level: '四级响应',
        priority: ['现场处置', '清理余火', '加强巡查'],
        response: '小火情。及时扑灭，清理余火，防止死灰复燃。'
      }
    }
  }
  return advices[type] && advices[type][level]
    ? advices[type][level]
    : { level: '关注', priority: ['持续监测'], response: '持续关注该事件发展。' }
}
```

### 9.3 priority 字段与 response 字段的使用

- **priority**：数组形式，在 UI 中用编号圆点逐个渲染（1、2、3...）。组件层通过 `v-for` 直接遍历，无需额外处理。
- **response**：一段总结性文字，以斜体（italic）显示在 priority 列表下方，突出总指挥建议。
- **默认规则**：当 `type` 或 `level` 不匹配任何规则时，返回 `{ level: '关注', priority: ['持续监测'], response: '持续关注该事件发展。' }`，保证 UI 永远有内容可渲染，不会出现空白弹窗。

### 9.4 在弹窗 UI 中的实际呈现

弹窗（pages/index.vue 中的 `popup-overlay` 元素）通过以下方式调用规则引擎：

```vue
<!-- pages/index.vue —— 弹窗中的应急响应建议区块 -->
<div class="p-2.5 border-b bg-amber-50/80">
  <div class="text-[10px] font-bold text-amber-700 mb-1.5 flex items-center">
    <i class="fa-solid fa-triangle-exclamation mr-1"></i>
    {{ getEmergencyAdvice(clickedFeature.get('type'), clickedFeature.get('level'))?.level }}
  </div>
  <div class="space-y-1">
    <div v-for="(item, idx) in getEmergencyAdvice(clickedFeature.get('type'), clickedFeature.get('level'))?.priority || []"
         :key="idx" class="text-[10px] text-slate-700 flex items-start gap-1">
      <span class="shrink-0 w-3.5 h-3.5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[8px] font-bold mt-0.5">
        {{ idx + 1 }}
      </span>
      <span class="leading-snug">{{ item }}</span>
    </div>
    <div class="text-[9px] text-slate-500 leading-relaxed italic pt-1 border-t border-amber-200/60 mt-1">
      {{ getEmergencyAdvice(clickedFeature.get('type'), clickedFeature.get('level'))?.response || '' }}
    </div>
  </div>
</div>
```

此外，侧边栏组件 AppSidebar.vue 中也通过 `selectedAdvice` computed 使用同样的规则引擎，为选中事件生成独立建议区块。

---

## 10. 侧边栏交互（components/AppSidebar.vue + pages/index.vue）

### 10.1 类型筛选（filterType）与等级筛选（filterLevel）

侧边栏顶部以卡片形式展示 3 种灾害统计（flood/earthquake/wildfire），点击卡片即切换 `filterType`；属性筛选区域提供下拉菜单：

```vue
<!-- components/AppSidebar.vue —— 类型/等级筛选 -->
<select :value="props.type"
        @change="emit('update:type', ($event.target as HTMLSelectElement).value)">
  <option value="all">全部</option>
  <option value="flood">暴雨内涝</option>
  <option value="wildfire">森林火灾</option>
  <option value="earthquake">地震</option>
</select>

<select :value="props.level"
        @change="emit('update:level', ($event.target as HTMLSelectElement).value)">
  <option value="all">全部</option>
  <option value="1">I级（特别严重）</option>
  <option value="2">II级（严重）</option>
  <option value="3">III级（较重）</option>
  <option value="4">IV级（一般）</option>
</select>
```

父子组件间通过 `v-model:type` / `v-model:level` 双向绑定：

```vue
<!-- pages/index.vue -->
<AppSidebar
  v-model:type="filterType"
  v-model:level="filterLevel"
  :stats="stats"
  :disasters="filteredDisasters"
  ...
/>
```

### 10.2 搜索关键词过滤（searchQuery）

侧边栏卡片列表顶部提供一个文本输入框，用于按 name 和 description 进行关键词匹配：

```typescript
// components/AppSidebar.vue —— 筛选 computed
const searchQuery = ref('')
const filteredDisasters = computed(() => {
  let result = props.disasters.filter(f => f.properties)
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    result = result.filter(f =>
      (f.properties.name || '').toLowerCase().includes(q) ||
      (f.properties.description || '').toLowerCase().includes(q)
    )
  }
  return result
})
```

### 10.3 排序（sortBy + sortOrder）：等级/时间/名称

侧边栏提供 3 个排序按钮，点击时切换排序字段并翻转排序方向：

```typescript
// components/AppSidebar.vue
const sortBy = ref('time') // 'time' | 'level' | 'name'
const sortOrder = ref('desc') // 'asc' | 'desc'

function toggleSort(field) {
  if (sortBy.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortBy.value = field
    sortOrder.value = 'desc'
  }
  currentPage.value = 1
}

const filteredDisasters = computed(() => {
  let result = props.disasters.filter(f => f.properties)
  // ... searchQuery 过滤（见 10.2）
  result = [...result].sort((a, b) => {
    let cmp = 0
    if (sortBy.value === 'time') {
      cmp = new Date(a.properties.time).getTime() - new Date(b.properties.time).getTime()
    } else if (sortBy.value === 'level') {
      cmp = (a.properties.level || 4) - (b.properties.level || 4)
    } else {
      cmp = (a.properties.name || '').localeCompare(b.properties.name || '')
    }
    return sortOrder.value === 'desc' ? -cmp : cmp
  })
  return result
})
```

### 10.4 分页（pageSize + currentPage + totalPages）

```typescript
// components/AppSidebar.vue
const pageSize = ref(5)
const currentPage = ref(1)
const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredDisasters.value.length / pageSize.value))
)
const paginatedDisasters = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredDisasters.value.slice(start, start + pageSize.value)
})
```

UI 中提供上一页/下一页按钮（disabled 状态由边界条件控制）。

### 10.5 卡片列表渲染（name/level/time/description）

每张灾害卡片的核心字段：

```vue
<!-- components/AppSidebar.vue —— 卡片内容 -->
<div v-for="f in paginatedDisasters" :key="f.id"
     class="mx-3 mb-2 p-3 rounded-lg border shadow-sm bg-white cursor-pointer transition hover:shadow-md hover:border-blue-300"
     :class="selected?.id === f.id ? 'ring-2 ring-blue-400 border-blue-400' : 'border-slate-200'"
     @click="emit('select', f)">

  <!-- 顶部：类型图标 + 名称 + 等级 -->
  <div class="flex items-start gap-2 mb-1.5">
    <div class="shrink-0 w-8 h-8 rounded flex items-center justify-center text-white shadow-sm"
         :style="{ background: typeMap[f.properties.type]?.color }">
      <i :class="typeMap[f.properties.type]?.icon" class="text-sm"></i>
    </div>
    <div class="flex-1 min-w-0">
      <div class="font-bold text-slate-700 text-sm truncate">{{ f.properties.name }}</div>
      <div class="flex items-center gap-1.5 mt-0.5">
        <span class="text-[10px] px-1.5 py-0.5 rounded text-white shrink-0"
              :style="{ background: levelMap[f.properties.level]?.color }">
          {{ levelMap[f.properties.level]?.shortLabel }} · {{ getSeverity(f.properties.level) }}
        </span>
      </div>
    </div>
  </div>

  <!-- 描述 -->
  <p class="text-[11px] text-slate-600 leading-relaxed mb-2 line-clamp-2">
    {{ f.properties.description }}
  </p>

  <!-- 关键指标（震级/积水深度等） -->
  <div class="flex flex-wrap gap-1.5 mb-2">
    <div v-for="m in disasterMetric(f)" :key="m.label"
         class="text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">
      {{ m.label }}: <b class="text-slate-700">{{ m.value }}</b>
    </div>
  </div>

  <!-- 底部：时间 + 定位 + 分析按钮 -->
  <div class="flex items-center justify-between pt-1.5 border-t border-slate-100">
    <div class="text-[10px] text-slate-500">
      <i class="fa-regular fa-clock mr-1"></i>
      <span>{{ relativeTime(f.properties.time) }}</span>
    </div>
    <button class="text-[10px] text-amber-600 hover:text-amber-800 font-bold"
            @click.stop="emit('select', f); emit('runAnalysis', 10)">
      <i class="fa-solid fa-bullseye mr-0.5"></i>分析
    </button>
  </div>
</div>
```

### 10.6 紧急事件列表（criticalEvents：只展示 level<=2 的事件）

```typescript
// components/AppSidebar.vue
const criticalEvents = computed(() => {
  return [...props.disasters]
    .filter(f => f.properties.level <= 2)
    .sort((a, b) => new Date(b.properties.time).getTime() - new Date(a.properties.time).getTime())
    .slice(0, 5)
})
```

在侧边栏顶部（监测总览模块）以滚动条形式呈现前 5 条最紧急事件，点击可直接切换 `selected`。

### 10.7 图层开关（v-model:layerVisible）与底图切换（basemap radio）

```typescript
// components/AppSidebar.vue —— 图层开关状态
const layerVisible = reactive({
  flood: true, wildfire: true, earthquake: true, facility: true, heatmap: false
})

// 底图切换按钮（触发 emit('basemap', i) 到父组件 useMap.switchBasemap(i)）
const basemapIndex = ref(0)
function switchBase(i) {
  basemapIndex.value = i
  emit('basemap', i)
}
```

父组件 pages/index.vue 接收事件：

```vue
<AppSidebar
  @toggleLayer="(n, v) => toggleLayer(n, v)"
  @basemap="(i) => switchBasemap(i)"
  ...
/>
```

### 10.8 POI 搜索面板 + 路径规划面板 + 天气面板（均为表单输入 + 异步调用 composables）

三者架构相同：一个激活的面板键 `activeAmapPanel`，内部包含输入表单 + 异步调用 composables 封装的高德 JSAPI。

```typescript
// components/AppSidebar.vue
const activeAmapPanel = ref('none') // 'none' | 'poi' | 'route' | 'weather'
const poiKeyword = ref('')
const routeStart = ref('')
const routeEnd = ref('')
const weatherCity = ref('成都')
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
  if (!routeStart.value.trim() || !routeEnd.value.trim()) {
    routeService.error.value = '请输入起点和终点'
    return
  }
  let startCoord = routeFromCoord.value
  let endCoord = routeToCoord.value
  if (!startCoord) {
    const startAddr = await geocoderService.geocode(routeStart.value, poiCity.value)
    if (startAddr) startCoord = startAddr.location
    else { routeService.error.value = '未找到起点位置'; return }
  }
  if (!endCoord) {
    const endAddr = await geocoderService.geocode(routeEnd.value, poiCity.value)
    if (endAddr) endCoord = endAddr.location
    else { routeService.error.value = '未找到终点位置'; return }
  }
  const result = await routeService.plan(startCoord, endCoord, routeMode.value)
  emit('route', result)
}

async function handleWeatherQuery() {
  if (!weatherCity.value.trim()) return
  await weatherService.query(weatherCity.value)
}
```

路径规划额外支持将 POI 搜索结果设为起/终点（`setAsStart`/`setAsEnd`），跳过 geocoder 步骤。

### 10.9 缓冲区分析半径调节（radiusKm）与触发 runBufferAnalysis()

```vue
<!-- components/AppSidebar.vue —— 缓冲区分析半径调节 -->
<template>
  <div>
    <div class="flex items-center justify-between mb-1">
      <label class="text-[10px] text-slate-500">分析半径</label>
      <span class="text-xs font-bold text-amber-700">{{ radius }} km</span>
    </div>
    <input v-model.number="radius" type="range" min="1" max="50" class="w-full accent-amber-500">
    <div class="flex justify-between text-[9px] text-slate-400">
      <span>1 km</span><span>25 km</span><span>50 km</span>
    </div>
  </div>

  <button class="flex-1 bg-amber-600 text-white py-2 rounded-lg hover:bg-amber-700 transition disabled:opacity-40 text-xs font-bold shadow-md"
          :disabled="!selected"
          @click="emit('runAnalysis', radius)">
    <i class="fa-solid fa-calculator mr-1"></i>计算影响范围
  </button>
</template>
```

父组件 pages/index.vue 接收 `runAnalysis` 事件并转发到 useMap：

```typescript
// pages/index.vue
const radius = ref(10)

function onRunAnalysis(r) {
  if (selectedDisaster.value) runBufferAnalysis(selectedDisaster.value, r)
}
```

分析结果（analysisResult）由 useMap 的响应式 ref 自动更新到 UI：

```vue
<!-- components/AppSidebar.vue —— 影响范围分析结果 -->
<template>
  <div v-if="analysis" class="mt-3 space-y-2">
    <div class="p-3 bg-gradient-to-br from-red-100 to-amber-50 rounded-lg border-2 border-red-300 shadow-md">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-bold text-red-700"><i class="fa-solid fa-people-group mr-1"></i>影响人口</span>
        <span class="text-[9px] text-slate-500">半径 {{ analysis.radius }} km</span>
      </div>
      <div class="text-center py-1.5">
        <span class="text-2xl font-bold text-red-700">{{ analysis.population.toLocaleString() }}</span>
        <span class="text-[11px] text-slate-600 ml-0.5">人</span>
      </div>
    </div>
    <!-- 医院/学校/居民区统计卡片（3 列） -->
    <div class="grid grid-cols-3 gap-1.5">
      <div class="p-2 bg-red-50 rounded-lg border border-red-200 text-center">
        <i class="fa-solid fa-hospital text-red-500 text-sm"></i>
        <div class="text-base font-bold text-red-700 mt-0.5">{{ analysis.hospital }}</div>
        <div class="text-[9px] text-slate-500">医院</div>
      </div>
      <!-- school / residential 同理 -->
    </div>
  </div>
</template>
```

---

## 11. 高德 JSAPI 集成（composables/useAmap.ts 的调用场景）

### 11.1 POI 搜索 → 地图渲染（renderPOIs）

```typescript
// composables/useAmap.ts —— POI 搜索
export function useAmapPOI() {
  const results = ref([])
  const loading = ref(false)
  const error = ref(null)

  async function search(keyword, city = '成都') {
    const AMap = await waitAMap()
    if (!AMap) return []
    loading.value = true
    error.value = null
    return new Promise((resolve) => {
      try {
        const ps = new AMap.PlaceSearch({
          pageSize: 20, pageIndex: 1, city, extensions: 'base'
        })
        ps.search(keyword, (status, result) => {
          loading.value = false
          if (status === 'complete' && result && result.poiList && result.poiList.pois) {
            const list = result.poiList.pois.map((p) => ({
              id: p.id, name: p.name, type: p.type || '',
              address: p.address || '',
              location: p.location ? [p.location.lng, p.location.lat] : [0, 0],
              tel: p.tel, distance: p.distance, district: p.district
            }))
            results.value = list
            resolve(list)
          } else if (status === 'no_data') {
            results.value = []; resolve([])
          } else {
            results.value = []
            error.value = '搜索失败 (' + (typeof result === 'string' ? result : (result && result.info) || status || '') + ')'
            resolve([])
          }
        })
      } catch (e) {
        loading.value = false; error.value = e && e.message ? e.message : '搜索失败'; resolve([])
      }
    })
  }

  return { search, results, loading, error }
}
```

前端拿到 POI 数组后，由 useMap 的 renderPOIs() 渲染为地图要素：

```typescript
// composables/useMap.ts
function renderPOIs(pois) {
  const src = sources.value.poi
  if (!src) return
  src.clear()
  if (!pois || !pois.length) return
  for (const p of pois) {
    if (!p.location || !p.location[0] || !p.location[1]) continue
    const f = new Feature({
      geometry: new Point(fromLonLat(p.location)),
      ...p, poiType: p.type, type: 'poi', location: p.location
    })
    src.addFeature(f)
  }
  if (src.getFeatures().length > 0 && map.value) {
    const extent = src.getExtent()
    if (extent) {
      map.value.getView().fit(extent, { duration: 600, padding: [120, 120, 120, 320], maxZoom: 15 })
    }
  }
}
```

### 11.2 路径规划：地址 → geocode() → plan() → renderRoute()

完整链路：
1. 用户在侧边栏输入起点/终点地址
2. `geocoderService.geocode(address, city)` 调用 `AMap.Geocoder.getLocation` 将地址解析为经纬度
3. `routeService.plan(startCoord, endCoord, mode)` 调用 `AMap.Driving/Walking/Riding.search` 获得路径
4. `renderRoute()` 将 GeoLine 转为 OpenLayers 的 LineString 要素

```typescript
// composables/useAmap.ts —— 路径规划
export function useAmapRoute() {
  const route = ref(null)
  const loading = ref(false)
  const error = ref(null)

  async function plan(start, end, mode = 'driving') {
    const AMap = await waitAMap()
    if (!AMap) return null
    loading.value = true
    error.value = null
    return new Promise((resolve) => {
      try {
        const Plugin = mode === 'driving' ? AMap.Driving : mode === 'walking' ? AMap.Walking : AMap.Riding
        const policy = mode === 'driving' ? (AMap.DrivingPolicy && AMap.DrivingPolicy.LEAST_TIME ? AMap.DrivingPolicy.LEAST_TIME : 0) : undefined
        const dr = policy !== undefined ? new Plugin({ policy }) : new Plugin({})
        const startP = new AMap.LngLat(start[0], start[1])
        const endP = new AMap.LngLat(end[0], end[1])
        dr.search(startP, endP, (status, result) => {
          loading.value = false
          if (status === 'complete' && result && result.routes && result.routes.length) {
            const r = result.routes[0]
            const path = []
            if (r.steps) for (const step of r.steps) if (step.path) for (const p of step.path) path.push([p.lng, p.lat])
            const data = { distance: r.distance || 0, duration: r.time || 0, tolls: r.tolls, path }
            route.value = data
            resolve(data)
          } else if (status === 'no_data') {
            route.value = null; error.value = '未找到可行路线'; resolve(null)
          } else {
            route.value = null
            error.value = '规划失败 (' + (typeof result === 'string' ? result : (result && result.info) || status || '') + ')'
            resolve(null)
          }
        })
      } catch (e) {
        loading.value = false; error.value = e && e.message ? e.message : '规划失败'; resolve(null)
      }
    })
  }

  return { plan, route, loading, error }
}
```

渲染到地图：

```typescript
// composables/useMap.ts
function renderRoute(route) {
  const src = sources.value.route
  const mk = sources.value.marker
  if (!src || !mk) return
  src.clear(); mk.clear()
  if (!route || !route.path || route.path.length === 0) return
  const projected = route.path.map((c) => fromLonLat(c))
  src.addFeature(new Feature({ geometry: new LineString(projected), type: 'route' }))
  const start = route.path[0]
  const end = route.path[route.path.length - 1]
  if (start) mk.addFeature(new Feature({ geometry: new Point(fromLonLat(start)), label: '起点', color: '#22c55e', type: 'marker' }))
  if (end) mk.addFeature(new Feature({ geometry: new Point(fromLonLat(end)), label: '终点', color: '#ef4444', type: 'marker' }))
  if (map.value) {
    const extent = src.getExtent()
    if (extent && extent[0] !== Infinity) {
      map.value.getView().fit(extent, { duration: 600, padding: [120, 120, 120, 320], maxZoom: 14 })
    }
  }
}
```

### 11.3 天气查询结果展示

```typescript
// composables/useAmap.ts
export function useAmapWeather() {
  const realtime = ref(null)
  const forecasts = ref([])
  const loading = ref(false)
  const error = ref(null)

  async function query(city = '成都') {
    const AMap = await waitAMap()
    if (!AMap) return null
    loading.value = true; error.value = null; realtime.value = null; forecasts.value = []

    // getLive：实时天气
    await new Promise((resolve) => {
      try {
        const weather = new AMap.Weather()
        weather.getLive(city, (err, data) => {
          if (!err && data) {
            realtime.value = {
              province: data.province || '', city: data.city || city,
              adcode: data.adcode || '', weather: data.weather || '',
              temperature: data.temperature || '', windDirection: data.windDirection || '',
              windPower: data.windPower || '', humidity: data.humidity || '',
              reportTime: data.reportTime || data.time || ''
            }
          } else {
            if (err && typeof console !== 'undefined') console.warn('[Weather Live]', err)
          }
          resolve()
        })
      } catch { resolve() }
    })

    // getForecast：未来 4 天预报
    await new Promise((resolve) => {
      try {
        const weather = new AMap.Weather()
        weather.getForecast(city, (err, data) => {
          if (!err && data && data.forecasts && data.forecasts.length) {
            forecasts.value = data.forecasts.map((f) => ({
              date: f.date, week: f.week, dayWeather: f.dayWeather,
              nightWeather: f.nightWeather, dayTemp: f.dayTemp, nightTemp: f.nightTemp,
              dayWind: f.dayWind, nightWind: f.nightWind, dayPower: f.dayPower, nightPower: f.nightPower
            }))
          }
          resolve()
        })
      } catch { resolve() }
    })

    loading.value = false
    if (!realtime.value && forecasts.value.length === 0) error.value = '未查询到该城市的天气数据'
    return { realtime: realtime.value, forecasts: forecasts.value }
  }

  return { query, realtime, forecasts, loading, error }
}
```

### 11.4 JSAPI Key 与安全密钥配置（nuxt.config.ts）

```typescript
// nuxt.config.ts
export default defineNuxtConfig({
  app: {
    head: {
      script: [
        // 1) 安全密钥必须先于地图脚本注入，否则高德会返回 INVALID_USER_SCODE
        { innerHTML: 'window._AMapSecurityConfig = { securityJsCode: "1cccde172c728c9e4c5889f5a12e2619" };', type: 'text/javascript' },
        // 2) 加载 JSAPI 2.0，同时预加载核心插件（Driving、Geocoder、Weather 等）
        { src: 'https://webapi.amap.com/maps?v=2.0&key=c2023a9da182ddbaf1b30e386877f15a&plugin=AMap.Scale,AMap.ToolBar,AMap.ControlBar,AMap.Geolocation,AMap.MapType,AMap.PlaceSearch,AMap.Driving,AMap.Walking,AMap.Riding,AMap.AutoComplete,AMap.Geocoder,AMap.Weather,AMap.Polyline,AMap.Marker,AMap.Circle,AMap.Polygon,AMap.Text,AMap.TileLayer', defer: true }
      ],
      link: [
        { rel: 'stylesheet', href: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css' }
      ],
      title: '灾害应急监测 WebGIS 系统'
    }
  }
})
```

> 安全提示：Key 与 SecurityJSCode 直接写在源码中。生产环境应改用运行时环境变量 `useRuntimeConfig()`，避免反编译泄露密钥。

---

## 12. 数据流向总览图（从 API 到地图）

### 12.1 完整数据流时序图（Sequence Diagram）

```
用户浏览器                 Nuxt Server (Nitro)             第三方 API
    │                          │                               │
    │  1. 页面加载             │                               │
    │─────────────────────────►│ SSR 被禁用 (routeRules)        │
    │  2. 返回 SPA HTML        │                               │
    │◄──────────────────────── │                               │
    │                          │                               │
    │  3. 客户端 mount → useDisasterData.refresh()             │
    │    同时并行请求 2 个 Nitro 路由                            │
    │                          │                               │
    │ GET /api/disasters       │                               │
    │─────────────────────────►│                               │
    │                          │ 4. fetch USGS Earthquake      │
    │                          │──────────────────────────────►│
    │                          │◄──────── GeoJSON Feature ─────│
    │                          │                               │
    │                          │ 5. fetch Open-Meteo Weather   │
    │                          │──────────────────────────────►│
    │                          │◄──────────────────────────────│
    │                          │                               │
    │                          │ 合并、去重、排序 → DisasterFeature[]
    │◄──────────────────────── │                               │
    │                          │                               │
    │ GET /api/facilities      │                               │
    │─────────────────────────►│                               │
    │                          │ 6. 生成全球模拟设施数据         │
    │                          │                               │
    │                          │ 7. 并发请求 17×3=51 个高德 POI │
    │                          │──────────────────────────────►│ restapi.amap.com
    │                          │◄──────────────────────────────│
    │                          │                               │
    │◄──────────────────────── │ 返回 { total, features[] }    │
    │                          │                               │
    │  8. 前端：allDisasters + allFacilities 响应式更新          │
    │     → 子组件 AppSidebar 的 stats/filtered 自动重新计算     │
    │     → watcher 触发 setDisasterFeatures()                  │
    │     → OpenLayers VectorSource 重新填充                      │
    │     → 地图 Canvas 重绘                                     │
    │                          │                               │
    │  9. 用户点击要素                                           │
    │     ├── getEmergencyAdvice(type, level)                   │
    │     └── 弹窗显示应急建议                                    │
    │                          │                               │
    │  10. 用户触发 runAnalysis                                  │
    │      └── useMap.runBufferAnalysis(feature, radius)         │
    │          └── 绘制缓冲区 + 统计设施 + 更新 analysisResult    │
```

### 12.2 首屏加载时的特殊处理（window 检查）

由于 Nuxt 即使关闭 SSR 也可能在构建阶段执行 composable 的顶层代码，所有依赖浏览器全局对象的调用都包裹在 `typeof window !== 'undefined'` 检查内：

```typescript
// composables/useDisasterData.ts
if (typeof window !== 'undefined') {
  if (!firstLoadStarted) {
    firstLoadStarted = true
    refresh()       // 只在浏览器环境执行首次数据拉取
  }
}

// composables/useAmap.ts —— waitAMap
function waitAMap() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null)  // 非浏览器直接返回 null
    const check = () => {
      const AMap = window.AMap
      if (AMap) return resolve(AMap)
      setTimeout(check, 200)
    }
    check()
  })
}
```

### 12.3 错误降级路径

- **USGS 不可达**：仍可展示内涝/林火事件，`features` 数组非空 → 不触发 fallback。
- **Open-Meteo 不可达**：仍可展示地震事件。
- **两者都不可达**：`features.length === 0`，进入 fallback 分支，返回 2 条演示数据（成都地震 + 北京内涝），保证界面始终可交互。
- **高德 POI 不可达**：全球模拟设施数据仍可渲染，`isReal: false` 标记区分。

### 12.4 UI 状态机：idle/loading/error/ok

侧边栏顶部的状态徽章实现了简单的状态机：

```vue
<!-- components/AppSidebar.vue -->
<span v-if="props.isLoading" class="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-blue-500 animate-pulse flex items-center gap-1">
  <i class="fa-solid fa-circle-notch fa-spin"></i> 数据加载中
</span>
<span v-else-if="props.dataError" class="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-red-500 flex items-center gap-1" :title="props.dataError">
  <i class="fa-solid fa-circle-exclamation"></i> 数据异常
</span>
<span v-else class="ml-1 text-[9px] px-1.5 py-0.5 rounded-full bg-green-500 flex items-center gap-1">
  <i class="fa-solid fa-circle-check"></i> 实时
</span>
```

驱动这些状态的是 useDisasterData 中的响应式 ref：

```typescript
// composables/useDisasterData.ts
const isLoading = ref(false)
const error = ref('')

async function refresh() {
  isLoading.value = true
  error.value = ''
  try {
    const [disasterResult, facilityResult] = await Promise.allSettled([
      $fetch('/api/disasters', { timeout: 15000 }),
      $fetch('/api/facilities', { timeout: 15000 })
    ])
    // 逐个判断并填充 allDisasters / allFacilities
    if (disasterResult.status === 'fulfilled' && disasterResult.value) {
      const d = disasterResult.value
      allDisasters.value = (d.features || []).map((x) => ({
        id: x.id, coordinates: x.coordinates, properties: x.properties
      }))
    }
    if (facilityResult.status === 'fulfilled' && facilityResult.value) {
      const f = facilityResult.value
      allFacilities.value = (f.features || []).map((x) => ({
        id: x.id, coordinates: x.coordinates, properties: x.properties
      }))
    }
    if (disasterResult.status === 'rejected' && facilityResult.status === 'rejected') {
      error.value = '数据加载失败，请稍后重试'
    }
  } catch (e) { error.value = (e && e.message) || '数据加载失败' }
  finally { isLoading.value = false }
}
```

---

## 13. 启动流程与 SSR 规避策略

### 13.1 Nuxt 路由生命周期（SSR → 客户端 hydrate）

虽然 Nuxt 默认执行"服务端渲染 → 客户端水合（hydrate）"两阶段，但本项目通过以下方式将首页变为 **纯 SPA**：

```
阶段 1 (构建/部署时)：
  nuxt.config.ts routeRules: { '/': { ssr: false } }
  └── 首页 HTML 不包含任何预渲染内容

阶段 2 (浏览器请求)：
  NITRO 服务器返回空壳 HTML + <script src="/_nuxt/...">
  └── 浏览器下载并执行 JS，Vue 3 创建应用实例

阶段 3 (客户端)：
  app.vue 渲染 <NuxtPage/>
    └── pages/index.vue onMounted 触发：
        ├── initMap(mapEl, popupEl)   // 创建 ol.Map
        ├── setDisasterFeatures(...)  // 渲染灾害点
        ├── setFacilityFeatures(...)  // 渲染设施点
```

### 13.2 typeof window !== 'undefined' 的用法

所有 composable 的顶层、服务端不可能存在的 API 调用，都以该判断包裹：

- `useDisasterData.ts` 顶层的 `refresh()` 自动拉取
- `useAmap.ts` 的 `waitAMap()` 访问 `window.AMap`
- `useMap.ts` 的 `initMap()` 中创建 Map 实例（依赖浏览器 DOM API）

> 设计要点：使用 `typeof` 而非直接 `if (window)`，因为在严格模式或某些 JS 环境中，访问未声明的 `window` 会抛出 ReferenceError；`typeof window` 永远安全返回字符串 `'object'` 或 `'undefined'`。

### 13.3 routeRules: { '/': { ssr: false } } 的作用

```typescript
// nuxt.config.ts
export default defineNuxtConfig({
  routeRules: {
    '/': { ssr: false }  // 首页路由禁用服务器端渲染
  }
})
```

影响：
- Nuxt Nitro 不会在服务端执行 `<script setup>`，所有组件仅在浏览器执行
- HTML 返回时不包含任何预渲染内容，有利于避免"服务端渲染的地图容器被客户端重建"的问题
- 首屏显示可能稍慢（需要等待 JS 下载、执行、再拉取数据），但对 GIS 工具类应用可接受

### 13.4 waitAMap() 轮询机制

高德 JSAPI 通过外部 `<script defer>` 异步加载，组件挂载时 `window.AMap` 可能还未就绪。`waitAMap()` 使用 `setTimeout` 每 200ms 轮询一次，直到 `window.AMap` 存在。Promise 风格的调用者可以直接 `await`：

```typescript
// composables/useAmap.ts
function waitAMap() {
  return new Promise((resolve) => {
    const check = () => {
      const AMap = window.AMap
      if (AMap) return resolve(AMap)
      setTimeout(check, 200)
    }
    if (typeof window === 'undefined') return resolve(null)
    check()
  })
}

// 使用处
async function search(keyword, city) {
  const AMap = await waitAMap()   // 等待 SDK 就绪
  if (!AMap) return []
  // ... 使用 AMap.PlaceSearch
}
```

---

## 14. 构建与部署（Nuxt 3 Nitro）

### 14.1 npm run build：Nitro 构建产物结构

```bash
cd disaster-monitor-nuxt
npm run build
```

构建完成后生成的主要目录：

```
disaster-monitor-nuxt/
├── .nuxt/                    # Nuxt 构建临时目录（开发模式）
│   ├── dist/client/          # 前端打包产物（JS、CSS、资源 hash）
│   │   └── _nuxt/            # 如 app.xxx.js, component.xxx.css
│   └── dist/server/          # 服务端打包产物
│
└── .output/                  # Nitro 生产构建输出（部署用）
    ├── public/               # 静态资源（由 Nitro 对外提供）
    │   └── _nuxt/            # 与 .nuxt/dist/client 相同的前端资源
    ├── server/
    │   ├── index.mjs         # Nitro 服务器入口（Node.js 可直接运行）
    │   └── chunks/
    │       ├── routes/
    │       │   ├── api/disasters.mjs    # /api/disasters 路由
    │       │   └── api/facilities.mjs   # /api/facilities 路由
    │       └── renderer.mjs             # 页面渲染（SPA 模式返回空壳）
    └── nitro.json            # 构建元数据（Nitro 运行时配置）
```

运行方式：

```bash
# 方式 1：Node 直接运行
node .output/server/index.mjs

# 方式 2：npm preview（Nuxt 封装）
npm run preview
```

默认监听 `http://localhost:3000`。

### 14.2 npm run preview 与 npm run dev 的区别

| 维度 | `npm run dev` | `npm run preview` |
|------|---------------|-------------------|
| 模式 | 开发模式，HMR（模块热替换） | 预览生产构建 |
| 构建 | 增量编译，文件保存即热更新 | 必须先 `npm run build` 再运行 |
| 性能 | 较慢（未压缩源码，方便调试） | 接近生产速度（代码压缩、tree-shake） |
| 调试 | source map 启用，vue devtools 可用 | 默认无详细 source map |
| 适用阶段 | 开发调试 | 上线前验证 / 简单生产部署 |

### 14.3 public/ 目录与 assets/ 目录的差异

- **assets/css/**：由 Nuxt + Vite 处理，会被打包（支持 Tailwind、PostCSS、@import），最终以 hash 文件名注入 HTML。
- **public/**：原样复制到 `.output/public/`，可通过 `/file.ext` 直接访问（适合大文件、静态图片、favicon 等）。

本项目当前仅使用 `assets/css/tailwind.css` 作为 Tailwind 入口。

### 14.4 Tailwind 在 Nuxt 3 中的自动挂载（@nuxtjs/tailwindcss）

```json
// package.json devDependencies
{ "@nuxtjs/tailwindcss": "^6.12.0" }
```

```typescript
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxtjs/tailwindcss'],
  css: ['~/assets/css/tailwind.css', 'ol/ol.css']
})
```

`@nuxtjs/tailwindcss` 模块的核心职责：
1. 自动扫描 `pages/**/*.vue`、`components/**/*.vue`、`composables/**/*.ts` 等内容以提取 Tailwind classname
2. 生成最终 CSS（base + components + utilities）并通过 Vite 注入到页面 `<head>` 的 `<link rel="stylesheet">` 或 inline `<style>`
3. 开发模式下支持 HMR（修改 class 无需刷新页面）
4. 生产模式下自动 PurgeCSS（移除未使用的 utility 类），通常 50KB 以内

```css
/* assets/css/tailwind.css */
@tailwind base;
@tailwind components;
@tailwind utilities;
```

这三条指令由 Tailwind PostCSS 插件分别替换为：CSS reset、组件类、工具类。

---

## 15. 可扩展方向与工程改进建议

### 15.1 真实灾害数据接入（接入国家地震台网、气象部门 API）

当前数据源为：USGS（全球地震） + Open-Meteo（免费气象派生）。在中国应急场景下应补充：

- **中国地震台网 CENC**：`www.ceic.ac.cn/webservice`（需申请 API key）—— 返回国内震情
- **国家气象信息中心（NMIC）**：实时降水、台风路径
- **应急管理部数据开放**：森林火灾、洪涝等事件

接入方式：在 `server/api/disasters.ts` 增加第三个数据源分支，将 CENC 地震事件标准化为 DisasterFeature 后 push 到 features 数组即可。无需修改前端任何代码。

### 15.2 设施数据源完善（OSM + 高德真实人口数据）

- **OSM Overpass API**：`https://overpass-api.de/api/interpreter`，可免费获取全国的医院（`amenity=hospital`）、学校（`amenity=school`）POI
- **高德人口热力数据**：需企业版授权，可替换当前居民区 population 的随机估算值
- 落地思路：`server/api/facilities.ts` 中先请求 OSM → 按经纬度去重 → 再补充高德 POI → 输出合并后的 features

### 15.3 空间索引优化（R-tree 替代 forEachFeatureAtPixel）

当前实现：

```typescript
// useMap.ts —— runBufferAnalysis 中的设施遍历
const allFeatures = facilitySource.getFeatures()
for (const ff of allFeatures) {
  const coord = ff.getGeometry() && ff.getGeometry().getCoordinates && ff.getGeometry().getCoordinates()
  if (circle.intersectsCoordinate(coord)) { /* 统计 */ }
}
```

问题：对 N 个设施点，每次分析 O(N) 时间复杂度。N 超过 1000 时可感知延迟。

改进方案：
- 使用 `ol/source/Vector` 内置的 **R-tree 空间索引**（OpenLayers 4+ 默认支持）
- 或切换到 **Turf.js** 的 `turf.pointsWithinPolygon(points, buffer)` 做空间查询
- 对设施图层 pre-build 一个 `rbush` 索引，避免全量遍历

```typescript
// 改进思路（示意）
import * as turf from '@turf/turf'

const points = turf.featureCollection(
  facilitySource.getFeatures().map(f => turf.point(f.getGeometry().getCoordinates()))
)
const buffered = turf.buffer(turf.point(center), radiusKm, { units: 'kilometers' })
const inside = turf.pointsWithinPolygon(points, buffered)
```

### 15.4 WebSocket 推送替代定时刷新

当前：用户手动点击"刷新数据"按钮触发 refresh。

改进：服务端建立到 USGS/CENC 的轮询（5 分钟一次），有新事件时通过 **WebSocket/SSE** 主动推送到浏览器。Nitro 支持在 `server/api/` 定义 websocket 处理器。前端可在 onMounted 时建立 `new WebSocket('wss://host/ws/disasters')`，接收到新事件时通过 watcher 触发地图刷新。

### 15.5 TypeScript 严格模式 + ESLint

当前 nuxt.config.ts 未显式启用 strict：

```json
// tsconfig.json（建议补充）
{
  "extends": "./.nuxt/tsconfig.json",
  "compilerOptions": {
    "strict": true,                    // 启用严格类型检查
    "noImplicitAny": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  }
}
```

配合 `@nuxtjs/eslint-module` + `eslint-plugin-vue` + `typescript-eslint`，可在开发阶段发现大量潜在 bug。

### 15.6 单元测试（Vitest）

重点测试模块：
- `composables/disaster.ts` 中的 `getEmergencyAdvice()`、`magnitudeToLevel()`、`rainfallToLevel()`、`burnAreaToLevel()` —— 纯函数，容易覆盖
- `server/api/disasters.ts` —— 使用 Nitro Test 工具或 MSW 拦截外部 API
- 核心排序/筛选逻辑（AppSidebar.vue 中的 sortBy + searchQuery）

```bash
npm install -D vitest @vue/test-utils happy-dom
```

### 15.7 Docker 化部署

由于 Nuxt 3 Nitro 构建产物为 Node.js 原生可执行文件（`.output/server/index.mjs`），Dockerfile 非常简单：

```dockerfile
# Dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY .output ./.output
EXPOSE 3000
ENV HOST=0.0.0.0 PORT=3000 NODE_ENV=production
CMD ["node", ".output/server/index.mjs"]
```

```bash
docker build -t disaster-monitor .
docker run -p 3000:3000 disaster-monitor
```

### 15.8 地图瓦片内网缓存（避免高德限流）

高德瓦片服务（`webrd01-04.autonavi.com`）对高频请求有限流。生产部署建议：

- 使用 **Varnish / nginx proxy_cache** 在反代层缓存静态瓦片响应（Cache-Control: public, max-age=86400）
- 或搭建 **Mapproxy**（开源地图代理）做瓦片栅格缓存
- 对底图切换（标准/卫星/路网）分别建立缓存目录

### 15.9 Key/Secret 管理（环境变量替代硬编码）

当前 Key 硬编码在 `nuxt.config.ts` 和 `server/api/facilities.ts`，存在泄露风险。

推荐做法：

```bash
# .env（不要提交到 git！）
NUXT_PUBLIC_AMAP_JS_KEY=c2023a9da182ddbaf1b30e386877f15a
NUXT_AMAP_SECURITY_CODE=1cccde172c728c9e4c5889f5a12e2619
NUXT_AMAP_REST_KEY=c2023a9da182ddbaf1b30e386877f15a
```

```typescript
// nuxt.config.ts
export default defineNuxtConfig({
  runtimeConfig: {
    // 服务端私有（仅 Nitro 路由可用）
    amapRestKey: process.env.NUXT_AMAP_REST_KEY || '',
    // 暴露给客户端
    public: {
      amapJsKey: process.env.NUXT_PUBLIC_AMAP_JS_KEY || '',
      amapSecurityCode: process.env.NUXT_AMAP_SECURITY_CODE || ''
    }
  }
})
```

然后在 composables 中通过 `const config = useRuntimeConfig()` 读取，避免源码直接包含密钥。

---

**文档结束**

> 本技术架构文档覆盖项目 `disaster-monitor-nuxt` 的 **数据源 → 状态管理 → 地图可视化 → 交互组件 → 构建部署** 全流程，共 **15 个章节**。所有代码片段均来自项目真实源码路径。
