/**
 * 灾害系统类型定义与工具函数
 *
 * 放在 composables/ 中以确保 Nuxt 正确编译 TypeScript 语法
 * (types/ 目录不作为运行时模块处理)
 */

// ======== 类型定义 ========

export interface DisasterProperties {
  id: string
  name: string
  type: 'flood' | 'earthquake' | 'wildfire'
  level: number
  time: string
  description: string
  water_depth?: number
  magnitude?: number
  focal_depth?: number
  burn_area?: number
  wind_direction?: string
  // 实时数据字段
  source?: string
  sourceUrl?: string
  region?: string
  updatedAt?: string
  isReal?: boolean
}

export interface FacilityProperties {
  id: string
  name: string
  type: 'hospital' | 'school' | 'residential'
  population?: number
  address?: string
  region?: string
  source?: string
  updatedAt?: string
  isReal?: boolean
}

export interface DisasterStats {
  flood: number
  wildfire: number
  earthquake: number
}

export interface LevelStats {
  level1: number
  level2: number
  level3: number
  level4: number
}

export interface AnalysisResult {
  hospital: number
  school: number
  residential: number
  total: number
}

export interface EmergencyAdvice {
  level: string
  priority: string[]
  response: string
}

export interface DisasterApiResponse {
  updatedAt: string
  sources: string[]
  total: number
  features: Array<{
    id: string
    properties: DisasterProperties
    coordinates: number[]
  }>
}

export interface FacilityApiResponse {
  updatedAt: string
  source: string
  total: number
  features: Array<{
    id: string
    properties: FacilityProperties
    coordinates: number[]
  }>
}

// ======== 常量映射 ========

export const levelMap: Record<number, { label: string; shortLabel: string; color: string; bgColor: string; lightBg: string }> = {
  1: { label: 'I级（特别严重）', shortLabel: 'I级', color: '#dc2626', bgColor: 'bg-red-600', lightBg: 'bg-red-50 border-red-200' },
  2: { label: 'II级（严重）', shortLabel: 'II级', color: '#ea580c', bgColor: 'bg-orange-600', lightBg: 'bg-orange-50 border-orange-200' },
  3: { label: 'III级（较重）', shortLabel: 'III级', color: '#ca8a04', bgColor: 'bg-yellow-600', lightBg: 'bg-yellow-50 border-yellow-200' },
  4: { label: 'IV级（一般）', shortLabel: 'IV级', color: '#16a34a', bgColor: 'bg-green-600', lightBg: 'bg-green-50 border-green-200' }
}

export const typeMap: Record<string, { label: string; color: string; icon: string; bgColor: string; lightBg: string; metric1: string; metric2: string; metric3: string }> = {
  flood: { label: '暴雨内涝', color: '#3b82f6', icon: 'fa-water', bgColor: 'bg-blue-600', lightBg: 'bg-blue-50 border-blue-200', metric1: '积水深度', metric2: '影响面积', metric3: '持续时间' },
  earthquake: { label: '地震', color: '#dc2626', icon: 'fa-house-crack', bgColor: 'bg-red-600', lightBg: 'bg-red-50 border-red-200', metric1: '震级', metric2: '震源深度', metric3: '烈度' },
  wildfire: { label: '森林火灾', color: '#f97316', icon: 'fa-fire', bgColor: 'bg-orange-600', lightBg: 'bg-orange-50 border-orange-200', metric1: '过火面积', metric2: '风向', metric3: '蔓延速度' },
  hospital: { label: '医院', color: '#ef4444', icon: 'fa-hospital', bgColor: 'bg-red-500', lightBg: 'bg-red-50 border-red-200', metric1: '类型', metric2: '床位', metric3: '级别' },
  school: { label: '学校', color: '#3b82f6', icon: 'fa-school', bgColor: 'bg-blue-500', lightBg: 'bg-blue-50 border-blue-200', metric1: '类型', metric2: '师生', metric3: '级别' },
  residential: { label: '居民区', color: '#10b981', icon: 'fa-house-chimney', bgColor: 'bg-emerald-500', lightBg: 'bg-emerald-50 border-emerald-200', metric1: '类型', metric2: '人口', metric3: '户数' }
}

