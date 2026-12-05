import test from 'node:test';
import assert from 'node:assert/strict';
import { configureAnalytics, configureMetaPixel, track, GA_ID, META_PIXEL_ID } from './analytics.ts';

test('analytics loads only after consent, queues interactions once, and stops after withdrawal', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const scripts = [];
  const events = [];
  globalThis.window = { dispatchEvent: (event) => events.push(event) };
  globalThis.document = { createElement: () => ({}), head: { appendChild: (script) => scripts.push(script) } };
  try {
    configureAnalytics(false);
    track('whatsapp_click', { location: 'footer' });
    assert.equal(scripts.length, 0);
    assert.equal(window.dataLayer, undefined);
    assert.equal(window.fbq, undefined);
    configureAnalytics(true);
    configureAnalytics(true);
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-S7JNWFEMBM');
    assert.deepEqual(Array.from(window.dataLayer[0]).slice(0, 2), ['consent', 'default']);
    assert.equal(window.dataLayer[0][2].ad_storage, 'denied');
    assert.equal(window.dataLayer.filter((entry) => entry[0] === 'config').length, 1);
    track('whatsapp_click', { location: 'footer' });
    assert.deepEqual(Array.from(window.dataLayer.at(-1)), ['event', 'whatsapp_click', { location: 'footer' }]);
    const count = window.dataLayer.length;
    track('generate_lead', { estimate_usd: 200 });
    assert.equal(window.dataLayer.length, count);
    configureAnalytics(false);
    track('whatsapp_click', { location: 'footer' });
    assert.equal(window[`ga-disable-${GA_ID}`], true);
    assert.equal(window.dataLayer.length, count);
    configureAnalytics(true);
    track('widget_service_select', { service: 'multi-day' });
    assert.equal(scripts.length, 1);
    assert.equal(window.dataLayer.length, count + 1);
    assert.equal(events.length, 5);
  } finally {
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});

function withMetaBrowser(run, url = 'https://gochauffeur.lk/') {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const scripts = [];
  globalThis.window = { location: new URL(url), dispatchEvent: () => {} };
  globalThis.document = { referrer: '', createElement: () => ({}), head: { appendChild: (script) => scripts.push(script) } };
  const navigate = (path, consent = true) => {
    window.location = new URL(path, window.location);
    configureMetaPixel(consent, window.location.pathname + window.location.search);
  };
  const views = () => window.fbq?.queue.filter((entry) => entry[0] === 'trackSingle') ?? [];
  try { run({ scripts, navigate, views }); }
  finally {
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
}

test('Meta consent, single initialization, committed navigations and effect replays', () => withMetaBrowser(({ scripts, navigate, views }) => {
  navigate('/', false);
  assert.equal(scripts.length, 0);
  navigate('/destinations', false);
  navigate('/destinations'); // Late consent tracks the current page.
  navigate('/destinations');
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://connect.facebook.net/en_US/fbevents.js');
  assert.equal(views().length, 0);
  scripts[0].onload();
  navigate('/destinations');
  assert.deepEqual(views(), [['trackSingle', META_PIXEL_ID, 'PageView']]);
  assert.equal(window.fbq.disablePushState, true);
  assert.ok(window.fbq.queue.some((entry) => JSON.stringify(entry) === JSON.stringify(['set', 'autoConfig', false, META_PIXEL_ID])));
  navigate('/things-to-do');
  navigate('/things-to-do');
  navigate('/destinations'); // Back navigation is a new visit.
  assert.equal(views().length, 3);
  navigate('/destinations', false);
  assert.deepEqual(window.fbq.queue.at(-1), ['consent', 'revoke']);
  navigate('/privacy', false);
  assert.equal(views().length, 3);
  navigate('/privacy');
  navigate('/privacy', false);
  navigate('/privacy'); // Re-accepting on the same visit does not duplicate it.
  assert.equal(views().length, 4);
  assert.equal(scripts.length, 1);
  assert.equal(window.fbq.queue.filter((entry) => entry[0] === 'init').length, 1);
  assert.ok(views().every((entry) => entry.length === 3));
}));

test('Meta excludes nonproduction hosts and unapproved URLs', () => {
  for (const url of ['http://localhost:3000/', 'http://127.0.0.1:3000/', 'https://preview.pages.dev/', 'https://onboarding.gochauffeur.lk/', 'https://gochauffeur.lk.evil.example/', 'https://gochauffeur.lk/?email=private@example.com', 'https://gochauffeur.lk/#private', 'https://gochauffeur.lk/customer/private']) {
    withMetaBrowser(({ scripts }) => {
      configureMetaPixel(true, window.location.href);
      assert.equal(scripts.length, 0, url);
      assert.equal(window.fbq, undefined);
    }, url);
  }
  withMetaBrowser(({ scripts, navigate }) => {
    document.referrer = 'https://gochauffeur.lk/?phone=123456';
    navigate('/');
    assert.equal(scripts.length, 0);
  });
});

test('withdrawal during script download sends no stale PageView', () => withMetaBrowser(({ scripts, navigate, views }) => {
  navigate('/');
  navigate('/', false);
  scripts[0].onload();
  assert.equal(views().length, 0);
  navigate('/terms', false);
  navigate('/terms');
  assert.equal(views().length, 1);
}));

test('navigation during download only tracks the current safe page', () => withMetaBrowser(({ scripts, navigate, views }) => {
  navigate('/');
  navigate('/privacy');
  scripts[0].onload();
  assert.equal(views().length, 1);
  navigate('/?name=private');
  assert.equal(views().length, 1);
  assert.deepEqual(window.fbq.queue.at(-1), ['consent', 'revoke']);
}));

test('WhatsApp handoffs send one Meta event with only the allowed placement', () => withMetaBrowser(({ scripts, navigate, views }) => {
  track('whatsapp_click', { location: 'header' });
  navigate('/');
  // The existing Pixel queue also accepts clicks while its script downloads.
  track('whatsapp_click', { location: 'header', page: '/', message: 'private' });
  scripts[0].onload();
  track('whatsapp_click', { location: 'widget', item: 'private' });
  track('whatsapp_click', { location: 'footer' });
  track('generate_lead', { location: 'widget' });
  const clicks = () => window.fbq.queue.filter((entry) => entry[0] === 'trackCustom');
  assert.deepEqual(clicks(), [
    ['trackCustom', 'WhatsAppClick', { placement: 'header' }],
    ['trackCustom', 'WhatsAppClick', { placement: 'ride_planner' }],
  ]);
  assert.equal(views().length, 1);
  navigate('/', false);
  track('whatsapp_click', { location: 'header' });
  assert.equal(clicks().length, 2);
  navigate('/destinations');
  track('whatsapp_click', { location: 'header' });
  assert.equal(clicks().length, 3);
  assert.equal(views().length, 2);
  window.location = new URL('https://onboarding.gochauffeur.lk/');
  track('whatsapp_click', { location: 'header' });
  assert.equal(clicks().length, 3);
}));
