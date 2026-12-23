import { join } from 'node:path';

import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { webDefaults } from './lib/webDefaults.mts';

const generate = () => `const scrollAreaFrame = ${literal(webDefaults({ render: 'div' }))} as const;`;

export default [{ file: join(import.meta.dirname, '../../src/primitives/ScrollArea/ScrollArea.tsx'), generate }] satisfies Target[];
