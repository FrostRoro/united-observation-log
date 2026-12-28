import { bindings, defineConfig } from 'cf/config'

const stagingDatabaseId = '5ff45b42-bc0a-4859-b13e-3462c6a7ee55'
const productionDatabaseId = '31aff899-dcff-40b9-b72b-9c29591846d6'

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
        runWorkerFirst: ['/api', '/api/*'],
      },
      env: {
        DB: bindings.d1({
          id: isProduction ? productionDatabaseId : stagingDatabaseId,
          name: isProduction ? 'unitedobs-prod' : 'unitedobs-staging',
        }),
        MEDIA: bindings.r2({
          name: isProduction ? 'unitedobs-media' : 'unitedobs-media-staging',
        }),
        MEDIA_PUBLIC_ORIGIN: bindings.text(
          isProduction
            ? 'https://img.unitedobs.com'
            : mode === 'staging'
              ? 'https://img-staging.unitedobs.com'
              : '',
        ),
        RESEND_API_KEY: bindings.secret(),
        TURNSTILE_SITE_KEY: bindings.text(
          isProduction
            ? '0x4AAAAAAHF7K-kRgJHpg8xr'
            : mode === 'staging'
              ? '1x00000000000000000000AA'
              : '1x00000000000000000000AA',
        ),
        TURNSTILE_SECRET_KEY:
          isProduction || mode === 'staging'
            ? bindings.secret()
            : bindings.text('1x0000000000000000000000000000000AA'),
        APP_ORIGIN: bindings.text(
          isProduction
            ? 'https://log.unitedobs.com'
            : mode === 'staging'
              ? 'https://staging.unitedobs.com'
              : 'http://localhost:5173',
        ),
      },
    },
  }
})
