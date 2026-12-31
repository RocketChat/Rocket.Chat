import { RouterContext } from '@rocket.chat/ui-contexts';
import type { ContextType, ReactNode } from 'react';
import { useContext, useMemo } from 'react';
import { action } from 'storybook/actions';

const logAction = action('RouterContext');

export type RouterContextMockProps = {
	children: ReactNode;
};

const RouterContextMock = ({ children }: RouterContextMockProps) => {
	const parent = useContext(RouterContext);

	const value = useMemo(
		(): ContextType<typeof RouterContext> => ({
			...parent,
			navigate: (...args): void => {
				logAction('navigate', ...args);
			},
		}),
		[parent],
	);

	return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
};

export default RouterContextMock;
