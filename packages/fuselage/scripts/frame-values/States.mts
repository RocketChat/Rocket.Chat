import { join } from 'node:path';

import { iconColors } from './lib/iconColors.mts';
import { constant, textPart, viewPart } from './lib/messageFrames.mts';
import type { Target } from './lib/target.mts';
import { fontScale, offScale, percent, radius, space, themed } from './lib/tokens.mts';

const component = (file: string) => join(import.meta.dirname, '../../src/components/States', file);

// The subtitle, the suggestion and its list share a column, centered and no wider than a line of reading
const column = {
	display: 'flex',
	flexDirection: 'column',
	justifyContent: 'center',
	alignItems: 'center',
	width: percent(100),
	maxWidth: 462,
	margin: 0,
	padding: 0,
	textAlign: 'center',
};

export default [
	{
		file: component('States.tsx'),
		generate: () =>
			constant(
				'statesFrame',
				viewPart({ justifyContent: 'center', alignItems: 'center', padding: space('x16'), color: themed('font-secondary-info') }),
			),
	},
	{
		file: component('StatesIcon.tsx'),
		generate: () =>
			[
				constant('statesIconColors', iconColors()),
				constant('statesIconFrame', {
					padding: space('x16'),
					marginBlockEnd: space('x20'),
					borderRadius: radius('full'),
					backgroundColor: themed('surface-neutral'),
				}),
			].join('\n\n'),
	},
	{
		file: component('StatesTitle.tsx'),
		generate: () =>
			constant(
				'statesTitleFrame',
				textPart({
					display: 'block',
					margin: 0,
					marginBlockEnd: space('x8'),
					textAlign: 'center',
					color: themed('font-default'),
					...fontScale('h3'),
				}),
			),
	},
	{
		file: component('StatesSubtitle.tsx'),
		generate: () => constant('statesSubtitleFrame', textPart({ ...column, marginBlockEnd: space('x24'), ...fontScale('p1') })),
	},
	{
		file: component('StatesSuggestion.tsx'),
		generate: () => constant('statesSuggestionFrame', viewPart({ ...column, marginBlockEnd: space('x24') })),
	},
	{
		file: component('StatesSuggestionText.tsx'),
		generate: () => constant('statesSuggestionTextFrame', textPart({ display: 'block', ...fontScale('p2m') })),
	},
	{
		file: component('StatesSuggestionList.tsx'),
		generate: () => constant('statesSuggestionListFrame', viewPart(column)),
	},
	{
		file: component('StatesSuggestionListItem.tsx'),
		generate: () =>
			[
				constant('statesSuggestionListItemFrame', textPart({ display: 'list-item', ...fontScale('p2m') })),
				constant('statesSuggestionListItemTextFrame', textPart({ display: 'inline', marginInlineStart: offScale(-4) })),
			].join('\n\n'),
	},
	{
		file: component('StatesLink.tsx'),
		generate: () => constant('statesLinkFrame', textPart({ marginBlock: space('x16'), color: themed('font-info'), ...fontScale('p2') })),
	},
] satisfies Target[];
