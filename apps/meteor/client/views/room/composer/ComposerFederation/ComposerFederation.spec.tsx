import type { LicenseModule } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

import FakeRoomProvider from '../../../../../tests/mocks/client/FakeRoomProvider';
import { createFakeLicenseInfo } from '../../../../../tests/mocks/data';
import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { setMatrixSendWait } from '../../../../lib/chats/matrixSendWait';
import { ChatContext } from '../../contexts/ChatContext';
import ComposerContainer from '../ComposerContainer';
import type { ComposerActions } from '../hooks/useComposerActions';
import ComposerFederation from './ComposerFederation';

jest.mock('../hooks/useComposerState', () => ({ useComposerState: () => ({ kind: 'federation', blocked: false }) }));
jest.mock('../ComposerOmnichannel', () => ({ __esModule: true, default: () => null }));
jest.mock('../ComposerSelectMessages', () => ({ __esModule: true, default: () => null }));
jest.mock('../ComposerAirGappedRestricted', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../../lib/SDKClient', () => ({ sdk: {} }));

jest.mock('../ComposerMessage', () => ({
	__esModule: true,
	default: ({ children }: { children: ReactNode }) => <div data-testid='composer-message'>{children}</div>,
}));

const appRoot = ({ enabled = true, activeModules = ['federation'] }: { enabled?: boolean; activeModules?: LicenseModule[] } = {}) =>
	mockAppRoot()
		.withJohnDoe()
		.withTranslations('en', 'core', {
			Federation_Matrix_Send_waiting: 'Waiting for Matrix devices',
			Cancel: 'Cancel',
			Federation_Matrix_Federated_Description_disabled: 'Federation is currently disabled on this workspace',
			Federation_Matrix_join_public_rooms_is_premium: 'Join federated rooms is a Premium feature',
			Federation_Matrix_Federated_Description_invalid_version:
				'This room was created by an old Federation version and its blocked indeterminately. <1>Click here</1> for more information about Matrix Federation support',
		})
		.withSetting('Federation_Service_Enabled', enabled ?? true)
		.withEndpoint('GET', '/v1/licenses.info', () => ({
			license: createFakeLicenseInfo({ activeModules }),
		}))
		.wrap((children) => <FakeRoomProvider>{children}</FakeRoomProvider>)
		.build();

const actions: ComposerActions = {
	onJoin: jest.fn(),
	onSend: jest.fn(),
	onTyping: jest.fn(),
	onNavigateToPreviousMessage: jest.fn(),
	onNavigateToNextMessage: jest.fn(),
};

describe('ComposerFederation', () => {
	it('should display blocked composer if federation version is invalid', () => {
		render(<ComposerFederation blocked actions={actions} />, {
			wrapper: appRoot(),
		});

		expect(screen.getByText(/This room was created by an old Federation version and its blocked indeterminately/)).toBeInTheDocument();
	});

	it('should display disabled composer if federation is disabled', () => {
		render(<ComposerFederation actions={actions} />, {
			wrapper: appRoot({ enabled: false }),
		});

		expect(screen.getByText('Federation is currently disabled on this workspace')).toBeInTheDocument();
	});

	it('should display disabled composer with premium message if federation addon is missing', () => {
		render(<ComposerFederation actions={actions} />, {
			wrapper: appRoot({ activeModules: [] }),
		});

		expect(screen.getByText('Join federated rooms is a Premium feature')).toBeInTheDocument();
	});

	it('shows a cancellable wait only for the affected composer and removes it without unmounting the draft', async () => {
		const chat = {} as ChatAPI;
		const cancel = jest.fn();
		render(
			<ChatContext.Provider value={chat}>
				<ComposerFederation actions={actions} />
			</ChatContext.Provider>,
			{ wrapper: appRoot() },
		);
		const composer = await screen.findByTestId('composer-message');
		act(() => setMatrixSendWait(chat, cancel));
		expect(screen.getByRole('status')).toHaveTextContent('Waiting for Matrix devices');
		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(cancel).toHaveBeenCalledTimes(1);
		act(() => setMatrixSendWait(chat));
		expect(screen.queryByRole('status')).not.toBeInTheDocument();
		expect(screen.getByTestId('composer-message')).toBe(composer);
	});

	it('lets a thread author turn off the broadcast before sending', async () => {
		render(
			<ComposerContainer tmid='root'>
				<label>
					<input type='checkbox' defaultChecked />
					Also send to channel
				</label>
			</ComposerContainer>,
			{ wrapper: appRoot() },
		);
		expect(await screen.findByTestId('composer-message')).toBeInTheDocument();
		const broadcast = screen.getByRole('checkbox', { name: 'Also send to channel' });
		await userEvent.click(broadcast);
		expect(broadcast).not.toBeChecked();
	});

	it('should display normal composer if federation is enabled and valid', async () => {
		render(<ComposerFederation actions={actions} />, { wrapper: appRoot() });

		const composer = await screen.findByTestId('composer-message');
		expect(composer).toBeInTheDocument();
	});
});
