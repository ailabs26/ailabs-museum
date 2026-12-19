// Runs inside the candidate API image, with the same network and runtime secrets.
require('reflect-metadata');
const { validateEnvironment } = require('./dist/config/env.validation');

async function check() {
  const env = validateEnvironment(process.env);
  if (env.FRONTEND_ORIGIN !== process.argv[2] || env.MEDIA_PUBLIC_BASE_URL !== process.argv[2]) {
    throw new Error('Origin mismatch');
  }
  const response = await fetch(env.SUPABASE_URL + '/storage/v1/bucket/' + env.SUPABASE_STORAGE_BUCKET, {
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + env.SUPABASE_SECRET_KEY },
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || (await response.json()).public !== false) throw new Error('Private bucket required');

  const { dataSource } = require('./dist/config/data-source');
  await dataSource.initialize();
  try {
    const rows = await dataSource.query('SELECT name FROM public.migrations');
    const names = new Set(rows.map(row => row.name));
    if (!dataSource.migrations.length) throw new Error('Missing compiled migrations');
    if (dataSource.migrations.some(migration => !names.has(migration.name || migration.constructor.name))) {
      process.exitCode = 42;
    }
  } finally {
    await dataSource.destroy();
  }
}

check().catch(() => {
  console.error('Check runtime configuration, origin, private bucket and provisioned database');
  process.exitCode = 1;
});
