import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLOUDINARY_ASSET_MAP,
  CLOUDINARY_LOCAL_ASSET_PATHS,
  getAssetWithFallback,
  getClubFallbackLogoPath,
  getCloudinaryUrl,
  getImageFallbackSources,
  getLocalAssetPath,
  getResourceFallbackImagePath,
  isBlockedInProduction,
  isLocalhostUrl,
  resolveAssetUrl,
} from './cloudinaryAssets';

test('mapped local paths resolve to Cloudinary first with local path as fallback', () => {
  const clubLogo = '/assets/aistudio/image_0131d26e.png';
  const expectedClubCloud =
    'https://res.cloudinary.com/kic9mdk7/image/upload/v1798537801/image_0131d26e.png';

  assert.equal(getCloudinaryUrl(clubLogo), expectedClubCloud);
  assert.deepEqual(getImageFallbackSources(clubLogo, { isProd: true }), [
    expectedClubCloud,
    clubLogo,
  ]);
  assert.deepEqual(getImageFallbackSources(clubLogo, { isProd: false }), [
    expectedClubCloud,
    clubLogo,
  ]);

  const heroLocal = '/src/assets/images/um_campus_inside_1794657411443.jpg';
  const expectedHeroCloud =
    'https://res.cloudinary.com/kic9mdk7/image/upload/v1798541423/um_campus_inside_1794657411443.jpg';

  assert.equal(resolveAssetUrl(heroLocal, { isProd: true }), expectedHeroCloud);
  assert.deepEqual(getAssetWithFallback(heroLocal, { isProd: true }), {
    localPath: heroLocal,
    cloudinaryUrl: expectedHeroCloud,
    primaryUrl: expectedHeroCloud,
    fallbackUrl: heroLocal,
  });
});

test('direct Cloudinary URLs reverse-map to their local path as a one-time fallback', () => {
  const localPath = '/src/assets/images/real_projector_1794657300937.jpg';
  const cloudUrl = CLOUDINARY_ASSET_MAP[localPath];

  assert.equal(getLocalAssetPath(cloudUrl), localPath);
  assert.deepEqual(getImageFallbackSources(cloudUrl, { isProd: true }), [
    cloudUrl,
    localPath,
  ]);
});

test('unmapped local paths, external cloud URLs, and data/blob URLs pass through safely', () => {
  assert.equal(getCloudinaryUrl('/assets/aistudio/unmapped.png'), undefined);
  assert.deepEqual(
    getImageFallbackSources('/assets/aistudio/unmapped.png', { isProd: true }),
    ['/assets/aistudio/unmapped.png']
  );

  const externalCloud = 'https://storage.googleapis.com/demo-bucket/item.png';
  assert.deepEqual(getImageFallbackSources(externalCloud, { isProd: true }), [
    externalCloud,
  ]);

  const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
  assert.deepEqual(
    getImageFallbackSources(dataUrl, {
      fallbackSrc: '/src/assets/images/real_projector_1794657300937.jpg',
      isProd: true,
    }),
    [dataUrl]
  );

  const blobUrl = 'blob:https://event-pool.vercel.app/1234-5678';
  assert.deepEqual(getImageFallbackSources(blobUrl, { isProd: true }), [blobUrl]);
});

