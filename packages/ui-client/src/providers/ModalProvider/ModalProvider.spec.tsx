import { mockAppRoot } from '@rocket.chat/mock-providers';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ForwardedRef, ReactNode } from 'react';
import { Suspense, createContext, createRef, forwardRef, useContext, useImperativeHandle, useState } from 'react';

import ModalProvider from './ModalProvider.js';
import ModalProviderWithRegion from './ModalProviderWithRegion.js';
import GenericModal from '../../components/Modal/GenericModal/index.js';
import ModalRegion from '../../components/Modal/ModalRegion.js';
import { imperativeModal } from '../../helpers/imperativeModal.js';

const StatefulModal = ({ title }: { title: string }) => {
	const [releaseNotes, setReleaseNotes] = useState('');

	return (
		<GenericModal open title={title}>
			<input aria-label='Release notes' value={releaseNotes} onChange={(event) => setReleaseNotes(event.target.value)} />
		</GenericModal>
	);
};

const renderWithSuspense = (ui: ReactNode) =>
	render(ui, {
		wrapper: mockAppRoot()
			.wrap((children) => <Suspense fallback={null}>{children}</Suspense>)
			.build(),
	});

describe('via useSetModal', () => {
	const ModalTitleContext = createContext('default');

	type ModalOpenerAPI = { open: () => void };

	const ModalOpener = forwardRef((_: unknown, ref: ForwardedRef<ModalOpenerAPI>) => {
		const setModal = useSetModal();
		const title = useContext(ModalTitleContext);
		useImperativeHandle(ref, () => ({
			open: () => {
				setModal(<GenericModal open title={title} />);
			},
		}));

		return null;
	});

	it('should render a modal', async () => {
		const modalOpenerRef = createRef<ModalOpenerAPI>();

		renderWithSuspense(
			<ModalProviderWithRegion>
				<ModalOpener ref={modalOpenerRef} />
			</ModalProviderWithRegion>,
		);

		act(() => {
			modalOpenerRef.current?.open();
		});

		expect(await screen.findByRole('dialog', { name: 'default' })).toBeInTheDocument();
	});

	it('should render a modal that consumes a context', async () => {
		const modalOpenerRef = createRef<ModalOpenerAPI>();

		renderWithSuspense(
			<ModalTitleContext.Provider value='title from context'>
				<ModalProviderWithRegion>
					<ModalOpener ref={modalOpenerRef} />
				</ModalProviderWithRegion>
			</ModalTitleContext.Provider>,
		);
		act(() => {
			modalOpenerRef.current?.open();
		});

		expect(await screen.findByRole('dialog', { name: 'title from context' })).toBeInTheDocument();
	});

	it('should render a modal in another region', async () => {
		const modalOpener1Ref = createRef<ModalOpenerAPI>();
		const modalOpener2Ref = createRef<ModalOpenerAPI>();

		renderWithSuspense(
			<ModalTitleContext.Provider value='modal1'>
				<ModalProviderWithRegion>
					<ModalOpener ref={modalOpener1Ref} />
				</ModalProviderWithRegion>
				<ModalTitleContext.Provider value='modal2'>
					<ModalProviderWithRegion>
						<ModalOpener ref={modalOpener2Ref} />
					</ModalProviderWithRegion>
				</ModalTitleContext.Provider>
			</ModalTitleContext.Provider>,
		);

		act(() => {
			modalOpener1Ref.current?.open();
		});

		expect(await screen.findByRole('dialog', { name: 'modal1' })).toBeInTheDocument();

		act(() => {
			modalOpener2Ref.current?.open();
		});

		expect(await screen.findByRole('dialog', { name: 'modal2' })).toBeInTheDocument();
	});

	it('should not carry state from a replaced modal into its replacement', async () => {
		const statefulOpenerRef = createRef<ModalOpenerAPI>();

		const StatefulModalOpener = forwardRef((_: unknown, ref: ForwardedRef<ModalOpenerAPI>) => {
			const setModal = useSetModal();
			useImperativeHandle(ref, () => ({
				open: () => {
					setModal(<StatefulModal title='stateful' />);
				},
			}));

			return null;
		});

		renderWithSuspense(
			<ModalProviderWithRegion>
				<StatefulModalOpener ref={statefulOpenerRef} />
			</ModalProviderWithRegion>,
		);

		act(() => {
			statefulOpenerRef.current?.open();
		});

		await userEvent.type(await screen.findByLabelText<HTMLInputElement>('Release notes'), 'the user input');

		act(() => {
			statefulOpenerRef.current?.open();
		});

		expect(await screen.findByRole('dialog', { name: 'stateful' })).toBeInTheDocument();
		expect(screen.getByLabelText<HTMLInputElement>('Release notes').value).toBe('');
	});
});

describe('via imperativeModal', () => {
	it('should render a modal through imperative modal', async () => {
		renderWithSuspense(
			<ModalProvider>
				<ModalRegion />
			</ModalProvider>,
		);

		act(() => {
			imperativeModal.open({
				component: GenericModal,
				props: { title: 'imperativeModal', open: true },
			});
		});

		expect(await screen.findByRole('dialog', { name: 'imperativeModal' })).toBeInTheDocument();

		act(() => {
			imperativeModal.close();
		});

		expect(screen.queryByText('imperativeModal')).not.toBeInTheDocument();
	});

	it('should keep a covered modal mounted, so that going back to it preserves what the user typed', async () => {
		renderWithSuspense(
			<ModalProvider>
				<ModalRegion />
			</ModalProvider>,
		);

		act(() => {
			imperativeModal.open({ component: StatefulModal, props: { title: 'first' } });
		});

		const input = await screen.findByLabelText<HTMLInputElement>('Release notes');
		await userEvent.type(input, 'the user input');
		expect(input.value).toBe('the user input');

		act(() => {
			imperativeModal.push({
				component: GenericModal,
				props: { title: 'second', open: true },
			});
		});

		expect(await screen.findByRole('dialog', { name: 'second' })).toBeInTheDocument();

		act(() => {
			imperativeModal.close();
		});

		expect(await screen.findByRole('dialog', { name: 'first' })).toBeInTheDocument();
		expect(screen.getByLabelText<HTMLInputElement>('Release notes').value).toBe('the user input');
	});

	it('should not render a modal if no corresponding region exists', async () => {
		// ModalProviderWithRegion will always have a region identifier set
		// and imperativeModal will only render modals in the default region (e.g no region identifier)

		renderWithSuspense(<ModalProviderWithRegion />);

		act(() => {
			imperativeModal.open({
				component: GenericModal,
				props: { title: 'imperativeModal', open: true },
			});
		});

		expect(screen.queryByRole('dialog', { name: 'imperativeModal' })).not.toBeInTheDocument();
	});
});
