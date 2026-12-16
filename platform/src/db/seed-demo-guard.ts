/* Imported first by seed-demo.ts, so it runs before any module that validates the environment. */
if (process.env.NODE_ENV === 'production' && process.env.APP_STAGE !== 'staging') {
  console.error('Refusing to create demo accounts on a production deployment. Set APP_STAGE=staging for a test deployment.')
  process.exit(1)
}
export {}
