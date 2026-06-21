# 🌍 全球灾害监测与影响分析系统 (Disaster Monitor)

一个基于 **Nuxt 3 + OpenLayers + Tailwind CSS** 的全球实时灾害监测可视化平台，支持内涝、地震、火灾等灾害事件的地图展示、影响范围分析和设施影响统计。

---

## ✨ 核心功能

### 1. 全球灾害数据可视化
- **🌊 内涝点**：展示全球各大城市的积水点位置与严重程度
- **🌋 地震点**：实时显示全球地震事件（震级、震中位置、时间）
- **🔥 火灾点**：标记火灾事件位置与影响范围
- **多种底图切换**：支持高德标准图、卫星图、路网图等多种底图样式

### 2. 影响范围分析 (Impact Analysis)
- **🎯 一键分析**：点击任意灾害点，设置分析目标后即可计算影响范围
- **📏 可变半径**：支持 1-100 公里的分析半径设置
- **🏥 设施统计**：统计分析范围内的医院、学校、居民区数量
- **👥 人口影响**：估算受影响的居民区人口数量
- **📋 详细信息**：列出受影响设施的名称、距离和类型

### 3. 辅助查询工具
- **📍 POI 兴趣点搜索**：查询任意位置的兴趣点
- **🛣️ 路径规划**：A→B 之间的路径导航
- **🌦️ 天气查询**：实时天气信息查询
- **🧹 一键清除**：清除所有搜索标记

### 4. 交互与视图控制
- **✅ 图层控制**：独立控制灾害类型、设施、热力图的显示开关
- **🎨 图例面板**：清晰的图标-颜色映射说明
- **🔍 视图控制**：缩放、地图重置、飞行定位
- **🖱️ 点击交互**：点击地图要素弹出详情弹窗

---

## 🛠️ 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| **Nuxt** | ^3.11.0 | Vue.js 全栈框架，SSR/CSR 支持 |
| **Vue** | ^3.4.0 | 前端组件化框架 (Composition API) |
| **OpenLayers** | ^9.1.0 | 高性能地图渲染与空间分析引擎 |
| **Tailwind CSS** | ^6.12.0 | 实用优先的 CSS 框架 |
| **高德地图 API** | - | 地理编码、POI 搜索、路径规划、天气数据 |
| **USGS / 实时数据源** | - | 全球地震、灾害事件数据 |

---

## 📁 项目结构

```
disaster-monitor-nuxt/
├── app.vue                      # 根组件
├── nuxt.config.ts              # Nuxt 配置（Tailwind CSS、开发端口）
├── tailwind.config.js          # Tailwind 主题扩展
├── pages/
│   └── index.vue               # 主页面（侧边栏 + 地图 + 数据流转）
├── components/
│   ├── AppSidebar.vue          # 左侧边栏（统计、筛选、分析面板）
│   ├── MapLegend.vue           # 地图图例
│   ├── MapToolbar.vue          # 地图底部工具栏（POI/路径/天气）
│   ├── StatsPanel.vue          # 顶部统计面板（灾害数量汇总）
│   └── HelpPanel.vue           # 使用说明面板
├── composables/
│   ├── disaster.ts             # 灾害类型定义 + 图标/颜色映射
│   ├── useAmap.ts              # 高德地图 API 封装（POI/路径/天气）
│   ├── useDisasterData.ts      # 灾害与设施数据管理（响应式状态）
│   └── useMap.ts               # OpenLayers 地图核心逻辑（初始化/要素渲染/缓冲区分析）
├── server/
│   └── api/
│       ├── disasters.ts        # 灾害数据接口（聚合全球城市灾害数据）
│       └── facilities.ts       # 设施数据接口（全球城市设施生成 + 高德 POI 补充）
└── assets/
    ├── css/tailwind.css        # Tailwind 基础样式
    └── data/                   # 静态数据文件（灾害/设施模拟数据）
```

---

## 🚀 快速开始

### 环境要求
- **Node.js** >= 18.0.0
- **npm** 或 **pnpm** 作为包管理器

### 安装与启动

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器
npm run dev
# 访问 http://localhost:3000

# 3. 构建生产版本
npm run build

# 4. 预览生产构建
npm run preview
```

### 开发服务器
项目默认在 `http://localhost:3000` 运行，支持热模块替换 (HMR)。

---

## 📊 API 接口说明

### GET `/api/disasters` - 灾害数据
返回全球范围内的各类灾害事件数据：

```json
{
  "updatedAt": "2024-06-19T10:00:00.000Z",
  "source": "USGS Earthquake + 气象部门数据",
  "total": 150,
  "disasters": [
    {
      "id": "quake-123",
      "type": "earthquake",        // flood | earthquake | wildfire
      "level": "moderate",         // mild | moderate | severe
      "properties": {
        "title": "28 km ESE of Wangjing",
        "magnitude": 4.6,
        "time": "2024-06-19T08:30:00Z",
        "depth": 15
      },
      "coordinates": [94.3367, 24.5164]
    }
  ]
}
```

