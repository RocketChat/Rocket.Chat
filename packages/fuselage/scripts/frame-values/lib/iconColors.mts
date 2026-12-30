import { statusColors, textIconColors } from '../../../src/Theme.ts';
import { themed } from './tokens.mts';

/** The colors an icon takes by the name of a semantic text or status font token. */
export const iconColors = () =>
	Object.fromEntries(
		[...Object.keys(textIconColors), ...Object.keys(statusColors)].map((name) => [
			name.replace(/^font-/, ''),
			{ color: themed(name as Parameters<typeof themed>[0]) },
		]),
	);
