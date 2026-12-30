import type { StoryObj, Meta } from '@storybook/react';
import { action } from 'storybook/actions';

import { contextualbarDecorator } from '../../../../stories/decorators';
import AutoTranslate from './AutoTranslate';

export default {
	tags: ['visual-regression'],
	component: AutoTranslate,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [contextualbarDecorator],
	args: {
		language: 'en',
		languages: [
			['en', 'English'],
			['jp', 'Japanese'],
			['pt', 'Portuguese'],
		],
		translateEnable: true,
		encrypted: false,
		handleSwitch: action('handleSwitch'),
		handleChangeLanguage: action('handleChangeLanguage'),
		handleClose: action('handleClose'),
	},
} satisfies Meta<typeof AutoTranslate>;

export const Default: StoryObj<typeof AutoTranslate> = {
	name: 'AutoTranslate',
};

export const Disabled: StoryObj<typeof AutoTranslate> = {
	args: {
		translateEnable: false,
	},
};

export const Encrypted: StoryObj<typeof AutoTranslate> = {
	args: {
		translateEnable: false,
		encrypted: true,
	},
};
