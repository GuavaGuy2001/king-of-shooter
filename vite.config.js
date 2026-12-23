import { defineConfig } from 'vite';

// During local development, forward the room WebSocket to the game server
// (run "npm run server" in a second terminal). In production, server.js serves
// dist/ and /ws from the same origin, so no proxy is used.
export default defineConfig({
  server: {
    proxy: {
      '/ws': {
        target: process.env.WS_TARGET || 'ws://127.0.0.1:3000',
        ws: true,
      },
    },
  },
});
