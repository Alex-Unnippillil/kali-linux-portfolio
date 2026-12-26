// Security headers configuration for Next.js.
// Allows external badges and same-origin PDF embedding.
// Update README (section "CSP External Domains") when editing domains below.

const { validateServerEnv: validateEnv } = require('./lib/validate.js');
const { EMBED_FRAME_ALLOWED_ORIGINS } = require('./lib/embed-origins');

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const frameSrcDirectives = ["'self'", ...EMBED_FRAME_ALLOWED_ORIGINS];

const ContentSecurityPolicy = [
  "default-src 'self'",
  // Prevent injection of external base URIs
  "base-uri 'self'",
  // Restrict form submissions to same origin
  "form-action 'self'",
  // Disallow all plugins and other embedded objects
  "object-src 'none'",
  // Allow external images and data URIs for badges/icons
  "img-src 'self' https: data: blob:",
  "media-src 'self' data: blob:",
  // Allow inline styles
  "style-src 'self' 'unsafe-inline'",
  // Explicitly allow inline style tags
  "style-src-elem 'self' 'unsafe-inline'",
  // Restrict fonts to same origin
  "font-src 'self'",
  // External scripts required for embedded timelines
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://vercel.live https://platform.twitter.com https://embed.x.com https://syndication.twitter.com https://cdn.syndication.twimg.com https://*.twitter.com https://*.x.com https://www.youtube.com https://www.google.com https://www.gstatic.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
  // Allow outbound connections for embeds and the in-browser Chrome app
  "connect-src 'self' https://example.com https://developer.mozilla.org https://en.wikipedia.org https://www.google.com https://www.googleapis.com https://youtube.googleapis.com https://*.googleapis.com https://platform.twitter.com https://embed.x.com https://syndication.twitter.com https://cdn.syndication.twimg.com https://*.twitter.com https://*.x.com https://*.google.com https://stackblitz.com",
  // Allow iframes from specific providers so embedded apps can load allowed content
  `frame-src ${frameSrcDirectives.join(' ')}`,

  // Allow this site to embed its own resources (resume PDF)
  "frame-ancestors 'self'",
  // Enforce HTTPS for all requests
  'upgrade-insecure-requests',
].join('; ');

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: ContentSecurityPolicy,
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(self), geolocation=*',
  },
  {
    // Allow same-origin framing so the PDF resume renders in an <object>
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
];

const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

function sanitizeBuildId(rawId) {
  if (!rawId) return undefined;
  const trimmed = rawId.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '-');
}

const rawBuildId =
  process.env.NEXT_PUBLIC_BUILD_ID ??
  process.env.VERCEL_GIT_COMMIT_SHA ??
  process.env.GITHUB_SHA;

const resolvedBuildId = sanitizeBuildId(rawBuildId);

if (resolvedBuildId) {
  process.env.NEXT_PUBLIC_BUILD_ID = resolvedBuildId;
}

// Prefix Workbox-managed caches with the build identifier so new deployments
// invalidate old cache groups automatically.
const workboxCacheId = resolvedBuildId ? `kali-portfolio-${resolvedBuildId}` : undefined;

const {
  default: withPWAInit,
  runtimeCaching: defaultRuntimeCaching,
} = require('@ducanh2912/next-pwa');

function buildAwareCacheName(name) {
  if (!name) return name;
  return resolvedBuildId ? `${name}-${resolvedBuildId}` : name;
}

// Only cache the shell up front. Lazy application chunks are cached on first use.
// Workbox serializes route callbacks into the worker, so they must not reference
// variables from this Node configuration.
const shellPages = [
  '/', '/about', '/projects', '/contact', '/apps', '/apps/weather', '/apps/checkers',
];
const shellRevision = resolvedBuildId || Date.now().toString(36);

// Keep catalog icons available even on the first offline reload. Only changed
// icons should need another download when a new build is published.
const iconDir = 'themes/Yaru/apps';
const catalogAssets = [
  ...fs.readdirSync(path.join(__dirname, 'public', iconDir))
    .filter((file) => /\.(?:png|svg|webp)$/i.test(file)).sort().map((file) => iconDir + '/' + file),
  'themes/Yaru/system/folder.png', 'themes/Yaru/system/user-home.png',
  'themes/Yaru/status/user-trash-symbolic.svg', 'apps/password_generator/icon.svg',
  'theme.js', 'themes/Yaru/status/icons8-kali-linux.svg',
].map((asset) => ({
  url: '/' + asset,
  revision: createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'public', asset))).digest('hex'),
}));

async function shellManifest(entries, compilation) {
  const files = new Set();
  for (const page of ['/_app', '/_error', ...shellPages]) {
    const entry = compilation.entrypoints.get(page === '/' ? 'pages/index' : 'pages' + page);
    for (const file of entry?.getFiles() || []) files.add(file);
  }
  // The lazy registry can have shared dependencies split out of its own chunk.
  const registry = compilation.namedChunkGroups.get('app-registry');
  for (const file of registry?.getFiles() || []) files.add(file);
  for (const name of ['webpack', 'framework', 'main']) {
    for (const file of compilation.namedChunks.get(name)?.files || []) files.add(file);
  }
  return {
    manifest: entries.filter(({ url }) => {
      const file = url.split('/_next/').pop();
      return files.has(file) || /\/(?:_buildManifest|_ssgManifest|polyfills-[^/]+)\.js$/.test(url) ||
        url.endsWith('.woff2');
    }),
    warnings: [],
  };
}

