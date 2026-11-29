const fs = require('node:fs');
const path = require('node:path');

const envPath = path.join(__dirname, '..', '..', '..', '.env');
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
process.env.JOBS_ENABLED = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.MAIL_TRANSPORT = 'outbox';
process.env.DEMO_MODE = 'false';
delete process.env.CLOCK_FIXED_NOW;
