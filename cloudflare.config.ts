import { defineConfig } from 'cf/config'

export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production'

  return {
    worker: {
      name: isProduction ? 'united-observation-log' : 'united-observation-log-staging',
      entrypoint: './worker/index.ts',
      compatibilityDate: '2026-12-20',
      observability: {
        enabled: true,
      },
      assets: {
        notFoundHandling: 'single-page-application',
      },
    },
  }
})
