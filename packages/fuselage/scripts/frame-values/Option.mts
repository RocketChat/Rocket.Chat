import { join } from 'node:path';

import { constant } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { textFrameDefaults } from './lib/textFrameDefaults.mts';
import { fontScale, space, themed } from './lib/tokens.mts';
import { webDefaults } from './lib/webDefaults.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/Option', file);

const generateDescriptionBlock = () => {
	const frame = webDefaults({
		render: 'div',
		padding: space('x4'),
		whiteSpace: 'normal',
		wordBreak: 'break-word',
		color: themed('font-secondary-info'),
		...fontScale('p2'),
	});
	return constant('optionDescriptionBlockFrame', { ...textFrameDefaults(frame), ...frame });
};

export default [{ file: component('OptionDescriptionBlock.tsx'), generate: generateDescriptionBlock }] satisfies Target[];
