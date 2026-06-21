/**
 * 灾害应急监测 WebGIS 系统 - 模拟数据模块
 * 坐标系：WGS84 (EPSG:4326)
 * 中心区域：成都市及周边（约 103.5°E ~ 104.6°E, 30.0°N ~ 31.2°N）
 */

const disasterData = {
  type: "FeatureCollection",
  features: [
    // ===== 暴雨内涝 (flood) =====
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.06, 30.67] },
      properties: { id: 1, type: "flood", name: "天府广场内涝点", level: 2, time: "2024-07-12 06:20", description: "持续强降雨导致广场周边道路积水，最深处约0.6米，交通严重受阻。", water_depth: 0.6 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.15, 30.65] },
      properties: { id: 2, type: "flood", name: "龙泉驿区低洼积水", level: 3, time: "2024-07-12 08:45", description: "老旧小区排水不畅，地下车库倒灌，最深积水达1.2米。", water_depth: 1.2 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.92, 30.58] },
      properties: { id: 3, type: "flood", name: "双流机场路积水", level: 2, time: "2024-07-15 05:10", description: "机场高速辅路积水约0.5米，影响早高峰通行。", water_depth: 0.5 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.05, 30.72] },
      properties: { id: 4, type: "flood", name: "金牛区河道漫溢", level: 1, time: "2024-07-11 22:30", description: "暴雨导致沙河支流漫溢，周边多个小区一楼进水，积水最深1.8米。", water_depth: 1.8 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.85, 30.75] },
      properties: { id: 5, type: "flood", name: "温江区农田内涝", level: 4, time: "2024-07-16 14:00", description: "农田排水渠漫顶，约200亩农田受淹，积水深度0.3米。", water_depth: 0.3 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.25, 30.55] },
      properties: { id: 6, type: "flood", name: "简阳市桥洞积水", level: 3, time: "2024-07-14 07:50", description: "铁路桥洞积水严重，小型车辆无法通行，积水深度1.0米。", water_depth: 1.0 }
    },

    // ===== 地震 (earthquake) =====
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.65, 30.95] },
      properties: { id: 7, type: "earthquake", name: "都江堰市地震", level: 2, time: "2024-06-18 03:42", description: "有明显震感，部分老旧房屋出现裂缝，暂无人员伤亡报告。", magnitude: 4.5, focal_depth: 10 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.45, 30.35] },
      properties: { id: 8, type: "earthquake", name: "仁寿县地震", level: 3, time: "2024-05-22 11:15", description: "震感明显，山区有少量落石，通讯短暂中断。", magnitude: 4.1, focal_depth: 15 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.45, 30.55] },
      properties: { id: 9, type: "earthquake", name: "大邑县地震", level: 4, time: "2024-08-05 19:28", description: "轻微震感，居民反馈窗户晃动，无财产损失。", magnitude: 3.2, focal_depth: 8 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.35, 30.85] },
      properties: { id: 10, type: "earthquake", name: "青白江区地震", level: 2, time: "2024-04-10 06:05", description: "清晨有感地震，部分高层住户被摇醒，电梯暂时停运。", magnitude: 4.8, focal_depth: 12 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.75, 30.25] },
      properties: { id: 11, type: "earthquake", name: "新津区地震", level: 3, time: "2024-09-01 13:50", description: "中等强度地震，工厂部分设备移位，已启动应急排查。", magnitude: 4.3, focal_depth: 18 }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.55, 30.45] },
      properties: { id: 12, type: "earthquake", name: "资阳市雁江区地震", level: 1, time: "2024-03-28 21:33", description: "较强地震，部分房屋受损，已转移安置群众约500人。", magnitude: 5.4, focal_depth: 9 }
    },

    // ===== 森林火灾 (wildfire) =====
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.20, 30.80] },
      properties: { id: 13, type: "wildfire", name: "龙泉山城市森林公园火情", level: 2, time: "2024-08-03 14:20", description: "高温干燥引发灌木丛起火，过火面积约45公顷，风向东南。", burn_area: 45, wind_direction: "东南风" }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.55, 30.85] },
      properties: { id: 14, type: "wildfire", name: "崇州市林区火情", level: 3, time: "2024-08-12 11:05", description: "针叶林地表火蔓延至树冠，过火面积约80公顷，扑救难度较大。", burn_area: 80, wind_direction: "北风" }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.40, 30.60] },
      properties: { id: 15, type: "wildfire", name: "金堂县丘陵火情", level: 1, time: "2024-07-25 16:45", description: "持续高温导致大面积山火，过火面积超200公顷，已出动直升机救援。", burn_area: 200, wind_direction: "西南风" }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.35, 30.65] },
      properties: { id: 16, type: "wildfire", name: "邛崃市竹林火情", level: 4, time: "2024-09-10 10:30", description: "村民焚烧秸秆引发周边竹林起火，过火面积约8公顷，已控制。", burn_area: 8, wind_direction: "东风" }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [103.95, 30.45] },
      properties: { id: 17, type: "wildfire", name: "双流区林地边缘火情", level: 3, time: "2024-08-18 13:15", description: "林地边缘杂草起火，威胁附近农家乐，过火面积约35公顷。", burn_area: 35, wind_direction: "南风" }
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [104.10, 30.90] },
      properties: { id: 18, type: "wildfire", name: "新都区区界林火", level: 2, time: "2024-07-08 09:50", description: "电力线路老化引燃林下可燃物，过火面积约55公顷，火势已控制。", burn_area: 55, wind_direction: "西北风" }
    }
  ]
};

