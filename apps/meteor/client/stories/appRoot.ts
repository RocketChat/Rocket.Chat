import type { MockedAppRootBuilder } from '@rocket.chat/mock-providers';

export type AppRootCustomizer = (root: MockedAppRootBuilder) => MockedAppRootBuilder;

/**
 * Story parameters that add a story's user, settings, endpoints or license to the mocked app root every story
 * renders in, keeping Rocket.Chat's real translations.
 */
export const appRoot = (customize: AppRootCustomizer) => ({ appRoot: customize });
