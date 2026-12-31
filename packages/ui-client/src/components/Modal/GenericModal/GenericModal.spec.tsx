import { mockAppRoot } from '@rocket.chat/mock-providers';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { act, screen, renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { ReactNode } from 'react';
import { Suspense } from 'react';

import ModalProviderWithRegion from '../../../providers/ModalProvider/ModalProviderWithRegion';
import GenericModal from './GenericModal';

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

	it('should NOT call onClose callback when submitted', async () => {
		let setModalRef: ((modal: ReactNode) => void) | undefined;
		const handleSubmit = jest.fn(async () => {
			act(() => {
				setModalRef?.(null);
			});
		});
		const handleClose = jest.fn();

		const { setModal } = renderModal(<GenericModal title='Modal' onSubmit={handleSubmit} onClose={handleClose} />);
		setModalRef = setModal;

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));

		expect(handleSubmit).toHaveBeenCalled();
		expect(screen.queryByRole('heading', { name: 'Modal' })).not.toBeInTheDocument();

		expect(handleClose).not.toHaveBeenCalled();
	});

	it('should call onDismiss when dismissed after a submit that left the modal open', async () => {
		const handleSubmit = jest.fn(async () => undefined);
		const onDismiss = jest.fn();

		renderModal(<GenericModal title='Modal' onSubmit={handleSubmit} onDismiss={onDismiss} />);

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));

		expect(handleSubmit).toHaveBeenCalled();
		expect(screen.getByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.keyboard('{Escape}');

		expect(screen.queryByRole('heading', { name: 'Modal' })).not.toBeInTheDocument();
		expect(onDismiss).toHaveBeenCalled();
	});

	it('should NOT call onDismiss when a submit replaces the modal', async () => {
		const onDismiss = jest.fn();
		let setModalRef: ((modal: ReactNode) => void) | undefined;
		const handleSubmit = jest.fn(async () => {
			act(() => {
				setModalRef?.(<GenericModal title='Next' />);
			});
		});

		const { setModal } = renderModal(<GenericModal title='Modal' onSubmit={handleSubmit} onDismiss={onDismiss} />);
		setModalRef = setModal;

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));

		expect(await screen.findByRole('heading', { name: 'Next' })).toBeInTheDocument();
		expect(onDismiss).not.toHaveBeenCalled();
	});

	it('should call onDismiss when dismissed while a submit is still pending', async () => {
		const handleSubmit = jest.fn(() => new Promise<void>(() => undefined));
		const onDismiss = jest.fn();

		renderModal(<GenericModal title='Modal' onSubmit={handleSubmit} onDismiss={onDismiss} />);

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));

		expect(handleSubmit).toHaveBeenCalled();

		await userEvent.keyboard('{Escape}');

		expect(screen.queryByRole('heading', { name: 'Modal' })).not.toBeInTheDocument();
		expect(onDismiss).toHaveBeenCalled();
	});

	it('should NOT call onDismiss when an earlier submit settles before a later one replaces the modal', async () => {
		const onDismiss = jest.fn();
		let setModalRef: ((modal: ReactNode) => void) | undefined;
		let settleFirst: (() => void) | undefined;
		let settleSecond: (() => void) | undefined;
		const handleSubmit = jest
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<void>((resolve) => {
						settleFirst = resolve;
					}),
			)
			.mockImplementationOnce(
				() =>
					new Promise<void>((resolve) => {
						settleSecond = () => {
							act(() => {
								setModalRef?.(<GenericModal title='Next' />);
							});
							resolve();
						};
					}),
			);

		const { setModal } = renderModal(<GenericModal title='Modal' onSubmit={handleSubmit} onDismiss={onDismiss} />);
		setModalRef = setModal;

		expect(await screen.findByRole('heading', { name: 'Modal' })).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));
		await userEvent.click(screen.getByRole('button', { name: 'Ok' }));

		expect(handleSubmit).toHaveBeenCalledTimes(2);

		await act(async () => {
			settleFirst?.();
		});
		await act(async () => {
			settleSecond?.();
		});

		expect(await screen.findByRole('heading', { name: 'Next' })).toBeInTheDocument();
		expect(onDismiss).not.toHaveBeenCalled();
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
