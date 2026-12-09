import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import GenericMenu from './GenericMenu';

const mockedFunction = jest.fn();
const regular = {
	items: [
		{
			id: 'edit',
			content: 'Edit',
			icon: 'pencil' as const,
			onClick: mockedFunction,
		},
	],
};
const danger = {
	items: [
		{
			id: 'delete',
			content: 'Delete',
			icon: 'trash' as const,
			onClick: () => null,
			variant: 'danger',
		},
	],
};

const sections = [regular, danger];

describe('Room Actions Menu', () => {
	it('should render kebab menu with the list content', async () => {
		render(<GenericMenu title='Kebab' sections={sections} />, { wrapper: mockAppRoot().build() });

		await userEvent.click(screen.getByRole('button'));

		expect(await screen.findByText('Edit')).toBeInTheDocument();
		expect(await screen.findByText('Delete')).toBeInTheDocument();
	});

	it('should have two different sections, regular and danger', async () => {
		render(<GenericMenu title='Kebab' sections={sections} />, { wrapper: mockAppRoot().build() });

		await userEvent.click(screen.getByRole('button'));

		expect(screen.getAllByRole('presentation')).toHaveLength(2);
		expect(screen.getByRole('separator')).toBeInTheDocument();
	});

	it('should call the action when item clicked', async () => {
		render(<GenericMenu title='Kebab' sections={sections} />, { wrapper: mockAppRoot().build() });

		await userEvent.click(screen.getByRole('button'));
		await userEvent.click(screen.getAllByRole('menuitem')[0]);

		expect(mockedFunction).toHaveBeenCalled();
	});
});

describe('Section selection', () => {
	const openSettings = jest.fn();
	const deviceSections = [
		{
			title: 'Camera',
			items: [
				{ id: 'front', content: 'Front camera' },
				{ id: 'back', content: 'Back camera' },
			],
		},
		{
			title: 'Background',
			selectionMode: 'none' as const,
			items: [{ id: 'settings', content: 'Settings', onClick: openSettings }],
		},
	];

	it('should read the rows of a section with its own selection mode apart from the menu', async () => {
		render(<GenericMenu title='Camera options' selectionMode='multiple' selectedKeys={['front']} sections={deviceSections} />, {
			wrapper: mockAppRoot().build(),
		});

		await userEvent.click(screen.getByRole('button'));

		expect(await screen.findByRole('menuitemcheckbox', { name: 'Front camera' })).toHaveAttribute('aria-checked', 'true');
		expect(screen.getByRole('menuitemcheckbox', { name: 'Back camera' })).toHaveAttribute('aria-checked', 'false');
		expect(screen.getByRole('menuitem', { name: 'Settings' })).not.toHaveAttribute('aria-checked');
	});

	it('should run a command row of a section without selection and close the menu', async () => {
		render(<GenericMenu title='Camera options' selectionMode='multiple' selectedKeys={['front']} sections={deviceSections} />, {
			wrapper: mockAppRoot().build(),
		});

		await userEvent.click(screen.getByRole('button'));
		await userEvent.click(await screen.findByRole('menuitem', { name: 'Settings' }));

		expect(openSettings).toHaveBeenCalled();
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	it('should show the picked rows of a section from its own selected keys', async () => {
		render(
			<GenericMenu
				title='Camera options'
				sections={[{ title: 'Camera', selectionMode: 'single', selectedKeys: ['back'], items: deviceSections[0].items }]}
			/>,
			{ wrapper: mockAppRoot().build() },
		);

		await userEvent.click(screen.getByRole('button'));

		expect(await screen.findByRole('menuitemradio', { name: 'Back camera' })).toHaveAttribute('aria-checked', 'true');
		expect(screen.getByRole('menuitemradio', { name: 'Front camera' })).toHaveAttribute('aria-checked', 'false');
	});

	it('should keep a disabled row disabled in a section with its own selection mode', async () => {
		const onClick = jest.fn();
		render(
			<GenericMenu
				title='Camera options'
				selectionMode='multiple'
				sections={[
					{ title: 'Background', selectionMode: 'none', items: [{ id: 'settings', content: 'Settings', disabled: true, onClick }] },
				]}
			/>,
			{ wrapper: mockAppRoot().build() },
		);

		await userEvent.click(screen.getByRole('button'));
		const settings = await screen.findByRole('menuitem', { name: 'Settings' });
		await userEvent.click(settings);

		expect(settings).toHaveAttribute('aria-disabled', 'true');
		expect(onClick).not.toHaveBeenCalled();
	});
});
