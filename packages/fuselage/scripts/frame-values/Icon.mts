import { join } from 'node:path';

import { iconFrames } from './lib/iconFrames.mts';
import type { Target } from './lib/target.mts';

const targets: Target[] = [
	{ file: join(import.meta.dirname, '../../src/components/Icon/Icon.web.tsx'), generate: () => iconFrames('icon') },
];

export default targets;
