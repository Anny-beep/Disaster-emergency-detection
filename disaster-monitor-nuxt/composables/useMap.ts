import { ref, shallowRef } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import OSM from 'ol/source/OSM'
import XYZ from 'ol/source/XYZ'
import VectorSource from 'ol/source/Vector'
import { fromLonLat, toLonLat } from 'ol/proj'
import { Style, Fill, Stroke, RegularShape, Circle as CircleStyle, Text } from 'ol/style'
import Overlay from 'ol/Overlay'
import Zoom from 'ol/control/Zoom'
import Attribution from 'ol/control/Attribution'
import ScaleLine from 'ol/control/ScaleLine'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Circle from 'ol/geom/Circle'
import LineString from 'ol/geom/LineString'
import { typeMap } from '~/composables/disaster'
import type { AmapPOI, AmapRoute } from '~/composables/useAmap'
import 'ol/ol.css'

const CENTER = [104.06, 30.67]

function disasterStyle(feature: any) {
  const type = feature.get('type')
  const level = feature.get('level') || 4
  const info = typeMap[type] || typeMap.flood
  let radius = 8 + (4 - level) * 2
  const value = feature.get('water_depth') || feature.get('magnitude') || feature.get('burn_area') || 0
  radius += Math.min(value / 3, 1) * 4
  return new Style({
    image: new CircleStyle({
      radius,
      fill: new Fill({ color: info.color + 'aa' }),
      stroke: new Stroke({ color: info.color, width: 2 })
    })
  })
}

function facilityStyle(feature: any) {
  const info = typeMap[feature.get('type')] || { color: '#6b7280' }
  return new Style({
    image: new RegularShape({
      radius: 8,
      points: 3,
      rotation: Math.PI / 2,
      fill: new Fill({ color: info.color + 'cc' }),
      stroke: new Stroke({ color: info.color, width: 2 })
    })
  })
}

