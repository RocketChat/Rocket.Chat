import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Node's `require` for the packages installed with the server, which runs from the directory of its build.
 */
export const installedRequire = createRequire(path.join(process.cwd(), 'package.json'));
