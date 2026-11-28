import {defineConfig} from 'vite';
import {resolve} from 'node:path';

export default defineConfig({
 build:{
  outDir:'dist-testnet',
  rollupOptions:{
   input:{
    simulation:resolve(process.cwd(),'index.html'),
    testnet:resolve(process.cwd(),'testnet.html')
   }
  }
 }
});
