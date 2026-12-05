/** `alchemy dev` with the pinned workerd, as `apps/zloz-team/tools/dev.ts` runs it. */
import { fileURLToPath } from 'node:url';

const workerd = fileURLToPath(import.meta.resolve('workerd/bin/workerd'));
const cli = fileURLToPath(new URL('./cli.js', import.meta.resolve('alchemy/bin/alchemy.js')));
const child = Bun.spawn(
  [
    process.execPath,
    cli,
    'dev',
    '--stage',
    process.env.ZID_STAGE ?? 'local',
    ...process.argv.slice(2),
  ],
  {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {
      ...process.env,
      ALCHEMY_WORKERD_PATH: workerd,
      ALCHEMY_LOG_FORMAT: process.env.ALCHEMY_LOG_FORMAT ?? 'json',
      ALCHEMY_TELEMETRY_DISABLED: process.env.ALCHEMY_TELEMETRY_DISABLED ?? '1',
    },
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  },
);
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
process.exit(await child.exited);
