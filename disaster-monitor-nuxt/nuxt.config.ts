export default defineNuxtConfig({
  routeRules: {
    '/': { ssr: false }
  },
  devtools: { enabled: false },
  modules: ['@nuxtjs/tailwindcss'],
  css: ['~/assets/css/tailwind.css', 'ol/ol.css'],
  app: {
    head: {
      title: '灾害应急监测 WebGIS 系统',
      script: [
        { innerHTML: 'window._AMapSecurityConfig = { securityJsCode: "1cccde172c728c9e4c5889f5a12e2619" };', type: 'text/javascript' },
        { src: 'https://webapi.amap.com/maps?v=2.0&key=c2023a9da182ddbaf1b30e386877f15a&plugin=AMap.Scale,AMap.ToolBar,AMap.ControlBar,AMap.Geolocation,AMap.MapType,AMap.PlaceSearch,AMap.Driving,AMap.Walking,AMap.Riding,AMap.AutoComplete,AMap.Geocoder,AMap.Weather,AMap.Polyline,AMap.Marker,AMap.Circle,AMap.Polygon,AMap.Text,AMap.TileLayer', defer: true }
      ]
    }
  },
  experimental: {
    payloadExtraction: false
  },
  vite: {
    optimizeDeps: {
      include: ['ol']
    }
  }
})