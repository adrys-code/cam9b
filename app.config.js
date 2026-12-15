// Extends app.json. Firebase (Android push) is configured only when google-services.json exists:
// CI writes it from the GOOGLE_SERVICES_JSON_B64 secret before prebuild (see docs/RUNBOOK.md); it is
// gitignored and never committed. Without it the APK still builds, just without push.
const fs = require('fs');
const path = require('path');

function withGoogleServices(config, root = __dirname) {
  const file = process.env.GOOGLE_SERVICES_FILE || './google-services.json';
  if (!fs.existsSync(path.resolve(root, file))) return config;
  return { ...config, android: { ...config.android, googleServicesFile: file } };
}

module.exports = ({ config }) => withGoogleServices(config);
module.exports.withGoogleServices = withGoogleServices;