export function useMap() {
  const map = shallowRef<Map | null>(null)
  const clickedFeature = ref<any>(null)
  // 影响统计：设施数量 + 影响人口 + 受影响设施名称
  const analysisResult = ref<{
    hospital: number;
    school: number;
    residential: number;
    population: number;
    total: number;
    details: Array<{ name: string; type: string; distance: number }>;
    radius: number;
    hasFacilities: boolean;
  } | null>(null)
  const mouseCoordinate = ref<{ lon: number; lat: number } | null>(null)

  const layers = shallowRef<Record<string, any>>({})
  const sources = shallowRef<Record<string, any>>({})

  function initMap(mapEl: HTMLElement, popupEl: HTMLElement) {
    if (typeof window === 'undefined' || map.value) return

    const disasterSource = new VectorSource()
    const facilitySource = new VectorSource()
    const bufferSource = new VectorSource()
    const affectedSource = new VectorSource() // 受影响设施高亮
    const poiSource = new VectorSource()
    const routeSource = new VectorSource()
    const markerSource = new VectorSource()

    const floodLayer = new VectorLayer({
      source: disasterSource,
      properties: { layerKey: 'disaster' },
      style: (f: any) => (f.get('type') !== 'flood' ? undefined : disasterStyle(f)),
      zIndex: 5
    })
    const fireLayer = new VectorLayer({
      source: disasterSource,
      properties: { layerKey: 'disaster' },
      style: (f: any) => (f.get('type') !== 'wildfire' ? undefined : disasterStyle(f)),
      zIndex: 5
    })
    const quakeLayer = new VectorLayer({
      source: disasterSource,
      properties: { layerKey: 'disaster' },
      style: (f: any) => (f.get('type') !== 'earthquake' ? undefined : disasterStyle(f)),
      zIndex: 5
    })
    const facLayer = new VectorLayer({ source: facilitySource, style: facilityStyle, zIndex: 4, properties: { layerKey: 'facility' } })
    const bufferLayer = new VectorLayer({
      source: bufferSource,
      style: new Style({
        fill: new Fill({ color: 'rgba(220,38,38,0.08)' }),
        stroke: new Stroke({ color: '#dc2626', width: 2, lineDash: [6, 4] })
      }),
      zIndex: 2
    })
    // 受影响设施高亮图层：红色大圆 + 名称
    const affectedLayer = new VectorLayer({
      source: affectedSource,
      properties: { layerKey: 'affected' },
      style: (f: any) => {
        const typeNameMap: Record<string, string> = { hospital: '医院', school: '学校', residential: '居民区' }
        const t = f.get('type') || 'residential'
        const name = (f.get('name') || typeNameMap[t]) as string
        return new Style({
          image: new CircleStyle({
            radius: 12,
            fill: new Fill({ color: 'rgba(220, 38, 38, 0.9)' }),
            stroke: new Stroke({ color: '#fff', width: 3 })
          }),
          text: new Text({
            text: name.slice(0, 10),
            offsetY: -20,
            font: 'bold 11px sans-serif',
            fill: new Fill({ color: '#991b1b' }),
            stroke: new Stroke({ color: '#fff', width: 3 })
          })
        })
      },
      zIndex: 9
    })
    const poiLayer = new VectorLayer({
      source: poiSource,
      properties: { layerKey: 'poi' },
      style: (feature: any) => new Style({
        image: new CircleStyle({
          radius: 10,
          fill: new Fill({ color: 'rgba(59, 130, 246, 0.9)' }),
          stroke: new Stroke({ color: '#fff', width: 2 })
        }),
        text: new Text({
          text: feature.get('name')?.slice(0, 8) || '',
          offsetY: -18,
          font: 'bold 11px sans-serif',
          fill: new Fill({ color: '#1e3a8a' }),
          stroke: new Stroke({ color: '#fff', width: 3 })
        })
      }),
      zIndex: 6
    })
    const routeLayer = new VectorLayer({
      source: routeSource,
      properties: { layerKey: 'route' },
      style: new Style({
        stroke: new Stroke({ color: '#059669', width: 6 })
      }),
      zIndex: 7
    })
    const markerLayer = new VectorLayer({
      source: markerSource,
      properties: { layerKey: 'marker' },
      style: (feature: any) => new Style({
        image: new CircleStyle({
          radius: 8,
          fill: new Fill({ color: feature.get('color') || '#f59e0b' }),
          stroke: new Stroke({ color: '#fff', width: 2 })
        }),
        text: new Text({
          text: feature.get('label') || '',
          offsetY: -16,
          font: 'bold 12px sans-serif',
          fill: new Fill({ color: '#78350f' }),
          stroke: new Stroke({ color: '#fff', width: 3 })
        })
      }),
      zIndex: 8
    })

    const basemapLayers = [
      new TileLayer({ source: new XYZ({ url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', attributions: '&copy; 高德地图' }), visible: true }),
      new TileLayer({ source: new XYZ({ url: 'https://webst0{1-4}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}', attributions: '&copy; 高德地图' }), visible: false }),
      new TileLayer({ source: new XYZ({ url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}', attributions: '&copy; 高德地图' }), visible: false }),
      new TileLayer({ source: new OSM(), visible: false }),
      new TileLayer({ source: new XYZ({ url: 'https://{a-d}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', attributions: '&copy; OpenStreetMap & CARTO' }), visible: false }),
      new TileLayer({ source: new XYZ({ url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attributions: '&copy; Esri' }), visible: false })
    ]

    const popupOverlay = new Overlay({ element: popupEl, positioning: 'top-center', offset: [0, -10], stopEvent: true })

    const olMap = new Map({
      target: mapEl,
      view: new View({ center: fromLonLat(CENTER), zoom: 10, minZoom: 6, maxZoom: 18 }),
      layers: [...basemapLayers, facLayer, poiLayer, routeLayer, markerLayer, floodLayer, fireLayer, quakeLayer, bufferLayer, affectedLayer],
      controls: [new Zoom(), new Attribution({ collapsible: true }), new ScaleLine()],
      overlays: [popupOverlay]
    })

    const HIT_TOLERANCE = 10

    olMap.on('click', (evt: any) => {
      const clickedInOverlay = evt.originalEvent?.target?.closest?.('.ol-overlay-container')
      if (clickedInOverlay) return
      clickedFeature.value = null
      popupOverlay.setPosition(undefined)
      const feature = olMap.forEachFeatureAtPixel(
        evt.pixel,
        (f: any) => f,
        {
          hitTolerance: HIT_TOLERANCE,
          layerFilter: (l: any) => {
            const key = l.get('layerKey')
            return key === 'disaster' || key === 'facility' || key === 'poi' || key === 'marker'
          }
        }
      )
      if (feature) {
        clickedFeature.value = feature
        popupOverlay.setPosition(evt.coordinate)
      }
    })

    olMap.on('pointermove', (evt: any) => {
      const pixel = olMap.getEventPixel(evt.originalEvent)
      const hit = olMap.hasFeatureAtPixel(pixel, {
        hitTolerance: HIT_TOLERANCE,
        layerFilter: (l: any) => {
          const key = l.get('layerKey')
          return key === 'disaster' || key === 'facility' || key === 'poi' || key === 'marker'
        }
      })
      olMap.getTargetElement().style.cursor = hit ? 'pointer' : ''
      const coord = evt.coordinate
      if (coord) {
        const [lon, lat] = toLonLat(coord)
        mouseCoordinate.value = { lon, lat }
      }
    })

    map.value = olMap
    sources.value = { disaster: disasterSource, facility: facilitySource, buffer: bufferSource, affected: affectedSource, poi: poiSource, route: routeSource, marker: markerSource }
    layers.value = { flood: floodLayer, fire: fireLayer, quake: quakeLayer, facility: facLayer, buffer: bufferLayer, affected: affectedLayer, poi: poiLayer, route: routeLayer, marker: markerLayer, basemaps: basemapLayers }
    // 确保容器尺寸正确：在多个 tick 后触发 updateSize
    for (const delay of [0, 50, 200, 500, 1000]) {
      setTimeout(() => olMap.updateSize(), delay)
    }
  }

  function renderFeatures(list: any[], sourceKey: 'disaster' | 'facility') {
    const src = sources.value[sourceKey]
    if (!src) return
    src.clear()
    if (!Array.isArray(list) || list.length === 0) {
      if (map.value) map.value.render()
      return
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const f of list) {
      if (!f?.coordinates || !Array.isArray(f.coordinates) || f.coordinates.length < 2) continue
      let proj: number[]
      try {
        proj = fromLonLat(f.coordinates)
      } catch {
        continue
      }
      const feature = new Feature({
        geometry: new Point(proj),
        ...(f.properties || {}),
        id: f.id
      })
      src.addFeature(feature)
      if (proj[0] < minX) minX = proj[0]
      if (proj[1] < minY) minY = proj[1]
      if (proj[0] > maxX) maxX = proj[0]
      if (proj[1] > maxY) maxY = proj[1]
    }
    // 首次渲染时自动适配视图到要素范围
    if (minX < Infinity && map.value) {
      const view = map.value.getView()
      const currentZoom = view.getZoom() ?? 10
      if (currentZoom <= 10 && sourceKey === 'disaster') {
        try {
          view.fit([minX, minY, maxX, maxY], { duration: 600, padding: [100, 340, 100, 100], maxZoom: 7 })
        } catch {}
      }
    }
    if (map.value) map.value.render()
  }

  function setDisasterFeatures(features: any[]) {
    renderFeatures(features, 'disaster')
  }

  function setFacilityFeatures(features: any[]) {
    renderFeatures(features, 'facility')
  }

  function toggleLayer(name: string, visible: boolean) {
    if (name === 'heatmap' && !layers.value.heatmap) {
      import('ol/layer/Heatmap').then(({ default: Heatmap }) => {
        const disasterSource = sources.value.disaster
        if (!disasterSource || !map.value) return
        const heatmapLayer = new Heatmap({
          source: disasterSource,
          radius: 25,
          weight: (f: any) => 1 - ((f.get('level') || 4) - 1) / 3,
          zIndex: 6,
          visible
        })
        map.value.addLayer(heatmapLayer)
        layers.value.heatmap = heatmapLayer
      })
      return
    }
    const l = layers.value[name]
    if (l?.setVisible) l.setVisible(visible)
  }

  function switchBasemap(index: number) {
    const basemaps = layers.value.basemaps as any[]
    if (!basemaps) return
    basemaps.forEach((layer: any, i: number) => layer.setVisible(i === index))
  }

  function resetView() {
    const m = map.value
    if (!m) return
    m.getView().animate({ center: fromLonLat(CENTER), zoom: 10, duration: 800 })
    clearBufferAnalysis()
  }

  function runBufferAnalysis(feature: any, radiusKm: number) {
    const m = map.value
    const bufferSource = sources.value?.buffer
    const affectedSource = sources.value?.affected
    if (!m || !bufferSource || !affectedSource || !feature) return

    // 1) 确定中心点（投影坐标系）
    let center: number[] | undefined
    if (feature?.coordinates && Array.isArray(feature.coordinates) && feature.coordinates.length === 2) {
      const [lon, lat] = feature.coordinates
      if (Math.abs(lon) <= 180 && Math.abs(lat) <= 90) {
        center = fromLonLat(feature.coordinates)
      } else {
        center = feature.coordinates
      }
    } else if (feature?.getGeometry) {
      const geom = feature.getGeometry()
      if (geom?.getCoordinates) {
        const c = geom.getCoordinates()
        if (Array.isArray(c) && c.length === 2) center = c
      }
    }
    if (!center) return

    // 2) 绘制缓冲圆
    const radiusM = Math.max(100, radiusKm * 1000)
    const circle = new Circle(center, radiusM)
    bufferSource.clear()
    affectedSource.clear()
    bufferSource.addFeature(new Feature({ geometry: circle, type: 'buffer' }))

    // 3) 统计设施 —— 用 getFeatures() 直接遍历（不依赖空间索引）
    const counts: Record<string, number> = { hospital: 0, school: 0, residential: 0 }
    let population = 0
    const details: Array<{ name: string; type: string; distance: number }> = []
    const typeNameMap: Record<string, string> = { hospital: '医院', school: '学校', residential: '居民区' }
    const facilitySource = sources.value?.facility
    if (facilitySource) {
      const allFeatures = facilitySource.getFeatures()
      for (const ff of allFeatures) {
        const fg = ff.getGeometry()
        if (!fg) continue
        const fc = fg.getCoordinates?.()
        if (!fc || !Array.isArray(fc) || fc.length < 2) continue
        if (circle.intersectsCoordinate(fc)) {
          const t = ff.get('type')
          if (t === 'hospital' || t === 'school' || t === 'residential') {
            counts[t]++
            // 累加居民区人口
            if (t === 'residential') {
              const pop = ff.get('population')
              if (typeof pop === 'number' && pop > 0) population += pop
              else population += 1500
            }
            // 收集受影响设施信息
            const name = ff.get('name') || (typeNameMap[t] + counts[t])
            // 计算距离（米）：用欧几里得距离近似
            const dx = fc[0] - center[0]
            const dy = fc[1] - center[1]
            const distanceM = Math.sqrt(dx * dx + dy * dy)
            if (details.length < 15) {
              details.push({ name, type: t, distance: Math.round(distanceM / 100) / 10 })
            }
            // 在地图上高亮显示：添加到 affectedSource
            const affectedFeature = new Feature({
              geometry: new Point(fc),
              type: t,
              name: name
            })
            affectedSource.addFeature(affectedFeature)
          }
        }
      }
    }

    const total = counts.hospital + counts.school + counts.residential
    analysisResult.value = {
      hospital: counts.hospital,
      school: counts.school,
      residential: counts.residential,
      population,
      total,
      details,
      radius: radiusKm,
      hasFacilities: facilitySource ? facilitySource.getFeatures().length > 0 : false
    }

    // 4) 根据半径动态计算 maxZoom，让视图更合理
    //   1km → zoom=13（街道级）, 10km → zoom=10（区级）, 50km → zoom=8（城市级）
    const maxZoom = Math.max(7, Math.min(13, Math.round(13 - Math.log2(radiusKm) * 1.5)))

    // 使用合理的 padding，考虑左侧侧边栏，让圆形区域在侧边栏右侧完整显示
    m.getView().fit(circle.getExtent(), {
      duration: 1000,
      padding: [60, 60, 60, 340], // 顶部, 右侧, 底部, 左侧(考虑侧边栏)
      maxZoom
    })
  }

  function clearBufferAnalysis() {
    sources.value.buffer?.clear()
    sources.value.affected?.clear()
    analysisResult.value = null
  }

  function flyTo(coordinate: number[]) {
    const m = map.value
    if (!m || !coordinate) return
    m.getView().animate({ center: fromLonLat(coordinate), zoom: 13, duration: 600 })
  }

  // 渲染 POI 搜索结果
  function renderPOIs(pois: AmapPOI[]) {
    const src = sources.value.poi
    if (!src) return
    src.clear()
    if (!pois || !pois.length) return
    for (const p of pois) {
      if (!p.location || !p.location[0] || !p.location[1]) continue
      const f = new Feature({
        geometry: new Point(fromLonLat(p.location)),
        ...p,
        poiType: p.type,
        type: 'poi',
        location: p.location
      })
      src.addFeature(f)
    }
    if (src.getFeatures().length > 0) {
      const extent = src.getExtent()
      if (extent && map.value) {
        map.value.getView().fit(extent, { duration: 600, padding: [120, 120, 120, 320], maxZoom: 15 })
      }
    }
  }

  // 渲染路径规划
  function renderRoute(route: AmapRoute | null) {
    const src = sources.value.route
    const mk = sources.value.marker
    if (!src || !mk) return
    src.clear()
    mk.clear()
    if (!route?.path?.length) return
    const projected = route.path.map((c: number[]) => fromLonLat(c))
    src.addFeature(new Feature({ geometry: new LineString(projected), type: 'route' }))
    // 起点和终点标记
    const start = route.path[0]
    const end = route.path[route.path.length - 1]
    if (start) mk.addFeature(new Feature({ geometry: new Point(fromLonLat(start)), label: '起点', color: '#22c55e', type: 'marker' }))
    if (end) mk.addFeature(new Feature({ geometry: new Point(fromLonLat(end)), label: '终点', color: '#ef4444', type: 'marker' }))
    // 自动缩放适应路径范围
    if (map.value) {
      const extent = src.getExtent()
      if (extent && extent[0] !== Infinity) {
        map.value.getView().fit(extent, { duration: 600, padding: [120, 120, 120, 320], maxZoom: 14 })
      }
    }
  }

  // 添加单个标记点
  function renderMarker(coordinate: number[], label: string, color?: string) {
    const mk = sources.value.marker
    if (!mk) return
    mk.addFeature(new Feature({ geometry: new Point(fromLonLat(coordinate)), label, color: color || '#f59e0b', type: 'marker' }))
  }

  // 清除搜索相关标记（POI、路径、标记）
  function clearSearchLayers() {
    sources.value.poi?.clear()
    sources.value.route?.clear()
    sources.value.marker?.clear()
  }

  return {
    map,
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
  }
}
