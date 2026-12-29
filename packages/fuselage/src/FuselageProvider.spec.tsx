import { useThemeName } from '@tamagui/core';
import { render, screen } from '@testing-library/react';

import { FuselageProvider } from './FuselageProvider';

const ThemeName = () => <span data-testid='theme'>{useThemeName()}</span>;

describe('FuselageProvider', () => {
	let error: jest.SpyInstance;

	// jsdom cannot parse the `@scope` rule of the stylesheet Tamagui's provider injects on the web, and logs that
	const unexpectedErrors = () => error.mock.calls.filter(([first]) => !String(first).includes('Could not parse CSS stylesheet'));

	beforeEach(() => {
		error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		error.mockRestore();
	});

	it('renders its children in the light theme by default', () => {
		render(
			<FuselageProvider>
				<ThemeName />
			</FuselageProvider>,
		);

		expect(screen.getByTestId('theme')).toHaveTextContent(/^light$/);
		expect(unexpectedErrors()).toEqual([]);
	});

	it('follows a change of theme', () => {
		const { rerender } = render(
			<FuselageProvider theme='dark'>
				<ThemeName />
			</FuselageProvider>,
		);
		expect(screen.getByTestId('theme')).toHaveTextContent(/^dark$/);

		rerender(
			<FuselageProvider theme='high-contrast'>
				<ThemeName />
			</FuselageProvider>,
		);
		expect(screen.getByTestId('theme')).toHaveTextContent(/^high-contrast$/);
		expect(unexpectedErrors()).toEqual([]);
	});
});
