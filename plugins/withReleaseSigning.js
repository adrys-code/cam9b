// Expo config plugin: sign release APKs with the club's upload keystore when the
// CAM9B_UPLOAD_* gradle properties are provided (CI passes them with -P). Falls back to debug signing.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = "if (project.hasProperty('CAM9B_UPLOAD_STORE_FILE'))";

function addReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  const releaseConfig = `
        ${MARKER} {
            release {
                storeFile file(CAM9B_UPLOAD_STORE_FILE)
                storePassword CAM9B_UPLOAD_STORE_PASSWORD
                keyAlias CAM9B_UPLOAD_KEY_ALIAS
                keyPassword CAM9B_UPLOAD_KEY_PASSWORD
            }
        }`;
  let out = gradle.replace(/signingConfigs\s*\{/, (m) => `${m}${releaseConfig}`);
  const buildTypesAt = out.indexOf('buildTypes');
  const releaseAt = out.indexOf('release {', buildTypesAt);
  const head = out.slice(0, releaseAt);
  const tail = out
    .slice(releaseAt)
    .replace(
      'signingConfig signingConfigs.debug',
      "signingConfig project.hasProperty('CAM9B_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
  out = head + tail;
  return out;
}

const withReleaseSigning = (config) =>
  withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });

module.exports = withReleaseSigning;
module.exports.addReleaseSigning = addReleaseSigning;
