import { writeFileSync, readdirSync, statSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    apply: 'build',
    closeBundle() {
      const dist = resolve('dist')
      const files = walk(dist)
        .map((file) => `./${relative(dist, file).split('\\').join('/')}`)
        .filter((file) => file !== './sw.js')
      const cache = `synesthesia-${files.length}-${files.join('|').length}`
      const source = `var CACHE=${JSON.stringify(cache)};
var ASSETS=${JSON.stringify(files)};
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(caches.match(event.request).then(function (cached) {
    var networked = fetch(event.request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function () { return caches.match('./index.html'); });
    return cached || networked;
  }));
});
`
      writeFileSync(resolve(dist, 'sw.js'), source)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), offlineShell()],
  build: {
    target: 'es2017',
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