// ======== 工具函数 ========

export function getSeverity(level: number): string {
  if (level === 1) return '紧急'
  if (level === 2) return '严重'
  if (level === 3) return '关注'
  return '一般'
}

export function magnitudeToLevel(mag: number): number {
  if (mag >= 5.5) return 1
  if (mag >= 4.5) return 2
  if (mag >= 3.5) return 3
  return 4
}

export function rainfallToLevel(mm: number): number {
  if (mm >= 250) return 1
  if (mm >= 100) return 2
  if (mm >= 50) return 3
  return 4
}

export function burnAreaToLevel(ha: number): number {
  if (ha >= 100) return 1
  if (ha >= 50) return 2
  if (ha >= 20) return 3
  return 4
}

export function getEmergencyAdvice(type: string, level: number): EmergencyAdvice {
  const advices: Record<string, Record<number, EmergencyAdvice>> = {
    flood: {
      1: { level: '一级响应', priority: ['人员紧急疏散', '启动排水泵站', '设置临时安置点', '调用抢险队伍'], response: '特大暴雨内涝，立即启动一级应急响应。建议3公里范围内低洼地区居民立即转移至安全地带。' },
      2: { level: '二级响应', priority: ['加强积水监测', '疏导受困车辆', '提醒低洼住户', '准备应急物资'], response: '严重内涝，启动二级应急响应。建议周边单位和居民关注积水变化，做好转移准备。' },
      3: { level: '三级响应', priority: ['疏通排水管网', '设置警示标志', '加强巡逻排查'], response: '中度内涝，启动三级响应。建议交通部门设置警示标志，避免车辆驶入积水路段。' },
      4: { level: '四级响应', priority: ['加强观察监测', '清理排水口'], response: '轻度积水。持续观察天气变化，及时清理排水口，防止积水加深。' }
    },
    earthquake: {
      1: { level: '一级响应', priority: ['紧急疏散撤离', '启动搜救行动', '调集医护力量', '设置临时避难所', '保障通信供电'], response: '强烈地震！立即启动一级响应。组织专业力量开展搜救，周边居民疏散至开阔地带。' },
      2: { level: '二级响应', priority: ['人员疏散撤离', '排查建筑安全', '检查生命线工程'], response: '有感地震，启动二级响应。建议老旧建筑住户撤离，核查桥梁、电力、燃气设施安全。' },
      3: { level: '三级响应', priority: ['加强监测预警', '宣传防震知识', '检查公共设施'], response: '中等地震。加强余震监测，提醒居民注意安全，检查公共建筑受损情况。' },
      4: { level: '四级响应', priority: ['持续监测', '做好记录'], response: '轻微地震，无明显破坏。持续监测余震，做好记录。' }
    },
    wildfire: {
      1: { level: '一级响应', priority: ['人员紧急疏散', '调集专业灭火力量', '设置隔离带', '保障供水供电', '协调航空灭火'], response: '重大森林火灾！启动一级响应。疏散周边居民，组织专业力量全力扑救，协调航空灭火支援。' },
      2: { level: '二级响应', priority: ['组织扑救行动', '疏散周边居民', '设立防火隔离带'], response: '森林火灾，启动二级响应。组织专业和半专业力量扑救，视情况疏散周边居民。' },
      3: { level: '三级响应', priority: ['组织现场扑救', '加强火情监测', '准备应急力量'], response: '中度火情。组织现场扑救，加强风向和火情监测，做好扩大应对准备。' },
      4: { level: '四级响应', priority: ['现场处置', '清理余火', '加强巡查'], response: '小火情。及时扑灭，清理余火，防止死灰复燃。' }
    }
  }
  return advices[type]?.[level] || { level: '关注', priority: ['持续监测'], response: '持续关注该事件发展。' }
}
