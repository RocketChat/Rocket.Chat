// Runs two instances of the server against one database. `main` runs `yarn dev`; `instance` runs the server it builds
// on `PORT` (default 3030), against the database `yarn dev` started.
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const appRoot = join(__dirname, '..');
const serverPort = Number(process.env.SERVER_PORT || 3100);
const env = { INSTANCE_IP: '127.0.0.1', ...process.env };

const [, , mode] = process.argv;

if (mode === 'instance') {
	const port = process.env.INSTANCE_PORT || '3030';
	spawn(process.execPath, ['--enable-source-maps', 'dist/server/start.js'], {
		cwd: appRoot,
		stdio: 'inherit',
		env: {
			NODE_ENV: 'development',
			MONGO_URL: `mongodb://127.0.0.1:${serverPort + 1}/meteor`,
			...env,
			PORT: port,
			ROOT_URL: `http://localhost:${port}`,
		},
	});
} else {
	spawn('yarn', ['dev'], { cwd: appRoot, stdio: 'inherit', env, shell: process.platform === 'win32' });
}