const facilityData = {
  type: "FeatureCollection",
  features: [
    // 医院
    { type: "Feature", geometry: { type: "Point", coordinates: [104.06, 30.67] }, properties: { id: 101, type: "hospital", name: "华西医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.08, 30.66] }, properties: { id: 102, type: "hospital", name: "四川省人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.05, 30.69] }, properties: { id: 103, type: "hospital", name: "成都市第三人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.12, 30.65] }, properties: { id: 104, type: "hospital", name: "龙泉驿区第一人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.90, 30.58] }, properties: { id: 105, type: "hospital", name: "双流区中医医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.65, 30.95] }, properties: { id: 106, type: "hospital", name: "都江堰市人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.35, 30.85] }, properties: { id: 107, type: "hospital", name: "青白江区人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.45, 30.35] }, properties: { id: 108, type: "hospital", name: "仁寿县人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.85, 30.75] }, properties: { id: 109, type: "hospital", name: "温江区人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.55, 30.45] }, properties: { id: 110, type: "hospital", name: "资阳市第一人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.75, 30.25] }, properties: { id: 111, type: "hospital", name: "新津区人民医院" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.25, 30.55] }, properties: { id: 112, type: "hospital", name: "简阳市人民医院" } },

    // 学校
    { type: "Feature", geometry: { type: "Point", coordinates: [104.07, 30.66] }, properties: { id: 201, type: "school", name: "四川大学（华西校区）" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.00, 30.63] }, properties: { id: 202, type: "school", name: "成都七中（林荫校区）" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.10, 30.70] }, properties: { id: 203, type: "school", name: "电子科技大学" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.18, 30.62] }, properties: { id: 204, type: "school", name: "四川师范大学" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.95, 30.60] }, properties: { id: 205, type: "school", name: "双流中学" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.70, 30.90] }, properties: { id: 206, type: "school", name: "都江堰中学" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.30, 30.80] }, properties: { id: 207, type: "school", name: "青白江大弯中学" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.40, 30.60] }, properties: { id: 208, type: "school", name: "邛崃市第一中学" } },

    // 居民区/安置点
    { type: "Feature", geometry: { type: "Point", coordinates: [104.04, 30.68] }, properties: { id: 301, type: "residential", name: "锦江区春熙路社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.09, 30.64] }, properties: { id: 302, type: "residential", name: "成华区万年场社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.93, 30.57] }, properties: { id: 303, type: "residential", name: "双流区东升街道社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.16, 30.66] }, properties: { id: 304, type: "residential", name: "龙泉驿区十陵社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.84, 30.74] }, properties: { id: 305, type: "residential", name: "温江区柳城街道社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.26, 30.54] }, properties: { id: 306, type: "residential", name: "简阳市射洪坝社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.64, 30.94] }, properties: { id: 307, type: "residential", name: "都江堰市灌口社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.46, 30.36] }, properties: { id: 308, type: "residential", name: "仁寿县文林社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.36, 30.84] }, properties: { id: 309, type: "residential", name: "青白江区大弯社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.56, 30.46] }, properties: { id: 310, type: "residential", name: "资阳市雁江社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.76, 30.26] }, properties: { id: 311, type: "residential", name: "新津区五津社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [103.46, 30.56] }, properties: { id: 312, type: "residential", name: "邛崃市临邛社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.06, 30.62] }, properties: { id: 313, type: "residential", name: "武侯区玉林社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.02, 30.70] }, properties: { id: 314, type: "residential", name: "金牛区荷花池社区" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [104.14, 30.60] }, properties: { id: 315, type: "residential", name: "高新区桂溪社区" } }
  ]
};

// 辅助：等级映射
const levelMap = {
  1: { label: "I级（特别严重）", color: "#dc2626" },
  2: { label: "II级（严重）", color: "#ea580c" },
  3: { label: "III级（较重）", color: "#ca8a04" },
  4: { label: "IV级（一般）", color: "#16a34a" }
};

const typeMap = {
  flood: { label: "暴雨内涝", color: "#3b82f6", icon: "fa-water" },
  earthquake: { label: "地震", color: "#dc2626", icon: "fa-house-crack" },
  wildfire: { label: "森林火灾", color: "#f97316", icon: "fa-fire" },
  hospital: { label: "医院", color: "#ef4444", icon: "fa-hospital" },
  school: { label: "学校", color: "#3b82f6", icon: "fa-school" },
  residential: { label: "居民区", color: "#10b981", icon: "fa-house-chimney" }
};
