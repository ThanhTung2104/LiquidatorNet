import {resolve} from 'node:path';
import {defineConfig} from 'vite';

export default defineConfig({
 server:{proxy:{'/api':'http://127.0.0.1:8010'}},
 build:{
  rollupOptions:{
   input:{
    simulation:resolve(process.cwd(),'index.html'),
    testnet:resolve(process.cwd(),'testnet.html')
   }
  }
 }
});
