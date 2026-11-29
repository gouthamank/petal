import { buildApp } from './app';
import { loadEnv } from './env';

const env = loadEnv();
const { http } = await buildApp(env);
await http.listen({ port: env.PORT, host: '0.0.0.0' });
