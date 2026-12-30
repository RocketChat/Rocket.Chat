import type { LayoutContextValue } from '@rocket.chat/ui-contexts';
import { LayoutContext, useLayout } from '@rocket.chat/ui-contexts';
import type { Decorator } from '@storybook/react';

type LayoutOverrides = Partial<Omit<LayoutContextValue, 'sidebar' | 'navbar' | 'sidePanel'>> & {
	sidebar?: Partial<LayoutContextValue['sidebar']>;
};

/** Renders the story as the workspace looks in another layout, such as embedded in another page or on a small screen. */
export const layoutDecorator = ({ sidebar, ...overrides }: LayoutOverrides): Decorator => {
	const LayoutDecorator: Decorator = (Story) => {
		const layout = useLayout();

		return (
			<LayoutContext.Provider value={{ ...layout, ...overrides, sidebar: { ...layout.sidebar, ...sidebar } }}>
				<Story />
			</LayoutContext.Provider>
		);
	};

	return LayoutDecorator;
};