### GET `/api/facilities` - 设施数据
返回全球 40+ 主要城市的医院、学校和居民区数据：

```json
{
  "updatedAt": "2024-06-19T10:00:00.000Z",
  "source": "高德地图 POI + 全球模拟数据",
  "httpOK": true,
  "total": 400,
  "features": [
    {
      "id": "global-东京-hospital-0",
      "type": "hospital",           // hospital | school | residential
      "coordinates": [139.6917, 35.6895],
      "properties": {
        "name": "General Hospital 东京",
        "population": null,          // 居民区有人口数据
        "address": "东京",
        "region": "东京"
      }
    }
  ]
}
```

---

## 🧩 核心组件说明

### [components/AppSidebar.vue](file:///c:/Users/hb/Desktop/李/disaster-monitor-nuxt/components/AppSidebar.vue)
左侧边栏组件，负责：
- 灾害数据统计与筛选（按类型/严重程度筛选）
- 灾害卡片列表（点击选中，一键分析）
- 影响范围分析面板（半径设置、运行分析）
- 分析结果展示（影响人口、设施统计、详细列表）
- 工具面板（POI/路径/天气查询）

**Props**：
- `disasters`: 灾害数据数组
- `selected`: 当前选中的灾害
- `filterType`/`filterLevel`: 筛选条件
- `analysis`: 分析结果（人口、设施、详情）

**Events**：
- `@select`: 选择灾害事件
- `@change-filter`: 变更筛选条件
- `@run-analysis`: 触发影响范围分析
- `@clear-analysis`: 清除分析结果

---

### [composables/useMap.ts](file:///c:/Users/hb/Desktop/李/disaster-monitor-nuxt/composables/useMap.ts)
OpenLayers 地图核心逻辑，提供：

- **`initMap(mapEl)`** - 初始化地图实例、图层和弹窗
- **`setDisasterFeatures(features)`** - 渲染灾害点要素
- **`setFacilityFeatures(features)`** - 渲染设施要素
- **`runBufferAnalysis(feature, radiusKm)`** - 缓冲区分析核心函数
  - 以灾害点为中心创建圆形缓冲区域
  - 统计缓冲区内的医院、学校、居民区数量
  - 累加居民区人口数据计算总影响人口
  - 在地图上高亮显示受影响设施（红色标记+名称标签）
  - 动态调整地图视野，使缓冲区域完整可见
- **`clearBufferAnalysis()`** - 清除分析结果和高亮
- **`flyTo(coordinate)`** - 飞行定位到指定坐标
- **`renderPOIs(pois)`** - 渲染兴趣点标记
- **`renderRoute(coordinates)`** - 渲染路径线条
- **`renderMarker(coordinate, label)`** - 渲染单点标记
- **`clearSearchLayers()`** - 清除所有搜索相关图层

---

### [composables/useDisasterData.ts](file:///c:/Users/hb/Desktop/李/disaster-monitor-nuxt/composables/useDisasterData.ts)
数据管理组合式函数：
- `disasters` - 所有灾害数据（响应式）
- `allFacilities` - 所有设施数据（响应式）
- `selectedDisaster` - 当前选中的灾害
- `useDisasterData()` - 初始化并返回数据管理实例

---

## 🎯 影响范围分析原理

```
┌─────────────────────────────────────────┐
│              地图视图                    │
│                                          │
│     ⭕ 灾害点 (分析圆心)                 │
│                                          │
│    ┌─────────────────────┐               │
│    │   缓冲圆 (半径 R km)│               │
│    │  ┌──────┐     🏥    │               │
│    │  │🏫    │           │ ← 影响范围    │
│    │  └──────┘  🏠       │    内的设施   │
│    │                     │    被统计     │
│    └─────────────────────┘               │
│                                          │
└─────────────────────────────────────────┘

统计逻辑：
  ├─ 遍历缓冲区范围内的所有设施要素
  ├─ 按类型（医院/学校/居民区）分别计数
  ├─ 居民区累加人口数据计算总影响人数
  ├─ 计算每个设施到灾害点的距离
  ├─ 在地图上高亮显示受影响的设施（红色标记）
  └─ 动态调整地图视野使分析区域完整可见
```

---

## 🎨 样式与主题

项目使用 **Tailwind CSS** 的实用类优先方式组织样式：

- **配色方案**：
  - 🔴 红色系 - 医院/紧急/警告
  - 🔵 蓝色系 - 学校/常规
  - 🟢 绿色系 - 居民区/安全
  - 🟠 琥珀色 - 分析/高亮/重点
  - ⚫ 灰色系 - 辅助/文本/分隔

