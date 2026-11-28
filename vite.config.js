import { resolve } from 'path';

export default {
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8010',
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        testnet: resolve(__dirname, 'testnet.html'),
      },
    },
  },
};