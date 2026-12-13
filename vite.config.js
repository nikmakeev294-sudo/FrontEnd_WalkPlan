import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        app: page('./index.html'),
        home: page('./prototype/index.html'),
        catalog: page('./prototype/catalog.html'),
        route: page('./prototype/route.html'),
        account: page('./prototype/account.html'),
      },
    },
  },
});
