import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import DeviceMenu from './DeviceMenu.js';
import type { DeviceMenuChoices } from './DeviceMenu.js';
import { DeviceSelectionProvider } from './DeviceSelectionContext.js';

const devices = [
	{ deviceId: 'brio', kind: 'videoinput', label: 'Logitech BRIO (046d:085e)', groupId: 'brio' },
] as unknown as MediaDeviceInfo[];

const renderMenu = (choices: DeviceMenuChoices[], select = jest.fn()) =>
	render(
		<DeviceSelectionProvider value={{ devices, selectedIds: { videoinput: 'brio' }, select }}>
			<DeviceMenu kinds={['videoinput']} title='Camera' placement='top-end' choices={choices} button={<button type='button' />} />
		</DeviceSelectionProvider>,
		{ wrapper: mockAppRoot().build() },
	);

const qualities = (onSelect: jest.Mock): DeviceMenuChoices => ({
	title: 'Resolution',
	choices: [
		{ type: 'choice', id: 'auto', name: 'Auto', selected: true, onSelect },
		{ type: 'choice', id: 'h720', name: '720p', note: 'Sending 720p', selected: false, onSelect },
	],
});

// The choices share the menu with the devices, so picking one must not be mistaken for picking a device.
it('offers the choices under the devices, and picks one without switching the device', async () => {
	const onSelect = jest.fn();
	const select = jest.fn();
	renderMenu([qualities(onSelect)], select);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));
	expect(await screen.findByText('Logitech BRIO')).toBeInTheDocument();
	expect(screen.getByText('Sending 720p')).toBeInTheDocument();

	await userEvent.click(screen.getByText('720p'));

	expect(onSelect).toHaveBeenCalledTimes(1);
	expect(select).not.toHaveBeenCalled();
});

it('does nothing for the choice already in use', async () => {
	const onSelect = jest.fn();
	renderMenu([qualities(onSelect)]);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));
	await userEvent.click(await screen.findByText('Auto'));

	expect(onSelect).not.toHaveBeenCalled();
});

it('offers a disabled choice as unavailable', async () => {
	const onSelect = jest.fn();
	renderMenu([{ title: 'Resolution', choices: [{ type: 'choice', id: 'h720', name: '720p', selected: false, disabled: true, onSelect }] }]);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));

	expect(await screen.findByRole('menuitemcheckbox', { name: /720p/ })).toHaveAttribute('aria-disabled', 'true');
});

it('turns a toggle over whichever way it is, and runs an action', async () => {
	const onToggle = jest.fn();
	const onAction = jest.fn();
	renderMenu([
		{
			title: 'Background',
			choices: [
				{ type: 'toggle', id: 'effect', name: 'Background effect', checked: true, onToggle },
				{ type: 'action', id: 'settings', name: 'Background settings…', onAction },
			],
		},
	]);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));
	await userEvent.click(await screen.findByText('Background effect'));
	expect(onToggle).toHaveBeenCalledTimes(1);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));
	await userEvent.click(await screen.findByText('Background settings…'));
	expect(onAction).toHaveBeenCalledTimes(1);
});

it('does nothing for a disabled toggle', async () => {
	const onToggle = jest.fn();
	renderMenu([
		{
			title: 'Background',
			choices: [{ type: 'toggle', id: 'effect', name: 'Background effect', checked: false, disabled: true, onToggle }],
		},
	]);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));
	await userEvent.click(await screen.findByText('Background effect'));

	expect(onToggle).not.toHaveBeenCalled();
});

// Screen readers only hear which row is in use from the menu, not from the radio.
it('marks the device and the choices in use as checked, and nothing else', async () => {
	const onSelect = jest.fn();
	renderMenu([
		qualities(onSelect),
		{ title: 'Background', choices: [{ type: 'toggle', id: 'effect', name: 'Background effect', checked: true, onToggle: jest.fn() }] },
	]);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));

	expect(await screen.findByRole('menuitemcheckbox', { name: /Logitech BRIO/ })).toHaveAttribute('aria-checked', 'true');
	expect(screen.getByRole('menuitemcheckbox', { name: /Auto/ })).toHaveAttribute('aria-checked', 'true');
	expect(screen.getByRole('menuitemcheckbox', { name: /720p/ })).toHaveAttribute('aria-checked', 'false');
	expect(screen.getByRole('menuitemcheckbox', { name: /Background effect/ })).toHaveAttribute('aria-checked', 'true');
});

it('closes a menu of one kind once something is chosen, as before', async () => {
	const onSelect = jest.fn();
	renderMenu([qualities(onSelect)]);

	await userEvent.click(screen.getByRole('button', { name: 'Camera' }));
	await userEvent.click(await screen.findByText('720p'));

	expect(onSelect).toHaveBeenCalledTimes(1);
	expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});
