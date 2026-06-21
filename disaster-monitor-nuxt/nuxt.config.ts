export default defineNuxtConfig({
  routeRules: {
    '/': { ssr: false }
  },
  devtools: { enabled: false },
  modules: ['@nuxtjs/tailwindcss'],
  css: ['~/assets/css/tailwind.css', 'ol/ol.css'],
  app: {
    head: {
      title: '灾害应急监测 WebGIS 系统'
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