const fs = require('fs');
const os = require('os');
const path = require('path');

const { withGoogleServices } = require('../../app.config');

const base = { name: 'CAM 9B', android: { package: 'cat.cam9b.app' } };

it('leaves Firebase out when google-services.json is missing, so builds still pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cam9b-'));
  expect(withGoogleServices(base, dir)).toEqual(base);
});

it('points android.googleServicesFile at the file CI wrote', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cam9b-'));
  fs.writeFileSync(path.join(dir, 'google-services.json'), '{}');
  expect(withGoogleServices(base, dir).android).toEqual({ package: 'cat.cam9b.app', googleServicesFile: './google-services.json' });
});
