import { mockAppRoot } from '@rocket.chat/mock-providers';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { act, screen, renderHook, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { ReactNode } from 'react';
import { Suspense } from 'react';

import GenericModal from './GenericModal';
import ModalProviderWithRegion from '../../../providers/ModalProvider/ModalProviderWithRegion';

const renderModal = (modalElement: ReactNode) => {
	const {
		result: { current: setModal },
	} = renderHook(() => useSetModal(), {
		wrapper: mockAppRoot()
			.wrap((children) => (
				<Suspense fallback={null}>
					<ModalProviderWithRegion>{children}</ModalProviderWithRegion>
				</Suspense>
			))
			.build(),
	});

	act(() => {
		setModal(modalElement);
	});

	return { setModal };
};

describe('renders', () => {
	it('should have no accessibility violations when rendered', async () => {
		renderModal(<GenericModal title='Modal' />);

		const results = await axe(await screen.findByRole('dialog', { name: 'Modal' }));
		expect(results).toHaveNoViolations();
	});
});

describe('callbacks', () => {
	it('should call onClose callback when dismissed', async () => {
		const handleClose = jest.fn();

		renderModal(<GenericModal title='Modal' onClose={handleClose} />);

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.keyboard('{Escape}');

		expect(screen.queryByRole('heading', { name: 'Modal' })).not.toBeInTheDocument();

		expect(handleClose).toHaveBeenCalled();
	});

	it('should call onDismiss and not call onClose', async () => {
		const onDismiss = jest.fn(() => undefined);
		const onClose = jest.fn(() => undefined);

		renderModal(<GenericModal title='Modal' onDismiss={onDismiss} onClose={onClose} />);

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.keyboard('{Escape}');

		expect(onDismiss).toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});

	it('should NOT call onClose callback when confirmed', async () => {
		const handleConfirm = jest.fn();
		const handleClose = jest.fn();

		const { setModal } = renderModal(<GenericModal title='Modal' onConfirm={handleConfirm} onClose={handleClose} />);

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));

		expect(handleConfirm).toHaveBeenCalled();

		act(() => {
			setModal(null);
		});

		expect(screen.queryByRole('heading', { name: 'Modal' })).not.toBeInTheDocument();

		expect(handleClose).not.toHaveBeenCalled();
	});

	it('should NOT call onClose callback when cancelled', async () => {
		const handleCancel = jest.fn();
		const handleClose = jest.fn();

		const { setModal } = renderModal(<GenericModal title='Modal' onCancel={handleCancel} onClose={handleClose} />);

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

		expect(handleCancel).toHaveBeenCalled();

		act(() => {
			setModal(null);
		});

		expect(screen.queryByRole('heading', { name: 'Modal' })).not.toBeInTheDocument();

		expect(handleClose).not.toHaveBeenCalled();
	});
});

describe('confirm button', () => {
	it('shows the confirm icon before the confirm text', async () => {
		renderModal(<GenericModal title='Modal' confirmText='Schedule' confirmIcon='send' onConfirm={jest.fn()} />);

		const button = await screen.findByRole('button', { name: 'Schedule' });

		// oxlint-disable-next-line testing-library/no-node-access -- the icon is decorative, so it has no role or name to query by
		expect(within(button).getByText('Schedule').firstChild).toHaveClass('rcx-icon--name-send');
	});
});
