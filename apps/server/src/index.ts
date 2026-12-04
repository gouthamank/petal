import { buildApp } from './app';
import { loadEnv } from './env';

const env = loadEnv();
const { http } = await buildApp(env);

// Logged through the app logger so a crash leaves a line next to everything else; then exit as Node would.
process.on('uncaughtException', (err) => {
    http.log.fatal({ err }, 'uncaught exception');
    process.exit(1);
});
process.on('unhandledRejection', (err) => {
    http.log.fatal({ err }, 'unhandled rejection');
    process.exit(1);
});

await http.listen({ port: env.PORT, host: '0.0.0.0' });
