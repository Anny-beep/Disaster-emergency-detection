/**
 * 灾害应急监测 WebGIS 系统 - 主应用逻辑
 * 技术栈：OpenLayers 8.2 + Vanilla JS + Tailwind CSS
 */

(function() {
  'use strict';

  // ==================== 全局变量 ====================
  let map;
  let disasterSource, facilitySource, bufferSource;
  let floodLayer, fireLayer, quakeLayer, facilityLayer, bufferLayer, heatmapLayer;
  let selectedFeature = null;
  let popupOverlay;

  const CENTER_COORD = [104.06, 30.67]; // 成都市中心
  const geojsonFormat = new ol.format.GeoJSON({
    featureProjection: 'EPSG:3857'
  });

  // ==================== 初始化入口 ====================
  document.addEventListener('DOMContentLoaded', function() {
    initMap();
    initLayers();
    initInteractions();
    initUI();
    updateStats();
    renderDisasterList();
    startClock();
  });

  // ==================== 地图初始化 ====================
  function initMap() {
    // 底图1：OpenStreetMap
    const osmLayer = new ol.layer.Tile({
      source: new ol.source.OSM(),
      title: 'OSM',
      visible: true
    });

    // 底图2：CartoDB 深色
    const cartoLayer = new ol.layer.Tile({
      source: new ol.source.XYZ({
        url: 'https://{a-d}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        attributions: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      }),
      title: 'CartoDB',
      visible: false
    });

    // 底图3：ArcGIS 卫星影像
    const satelliteLayer = new ol.layer.Tile({
      source: new ol.source.XYZ({
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attributions: 'Tiles &copy; Esri'
      }),
      title: 'Satellite',
      visible: false
    });

    map = new ol.Map({
      target: 'map',
      layers: [osmLayer, cartoLayer, satelliteLayer],
      view: new ol.View({
        center: ol.proj.fromLonLat(CENTER_COORD),
        zoom: 10,
        minZoom: 8,
        maxZoom: 16
      }),
      controls: [
        new ol.control.Zoom(),
        new ol.control.Attribution({ collapsible: true }),
        new ol.control.ScaleLine({ units: 'metric' })
      ]
    });

    // 附加底图引用便于切换
    map.basemaps = { osm: osmLayer, carto: cartoLayer, satellite: satelliteLayer };
  }

  // ==================== 图层初始化 ====================
  function initLayers() {
    // -- 数据源 --
    disasterSource = new ol.source.Vector({
      features: geojsonFormat.readFeatures(disasterData)
    });
    facilitySource = new ol.source.Vector({
      features: geojsonFormat.readFeatures(facilityData)
    });
    bufferSource = new ol.source.Vector();

    // -- 样式函数：灾害点 --
    function disasterStyleFn(feature) {
      const type = feature.get('type');
      const level = feature.get('level') || 4;
      const info = typeMap[type] || typeMap.flood;

      // 基础半径按等级
      let radius = 6;
      if (level === 1) radius = 14;
      else if (level === 2) radius = 11;
      else if (level === 3) radius = 8;

      // 按具体指标微调
      if (type === 'earthquake') {
        const mag = feature.get('magnitude') || 3;
        radius = Math.max(6, (mag - 2) * 4);
      } else if (type === 'flood') {
        const depth = feature.get('water_depth') || 0;
        radius = Math.max(5, depth * 5 + 4);
      } else if (type === 'wildfire') {
        const area = feature.get('burn_area') || 0;
        radius = Math.max(6, Math.sqrt(area) * 0.8);
      }

      return new ol.style.Style({
        image: new ol.style.Circle({
          fill: new ol.style.Fill({ color: info.color }),
          stroke: new ol.style.Stroke({ color: '#ffffff', width: 2 }),
          radius: radius
        })
      });
    }

    // -- 样式函数：设施点（三角形） --
    function facilityStyleFn(feature) {
      const ftype = feature.get('type');
      const info = typeMap[ftype] || typeMap.residential;
      return new ol.style.Style({
        image: new ol.style.RegularShape({
          fill: new ol.style.Fill({ color: info.color }),
          stroke: new ol.style.Stroke({ color: '#ffffff', width: 1.5 }),
          points: 3,
          radius: 7,
          rotation: 0,
          angle: 0
        })
      });
    }

    // -- 图层创建（共享 source，style 过滤类型） --
    floodLayer = new ol.layer.Vector({
      source: disasterSource,
      style: function(f) { return f.get('type') === 'flood' ? disasterStyleFn(f) : null; },
      zIndex: 6
    });
    fireLayer = new ol.layer.Vector({
      source: disasterSource,
      style: function(f) { return f.get('type') === 'wildfire' ? disasterStyleFn(f) : null; },
      zIndex: 6
    });
    quakeLayer = new ol.layer.Vector({
      source: disasterSource,
      style: function(f) { return f.get('type') === 'earthquake' ? disasterStyleFn(f) : null; },
      zIndex: 6
    });
    facilityLayer = new ol.layer.Vector({
      source: facilitySource,
      style: facilityStyleFn,
      zIndex: 4
    });
    heatmapLayer = new ol.layer.Heatmap({
      source: disasterSource,
      blur: 20,
      radius: 14,
      weight: function(f) {
        const level = f.get('level') || 4;
        return (5 - level) * 0.22; // 1级≈0.88, 4级≈0.22
      },
      visible: false,
      zIndex: 3
    });
    bufferLayer = new ol.layer.Vector({
      source: bufferSource,
      style: new ol.style.Style({
        fill: new ol.style.Fill({ color: 'rgba(220, 38, 38, 0.12)' }),
        stroke: new ol.style.Stroke({
          color: '#dc2626',
          width: 2.5,
          lineDash: [8, 4]
        })
      }),
      zIndex: 10
    });

    // 添加到地图（注意顺序：底图已在 initMap 中添加）
    map.addLayer(heatmapLayer);
    map.addLayer(facilityLayer);
    map.addLayer(floodLayer);
    map.addLayer(fireLayer);
    map.addLayer(quakeLayer);
    map.addLayer(bufferLayer);
  }

  // ==================== 交互初始化 ====================
  function initInteractions() {
    // 弹窗覆盖层
    popupOverlay = new ol.Overlay({
      element: document.getElementById('popup'),
      positioning: 'bottom-center',
      stopEvent: true,
      offset: [0, -12]
    });
    map.addOverlay(popupOverlay);

    // 点击查询
    map.on('singleclick', function(evt) {
      const feature = map.forEachFeatureAtPixel(evt.pixel, function(f) {
        return f;
      }, {
        layerFilter: function(layer) {
          return layer === floodLayer || layer === fireLayer || layer === quakeLayer || layer === facilityLayer;
        }
      });

      if (feature) {
        showPopup(feature, evt.coordinate);
      } else {
        hidePopup();
      }
    });

    // 鼠标指针样式
    map.on('pointermove', function(evt) {
      const pixel = map.getEventPixel(evt.originalEvent);
      const hit = map.hasFeatureAtPixel(pixel, {
        layerFilter: function(layer) {
          return layer === floodLayer || layer === fireLayer || layer === quakeLayer || layer === facilityLayer;
        }
      });
      map.getTargetElement().style.cursor = hit ? 'pointer' : '';
    });

    // 关闭弹窗
    document.getElementById('popup-close').addEventListener('click', hidePopup);
  }

  // ==================== UI 初始化与事件绑定 ====================
  function initUI() {
    // 图层显隐控制
    document.querySelectorAll('.layer-toggle').forEach(function(cb) {
      cb.addEventListener('change', function() {
        const name = this.dataset.layer;
        let targetLayer;
        if (name === 'flood') targetLayer = floodLayer;
        else if (name === 'wildfire') targetLayer = fireLayer;
        else if (name === 'earthquake') targetLayer = quakeLayer;
        else if (name === 'facility') targetLayer = facilityLayer;
        else if (name === 'heatmap') targetLayer = heatmapLayer;
        if (targetLayer) targetLayer.setVisible(this.checked);
      });
    });

    // 属性筛选
    document.getElementById('btn-filter').addEventListener('click', applyFilter);
    document.getElementById('btn-reset').addEventListener('click', function() {
      document.getElementById('filter-type').value = 'all';
      document.getElementById('filter-level').value = 'all';
      applyFilter();
    });

    // 缓冲区分析
    document.getElementById('buffer-radius').addEventListener('input', function() {
      document.getElementById('radius-value').textContent = this.value + ' km';
    });
    document.getElementById('btn-buffer').addEventListener('click', runBufferAnalysis);
    document.getElementById('btn-clear-buffer').addEventListener('click', clearBufferAnalysis);

    // 地图工具
    document.getElementById('btn-basemap').addEventListener('click', function() {
      document.getElementById('basemap-panel').classList.toggle('hidden');
    });
    document.querySelectorAll('.basemap-option').forEach(function(el) {
      el.addEventListener('click', function() {
        const type = this.dataset.type;
        map.basemaps.osm.setVisible(type === 'osm');
        map.basemaps.carto.setVisible(type === 'carto');
        map.basemaps.satellite.setVisible(type === 'satellite');
        document.getElementById('basemap-panel').classList.add('hidden');
      });
    });
    document.getElementById('btn-fullscreen').addEventListener('click', function() {
      const el = document.getElementById('map');
      if (!document.fullscreenElement) {
        el.requestFullscreen().catch(function() {});
      } else {
        document.exitFullscreen();
      }
    });
    document.getElementById('btn-reset-view').addEventListener('click', function() {
      map.getView().animate({ center: ol.proj.fromLonLat(CENTER_COORD), zoom: 10, duration: 800 });
    });
  }

  // ==================== 统计更新 ====================
  function updateStats() {
    let cFlood = 0, cFire = 0, cQuake = 0;
    disasterSource.forEachFeature(function(f) {
      const t = f.get('type');
      if (t === 'flood') cFlood++;
      else if (t === 'wildfire') cFire++;
      else if (t === 'earthquake') cQuake++;
    });
    document.getElementById('count-flood').textContent = cFlood;
    document.getElementById('count-fire').textContent = cFire;
    document.getElementById('count-quake').textContent = cQuake;
  }

  // ==================== 灾害列表渲染 ====================
  function renderDisasterList() {
    const container = document.getElementById('disaster-list');
    container.innerHTML = '';

    disasterSource.forEachFeature(function(f) {
      const p = f.getProperties();
      const tInfo = typeMap[p.type];
      const lInfo = levelMap[p.level];

      const item = document.createElement('div');
      item.className = 'disaster-item p-2 rounded border border-gray-200 bg-white';
      item.innerHTML =
        '<div class="flex items-center gap-2 mb-1">' +
          '<i class="fa-solid ' + tInfo.icon + '" style="color:' + tInfo.color + '"></i>' +
          '<span class="font-bold text-slate-700 truncate">' + p.name + '</span>' +
        '</div>' +
        '<div class="flex justify-between text-gray-500">' +
          '<span>' + tInfo.label + '</span>' +
          '<span style="color:' + lInfo.color + '">' + lInfo.label + '</span>' +
        '</div>';

      item.addEventListener('click', function() {
        const coord = f.getGeometry().getCoordinates();
        map.getView().animate({ center: coord, zoom: 13, duration: 700 });
        showPopup(f, coord);
        // 高亮当前项
        document.querySelectorAll('.disaster-item').forEach(function(el) { el.classList.remove('active'); });
        item.classList.add('active');
      });

      container.appendChild(item);
    });
  }

  // ==================== 属性筛选 ====================
  function applyFilter() {
    const typeVal = document.getElementById('filter-type').value;
    const levelVal = document.getElementById('filter-level').value;

    const allFeatures = geojsonFormat.readFeatures(disasterData);
    const filtered = allFeatures.filter(function(f) {
      const p = f.getProperties();
      if (typeVal !== 'all' && p.type !== typeVal) return false;
      if (levelVal !== 'all' && String(p.level) !== levelVal) return false;
      return true;
    });

    disasterSource.clear();
    disasterSource.addFeatures(filtered);

    // 同步选中状态：若目标仍在筛选结果中，更新为新的 feature 引用
    if (selectedFeature) {
      const newSelected = filtered.find(function(f) { return f.get('id') === selectedFeature.get('id'); });
      if (newSelected) {
        selectedFeature = newSelected;
      } else {
        selectedFeature = null;
        updateSelectedInfo();
      }
    }

    updateStats();
    renderDisasterList();
    hidePopup();
  }

  // ==================== 弹窗逻辑 ====================
  function showPopup(feature, coordinate) {
    const p = feature.getProperties();
    const tInfo = typeMap[p.type] || { label: '未知', color: '#666', icon: 'fa-circle' };
    const lInfo = levelMap[p.level] || { label: '', color: '#666' };

    document.getElementById('popup-title').textContent = p.name;

    let html =
      '<div class="flex items-center gap-2 mb-2">' +
        '<span class="px-2 py-0.5 rounded text-white text-xs font-medium" style="background:' + tInfo.color + '">' + tInfo.label + '</span>' +
        '<span class="px-2 py-0.5 rounded text-white text-xs font-medium" style="background:' + lInfo.color + '">' + lInfo.label + '</span>' +
      '</div>' +
      '<p class="text-gray-600 text-xs leading-relaxed mb-2">' + p.description + '</p>' +
      '<div class="text-xs text-gray-500 space-y-1">' +
        '<div><i class="fa-regular fa-clock mr-1 w-3 text-center"></i>发生时间：' + p.time + '</div>';

    if (p.type === 'flood') {
      html += '<div><i class="fa-solid fa-water mr-1 w-3 text-center"></i>积水深度：<b>' + p.water_depth + '</b> m</div>';
    } else if (p.type === 'earthquake') {
      html += '<div><i class="fa-solid fa-ruler-vertical mr-1 w-3 text-center"></i>震级：<b>M ' + p.magnitude + '</b></div>';
      html += '<div><i class="fa-solid fa-arrow-down mr-1 w-3 text-center"></i>震源深度：<b>' + p.focal_depth + '</b> km</div>';
    } else if (p.type === 'wildfire') {
      html += '<div><i class="fa-solid fa-tree mr-1 w-3 text-center"></i>过火面积：<b>' + p.burn_area + '</b> 公顷</div>';
      html += '<div><i class="fa-solid fa-wind mr-1 w-3 text-center"></i>风向：' + p.wind_direction + '</div>';
    } else if (['hospital','school','residential'].indexOf(p.type) >= 0) {
      html += '<div><i class="fa-solid fa-location-dot mr-1 w-3 text-center"></i>设施类型：' + tInfo.label + '</div>';
    }
    html += '</div>';

    document.getElementById('popup-content').innerHTML = html;
    popupOverlay.setPosition(coordinate);
    document.getElementById('popup').classList.remove('hidden');

    // "设为分析目标" 按钮
    const btn = document.getElementById('btn-select-for-analysis');
    if (['flood','earthquake','wildfire'].indexOf(p.type) >= 0) {
      btn.style.display = 'block';
      btn.onclick = function() {
        selectedFeature = feature;
        updateSelectedInfo();
        hidePopup();
      };
    } else {
      btn.style.display = 'none';
    }
  }

  function hidePopup() {
    document.getElementById('popup').classList.add('hidden');
    popupOverlay.setPosition(undefined);
  }

  function updateSelectedInfo() {
    const box = document.getElementById('selected-disaster-info');
    const btn = document.getElementById('btn-buffer');
    if (selectedFeature) {
      const p = selectedFeature.getProperties();
      const tInfo = typeMap[p.type];
      document.getElementById('sel-type').innerHTML = '<span style="color:' + tInfo.color + '">' + tInfo.label + '</span>';
      document.getElementById('sel-name').textContent = p.name;
      box.classList.remove('hidden');
      btn.disabled = false;
    } else {
      box.classList.add('hidden');
      btn.disabled = true;
    }
  }

  // ==================== 影响范围分析（缓冲区 + 叠加分析） ====================
  function runBufferAnalysis() {
    if (!selectedFeature) return;

    const radiusKm = parseInt(document.getElementById('buffer-radius').value, 10);
    const radiusM = radiusKm * 1000;

    const center = selectedFeature.getGeometry().getCoordinates(); // EPSG:3857

    // 创建圆形并转为 Polygon
    const circle = new ol.geom.Circle(center, radiusM);
    const circlePoly = ol.geom.Polygon.fromCircle(circle, 64);

    // 绘制到缓冲区图层
    const bufferFeature = new ol.Feature({ geometry: circlePoly, type: 'buffer' });
    bufferSource.clear();
    bufferSource.addFeature(bufferFeature);

    // 叠加分析：统计圆形范围内的设施
    const facilitiesInBuffer = [];
    facilitySource.forEachFeature(function(f) {
      const coord = f.getGeometry().getCoordinates();
      if (circlePoly.intersectsCoordinate(coord)) {
        facilitiesInBuffer.push(f);
      }
    });

    showAnalysisResult(facilitiesInBuffer);

    // 动画缩放至分析区域
    map.getView().fit(bufferFeature.getGeometry().getExtent(), { duration: 800, padding: [80, 80, 80, 320] });
  }

  function clearBufferAnalysis() {
    bufferSource.clear();
    document.getElementById('analysis-result').classList.add('hidden');
  }

  function showAnalysisResult(features) {
    const resultDiv = document.getElementById('analysis-result');
    const list = document.getElementById('facility-list');
    list.innerHTML = '';

    const counts = { hospital: 0, school: 0, residential: 0 };
    features.forEach(function(f) {
      const t = f.get('type');
      if (counts[t] !== undefined) counts[t]++;
    });

    const names = { hospital: '医院', school: '学校', residential: '居民区' };
    let total = 0;
    for (const key in counts) {
      total += counts[key];
      if (counts[key] > 0) {
        const li = document.createElement('li');
        li.innerHTML = '<span class="inline-block w-14">' + names[key] + '</span> <b class="text-slate-700">' + counts[key] + '</b> 处';
        list.appendChild(li);
      }
    }

    const sumLi = document.createElement('li');
    sumLi.className = 'pt-1 mt-1 border-t border-gray-200 font-bold text-slate-700';
    sumLi.innerHTML = '合计：<span class="text-red-600 text-sm">' + total + '</span> 处设施受影响';
    list.appendChild(sumLi);

    resultDiv.classList.remove('hidden');
  }

  // ==================== 时钟 ====================
  function startClock() {
    function tick() {
      document.getElementById('current-time').textContent = new Date().toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    }
    tick();
    setInterval(tick, 1000);
  }

})();
