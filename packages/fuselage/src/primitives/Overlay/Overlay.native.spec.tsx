import { render, screen } from '@testing-library/react';

import { Overlay } from './Overlay.native';

const mockModal = jest.fn<void, [Record<string, unknown>]>();

jest.mock(
	'react-native',
	() => ({
		Modal: (props: { children?: React.ReactNode }) => {
			mockModal(props);
			return props.children;
		},
	}),
	{ virtual: true },
);

const modal = () => mockModal.mock.lastCall?.[0] as { onRequestClose: (event: unknown) => void; [prop: string]: unknown };

it('shows its children above the page, which stays in sight', () => {
	render(<Overlay>Above the page</Overlay>);

	expect(screen.getByText('Above the page')).toBeInTheDocument();
	expect(modal()).toMatchObject({ visible: true, transparent: true });
});

it('stays mounted while closed, so it can animate out', () => {
	render(
		<Overlay open={false} animation='slide'>
			Above the page
		</Overlay>,
	);

	expect(modal()).toMatchObject({ visible: false, animationType: 'slide' });
});

it('asks its owner to close it when the user goes back, without the event', () => {
	const onDismiss = jest.fn();
	render(<Overlay onDismiss={onDismiss}>Above the page</Overlay>);

	modal().onRequestClose({ nativeEvent: null });

	expect(onDismiss.mock.calls).toEqual([[]]);
});

it('ignores a user who goes back when nobody listens', () => {
	render(<Overlay>Above the page</Overlay>);

	expect(() => modal().onRequestClose({ nativeEvent: null })).not.toThrow();
});
