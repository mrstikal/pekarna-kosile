const fs = require('node:fs');
const path = require('node:path');

module.exports = async () => {
  const envPath = path.join(__dirname, '..', '..', '..', '.env');
  if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
};
