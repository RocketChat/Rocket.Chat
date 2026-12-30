import { execFileSync } from 'node:child_process';
import { it } from 'node:test';

it('loads the Vite config with Node’s native TypeScript loader', () => {
	execFileSync(process.execPath, [require.resolve('./vite.config.mts')]);
});
