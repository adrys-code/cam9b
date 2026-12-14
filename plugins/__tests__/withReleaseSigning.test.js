const { addReleaseSigning } = require('../withReleaseSigning');

const template = `
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

test('adds a release signing config read from gradle properties', () => {
  const out = addReleaseSigning(template);
  expect(out).toContain("if (project.hasProperty('CAM9B_UPLOAD_STORE_FILE'))");
  expect(out).toContain("storeFile file(CAM9B_UPLOAD_STORE_FILE)");
  expect(out).toContain('storePassword CAM9B_UPLOAD_STORE_PASSWORD');
  expect(out).toContain('keyAlias CAM9B_UPLOAD_KEY_ALIAS');
  expect(out).toContain('keyPassword CAM9B_UPLOAD_KEY_PASSWORD');
});

test('release build uses the release config when available, debug otherwise', () => {
  const out = addReleaseSigning(template);
  const release = out.slice(out.indexOf('release {', out.indexOf('buildTypes')));
  expect(release).toContain("signingConfig project.hasProperty('CAM9B_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug");
  // debug build type unchanged
  expect(out).toMatch(/debug \{\s*signingConfig signingConfigs\.debug\s*\}/);
});

test('is idempotent', () => {
  const once = addReleaseSigning(template);
  expect(addReleaseSigning(once)).toBe(once);
});