const navigationCaching = {
  urlPattern: ({ sameOrigin, request }) => sameOrigin && request.mode === 'navigate',
  handler: 'NetworkFirst',
  options: {
    cacheName: buildAwareCacheName('pages'),
    networkTimeoutSeconds: 5,
    expiration: { maxEntries: 32, maxAgeSeconds: 86400 },
    plugins: [{
      handlerDidError: async () => caches.match(
        new URL('offline.html', self.registration.scope), { ignoreSearch: true },
      ),
    }],
  },
};

const runtimeCaching = [
  // Small manifest is fresh-first; hashed file assets are loaded on demand, not all precached.
  {
    urlPattern: ({ sameOrigin, url }) => sameOrigin && /\/showcase\/repository\/index\.json$/.test(url.pathname),
    handler: 'NetworkFirst',
    options: { cacheName: buildAwareCacheName('repository-index'), networkTimeoutSeconds: 5, expiration: { maxEntries: 1 } },
  },
  {
    urlPattern: ({ sameOrigin, url }) => sameOrigin && /\/showcase\/repository\/files\/[a-f0-9]{64}\.json$/.test(url.pathname),
    handler: 'CacheFirst',
    options: { cacheName: buildAwareCacheName('repository-source'), expiration: { maxEntries: 80, maxAgeSeconds: 604800 } },
  },
  // Keep private pages, administrator responses and provider data out of Cache Storage.
  {
    urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/(?:api|admin|private)(?:\/|$)/.test(url.pathname),
    handler: 'NetworkOnly',
    method: 'GET',
  },
  navigationCaching,
  ...defaultRuntimeCaching.map((entry) => ({
    ...entry,
    ...(entry.options
      ? {
        options: {
          ...entry.options,
          ...(entry.options.cacheName
            ? { cacheName: buildAwareCacheName(entry.options.cacheName) }
            : {}),
        },
      }
      : {}),
  })),
];

const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true';
const isProd = process.env.NODE_ENV === 'production';
const isVercelPreview =
  process.env.VERCEL_TARGET_ENV === 'preview' ||
  process.env.VERCEL_ENV === 'preview';

const withPWA = withPWAInit({
  dest: 'public',
  sw: 'sw.js',
  // pages/_app handles registration, updates and optional periodic sync.
  register: false,
  cacheStartUrl: false,
  // Reconnecting must not discard open editors or interrupt a game.
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === 'development' || isVercelPreview,
  workboxOptions: {
    manifestTransforms: [shellManifest],
    additionalManifestEntries: catalogAssets.concat([
      ...shellPages, '/?app=terminal', '/projects.json', '/offline.html', '/offline.css',
      '/offline.js', '/manifest.webmanifest', '/favicon.ico',
    ].map((url) => ({ url, revision: shellRevision }))),
    runtimeCaching,
    ...(workboxCacheId && { cacheId: workboxCacheId }),
  },
  dynamicStartUrl: false,
});

// Merge experiment settings and production optimizations into a single function.
function configureWebpack(config, { isServer }) {
  // Enable WebAssembly loading and avoid JSON destructuring bug
  config.experiments = {
    ...(config.experiments || {}),
    asyncWebAssembly: true,
  };
  // Prevent bundling of server-only modules in the browser
  config.resolve = config.resolve || {};
  config.resolve.fallback = {
    ...(config.resolve.fallback || {}),
    module: false,
    async_hooks: false,
  };
  config.resolve.alias = {
    ...(config.resolve.alias || {}),
    'react-dom$': require('path').resolve(__dirname, 'lib/react-dom-shim.js'),
  };
  if (isProd) {
    config.optimization = {
      ...(config.optimization || {}),
      mangleExports: false,
    };
  }
  return config;
}

try {
  validateEnv?.(process.env);
} catch {
  console.warn('Missing env vars; running without validation');
}

module.exports = withBundleAnalyzer(
  withPWA({
    devIndicators: false,
    ...(isStaticExport && { output: 'export' }),
    env: {
      NEXT_PUBLIC_REPORT_API: !isStaticExport && process.env.FEATURE_TOOL_APIS === 'enabled' ? 'true' : 'false',
    },
    // Allow overriding the dist directory in development to avoid Windows file-lock issues
    // (e.g. AV scanners locking `.next/trace`).
    distDir: process.env.NEXT_DIST_DIR || '.next',
    webpack: configureWebpack,

    // Temporarily ignore ESLint during builds; use only when a separate lint step runs in CI
    eslint: {
      ignoreDuringBuilds: true,
    },
    images: {
      unoptimized: true,
      domains: [
        'opengraph.githubassets.com',
        'raw.githubusercontent.com',
        'avatars.githubusercontent.com',
        'i.ytimg.com',
        'yt3.ggpht.com',
        'i.scdn.co',
        'www.google.com',
        'example.com',
        'developer.mozilla.org',
        'en.wikipedia.org',
      ],
      deviceSizes: [640, 750, 828, 1080, 1200, 1280, 1920, 2048, 3840],
      imageSizes: [16, 32, 48, 64, 96, 128, 256],
    },
    // Security headers are skipped outside production; remove !isProd check to restore them for development.
    ...(isStaticExport || !isProd
      ? {}
      : {
        async headers() {
          return [
            {
              source: '/(.*)',
              headers: securityHeaders,
            },
            {
              source: '/fonts/(.*)',
              headers: [
                {
                  key: 'Cache-Control',
                  value: 'public, max-age=31536000, immutable',
                },
              ],
            },
            {
              source: '/images/(.*)',
              headers: [
                {
                  key: 'Cache-Control',
                  value: 'public, max-age=86400',
                },
              ],
            },
          ];
        },
      }),
  })
);
