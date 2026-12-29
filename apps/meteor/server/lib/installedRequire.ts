import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Node's `require` for the packages installed with the server, which is started from the app's root.
 */
export const installedRequire = createRequire(path.join(process.cwd(), 'package.json'));