- **布局系统**：
  - 侧边栏：固定宽度 320px，可滚动内容区
  - 主区域：地图填满剩余空间
  - 浮层：弹窗、工具面板采用绝对定位

- **响应式断点**：
  - `sm:` - 小屏幕 (>= 640px)
  - `md:` - 中等屏幕 (>= 768px)
  - `lg:` - 大屏幕 (>= 1024px)

---

## 🔧 配置说明

### nuxt.config.ts
```typescript
export default defineNuxtConfig({
  devtools: { enabled: true },        // 启用 Nuxt DevTools
  ssr: false,                          // 纯客户端渲染
  modules: ['@nuxtjs/tailwindcss'],   // 集成 Tailwind CSS
  devServer: { port: 3000 }           // 开发服务器端口
})
```

### 高德地图 API Key
在 `composables/useAmap.ts` 和 `server/api/*.ts` 中使用了公共 API Key，生产环境建议替换为自定义 Key。

---

## 📝 使用指南

### 1. 查看灾害分布
- 打开页面后，地图将自动加载全球灾害点
- 使用鼠标滚轮缩放地图，拖拽移动视图
- 点击**图例**可切换不同灾害类型的显示/隐藏
- 点击**底图切换**按钮可更改地图样式

### 2. 筛选灾害
- 在左侧边栏选择灾害类型（内涝/地震/火灾）
- 选择严重程度（轻度/中度/严重）
- 列表会实时更新，显示匹配的灾害事件

### 3. 计算影响范围
- 点击侧边栏中的灾害卡片，选中目标灾害
- 地图自动飞行定位到灾害点，弹出详情窗口
- 点击窗口中的**"设为分析目标"**按钮，或在侧边栏点击"分析"按钮
- 设置分析半径（滑动条调节，1-100 km）
- 点击**"计算影响范围"**按钮
- 几秒后，左侧显示分析结果：
  - 📊 影响人口数量
  - 🏥 医院、学校、居民区的数量
  - 📋 受影响设施的详细列表（名称、距离、类型）
  - 地图上红色圆圈标出受影响设施的位置

### 4. 使用辅助工具
- **POI 搜索**：在侧边栏输入关键词，查找兴趣点
- **路径规划**：输入起点和终点，查询最优路径
- **天气查询**：输入城市名，获取当前天气信息

---

## 🧪 常见问题

### Q: 为什么计算影响范围后统计结果都是 0？
**A**: 可能原因：
1. 分析半径太小，缓冲区内没有设施
2. 灾害点位于偏远地区，附近没有城市设施
3. 增大分析半径再尝试
4. 刷新页面重新加载设施数据

### Q: 地图加载缓慢？
**A**: 
- 地图瓦片来自高德公共服务，取决于网络速度
- 首次加载需要初始化大量要素，请耐心等待
- 可切换到更轻量的底图（高德标准图）

### Q: 可以添加自定义灾害数据吗？
**A**: 可以。修改 `server/api/disasters.ts` 中的灾害生成逻辑，或修改 `assets/data/disasters.ts` 添加自定义数据。

### Q: 如何修改设施数据生成范围？
**A**: 在 `server/api/facilities.ts` 中修改 `DEFAULT_CENTERS` 数组，添加或删除目标城市即可。

---

## 📌 开发注意事项

1. **TypeScript 类型**：项目使用严格的 TypeScript，修改代码时注意保持类型安全
2. **响应式状态**：所有地图状态和数据都通过 Vue Composition API（ref/computed）管理
3. **Nuxt 自动导入**：`composables/` 目录下的函数会被 Nuxt 自动导入，无需手动 import
4. **OpenLayers 坐标系**：地图使用 EPSG:3857（Web Mercator），输入输出需要经纬度转换
5. **HMR 开发**：修改代码后页面会自动热更新，无需手动刷新
6. **服务端 API**：`server/api/` 下的文件会自动注册为接口，支持 SSR 调用

---

## 📄 License

MIT License - 仅供学习和研究使用

---

## 📮 项目总结

本项目演示了如何使用现代前端技术栈构建一个完整的 GIS 应用：
- ✅ 地图渲染与交互 (OpenLayers)
- ✅ 空间分析与查询 (缓冲区、坐标变换)
- ✅ 响应式数据管理 (Vue Composition API)
- ✅ 服务端数据聚合 (Nuxt Server API)
- ✅ 美观的 UI 设计 (Tailwind CSS)
- ✅ 全球化数据覆盖 (40+ 城市)
- ✅ 实时代码检查与修复

可以作为学习 **Vue 3 + Nuxt 3 + 地图可视化** 的参考项目，也可以作为应急管理系统的基础框架进行扩展。
