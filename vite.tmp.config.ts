import base from './vite.config';
import { mergeConfig } from 'vite';
export default mergeConfig(typeof base === 'function' ? (base as any)({ command: 'serve', mode: 'development' }) : base, { server: { port: 5199, strictPort: true, fs: { allow: ['F:/'] } } });
