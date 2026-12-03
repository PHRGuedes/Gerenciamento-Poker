self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Sem cache agressivo de rotas autenticadas para garantir dados financeiros sempre ao vivo.
self.addEventListener("fetch", () => {});