test('localhost and 127.0.0.1 URLs are blocked in production and allowed in development', () => {
  const localhostUpload = 'http://localhost:5000/uploads/resources/abc123.png';
  const loopbackUpload = 'http://127.0.0.1:5000/uploads/clubs/club-1.png';

  assert.equal(isLocalhostUrl(localhostUpload), true);
  assert.equal(isLocalhostUrl(loopbackUpload), true);
  assert.equal(isLocalhostUrl('https://res.cloudinary.com/demo/image.png'), false);

  assert.equal(isBlockedInProduction(localhostUpload, true), true);
  assert.equal(isBlockedInProduction(loopbackUpload, true), true);
  assert.equal(isBlockedInProduction(localhostUpload, false), false);

  assert.deepEqual(getImageFallbackSources(localhostUpload, { isProd: true }), []);
  assert.deepEqual(getImageFallbackSources(loopbackUpload, { isProd: true }), []);
  assert.deepEqual(getImageFallbackSources(localhostUpload, { isProd: false }), [
    localhostUpload,
  ]);

  // If a localhost URL in prod matches a mapped pathname, resolve to Cloudinary without retaining localhost
  const localhostMapped =
    'http://localhost:3000/assets/aistudio/image_0131d26e.png';
  assert.deepEqual(getImageFallbackSources(localhostMapped, { isProd: true }), [
    CLOUDINARY_ASSET_MAP['/assets/aistudio/image_0131d26e.png'],
  ]);
});

test('blocked localhost URLs fall back cleanly to Cloudinary catalog fallbacks in production', () => {
  const localhostUpload = 'http://localhost:5000/uploads/resources/abc123.png';
  const fallbackLocal = '/src/assets/images/real_projector_1794657300937.jpg';
  const expectedCloud = CLOUDINARY_ASSET_MAP[fallbackLocal];

  const prodSources = getImageFallbackSources(localhostUpload, {
    fallbackSrc: fallbackLocal,
    isProd: true,
  });
  assert.deepEqual(prodSources, [expectedCloud, fallbackLocal]);
  assert.equal(prodSources.length <= 2, true);

  // In dev, keep localhost first and offer Cloudinary as the one-time fallback
  const devSources = getImageFallbackSources(localhostUpload, {
    fallbackSrc: fallbackLocal,
    isProd: false,
  });
  assert.deepEqual(devSources, [localhostUpload, expectedCloud]);
});

test('club and resource fallback matchers resolve live Firestore records without Firebase Storage', () => {
  const pekomLogo = getClubFallbackLogoPath({
    id: 'club-pekom',
    name: 'Persatuan Komputer Universiti Malaya',
    acronym: 'PEKOM',
  });
  assert.equal(pekomLogo, '/assets/aistudio/image_0131d26e.png');
  assert.ok(getCloudinaryUrl(pekomLogo));

  // Matches live sanitized club-robotics by club name
  const roboticsLogo = getClubFallbackLogoPath({
    id: 'club-robotics',
    name: 'Robotics Engineering Community',
    acronym: 'REC',
  });
  assert.equal(roboticsLogo, '/assets/aistudio/image_6a69cec0.png');
  assert.ok(getCloudinaryUrl(roboticsLogo));

  // Resource fallback by ID, keyword, and category all map into cloudinary-map.json
  const projectorImg = getResourceFallbackImagePath({
    id: 'res-pekom-projector',
    name: 'HD Multimedia Projector',
    category: 'Electronics',
  });
  assert.ok(projectorImg && getCloudinaryUrl(projectorImg));

  const bannerImg = getResourceFallbackImagePath({
    id: 'res-robo-banners',
    name: 'Pop-up Banner Stand',
    category: 'Decorations',
  });
  assert.equal(bannerImg, '/src/assets/images/real_banner_stand_1794657317525.jpg');
  assert.ok(getCloudinaryUrl(bannerImg));

  const genericCategoryImg = getResourceFallbackImagePath({
    id: 'res-custom-1',
    name: 'Unrecognized Item',
    category: 'Furniture',
  });
  assert.equal(
    genericCategoryImg,
    '/src/assets/images/real_folding_chairs_1794657299691.jpg'
  );
  assert.ok(getCloudinaryUrl(genericCategoryImg));
});

test('all 27 cloudinary-map.json entries are loaded and valid', () => {
  assert.equal(CLOUDINARY_LOCAL_ASSET_PATHS.length, 27);
  for (const localPath of CLOUDINARY_LOCAL_ASSET_PATHS) {
    const cloudUrl = getCloudinaryUrl(localPath);
    assert.ok(cloudUrl && cloudUrl.startsWith('https://res.cloudinary.com/'));
  }
});
