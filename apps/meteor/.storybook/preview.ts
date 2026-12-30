import { faker } from '@faker-js/faker';
import { faker as fakerEn } from '@faker-js/faker/locale/en';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { appRootDecorator, languageGlobalTypes, languageInitialGlobals } from '@rocket.chat/storybook-config/app-root';
import { parameters, decorators } from '@rocket.chat/storybook-config/preview';
import type { Decorator, Preview } from '@storybook/react';

import type { AppRootCustomizer } from '../client/stories/appRoot';
import { RocketChatDecorator } from './decorators';
import '../client/lib/rooms/roomTypes';
import '../client/styles/main.css';
import 'highlight.js/styles/github.css';

const FAKER_SEED = 1;

const seedFakers = () => {
	faker.seed(FAKER_SEED);
	fakerEn.seed(FAKER_SEED);
};

// Story files build fake data when they load, before any `beforeEach`.
seedFakers();

const AppRootDecorator: Decorator = (Story, context) =>
	appRootDecorator(mockAppRoot, context.parameters.appRoot as AppRootCustomizer | undefined)(Story, context);

const preview: Preview = {
	parameters: {
		...parameters,
	},
	decorators: [...decorators, RocketChatDecorator, AppRootDecorator],
	beforeEach: seedFakers,
	globalTypes: languageGlobalTypes,
	initialGlobals: languageInitialGlobals,
	tags: ['autodocs'],
};

export default preview;
