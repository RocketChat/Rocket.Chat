import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';

import { ConferenceContext } from '../../context/ConferenceContext.js';
import type { ConferenceMember } from '../../context/definitions.js';
import { buildConferenceContext } from '../../fixtures/storyFixtures.js';
import { buildConferenceMember } from '../../fixtures/testFixtures.js';
import type { PluginFeature, PluginParticipant, ProviderPluginControls } from '../../lib/providerPlugin.js';
import { PLUGIN_FEATURES } from '../../lib/providerPlugin.js';
import CallMembersPanel from './CallMembersPanel.js';

const actions = {
	mute: jest.fn(),
	muteVideo: jest.fn(),
	admit: jest.fn(),
	disconnect: jest.fn(),
	spotlight: jest.fn(),
	raiseHand: jest.fn(),
	setRole: jest.fn(),
};

const buildParticipant = (overrides: Partial<PluginParticipant> & Pick<PluginParticipant, 'uuid'>): PluginParticipant => ({
	displayName: overrides.uuid,
	isWaiting: false,
	isHost: false,
	isMuted: false,
	isClientMuted: false,
	isCameraMuted: false,
	isPresenting: false,
	isSpotlight: false,
	raisedHand: false,
	...overrides,
	can: {
		control: true,
		mute: true,
		disconnect: true,
		transfer: true,
		spotlight: true,
		fecc: true,
		raiseHand: true,
		changeLayout: true,
		...overrides.can,
	},
});

const buildProvider = ({
	participants = [],
	features = [...PLUGIN_FEATURES],
	self,
}: Partial<Pick<ProviderPluginControls, 'participants' | 'self'>> & { features?: PluginFeature[] } = {}): ProviderPluginControls => ({
	features: new Set(features),
	participants,
	self,
	actions,
});

const ada = buildConferenceMember({ _id: 'ada', username: 'ada', name: 'Ada Lovelace' });
const grace = buildConferenceMember({ _id: 'grace', username: 'grace', name: 'Grace Hopper', joined: false });

const appRoot = mockAppRoot().withJohnDoe().withTranslations('en', 'core', {
	Admit: 'Admit',
	Call_actions_for_participant: 'Call actions for {{name}}',
	External_participant: 'External participant',
	In_call: 'In call',
	Add_people: 'Add people',
	Members: 'Members',
	Not_in_the_call: 'Not in the call',
	People: 'People',
	Reject: 'Reject',
	Waiting_to_join: 'Waiting to join',
});

const renderPanel = (provider?: ProviderPluginControls, members: ConferenceMember[] = [ada, grace]) => {
	const AppRoot = appRoot.build();
	const conference = buildConferenceContext({ call: { members }, provider });

	const wrapper = ({ children }: { children: ReactNode }) => (
		<AppRoot>
			<ConferenceContext.Provider value={conference}>{children}</ConferenceContext.Provider>
		</AppRoot>
	);

	return render(<CallMembersPanel onClose={jest.fn()} />, { wrapper });
};

const group = (name: string) => within(screen.getByRole('list', { name }));

const renderPanelFor = (call: { canAddPeople: boolean }) => {
	const AppRoot = appRoot.build();
	const conference = buildConferenceContext({ call: { members: [ada], ...call }, room: { rid: 'room-id' } });

	return render(<CallMembersPanel onClose={jest.fn()} />, {
		wrapper: ({ children }: { children: ReactNode }) => (
			<AppRoot>
				<ConferenceContext.Provider value={conference}>{children}</ConferenceContext.Provider>
			</AppRoot>
		),
	});
};

beforeEach(() => jest.clearAllMocks());

describe('CallMembersPanel', () => {
	it('offers to add people to the call', () => {
		renderPanelFor({ canAddPeople: true });

		expect(screen.getByRole('button', { name: 'Add people' })).toBeInTheDocument();
	});

	// A federated call takes only the room's members, and the people the picker offers are the ones outside it.
	it('does not offer to add people to a call that takes nobody from outside the room', () => {
		renderPanelFor({ canAddPeople: false });

		expect(screen.queryByRole('button', { name: 'Add people' })).not.toBeInTheDocument();
	});

	// Every provider that doesn't speak the protocol, and every call before its plugin has said anything.
	it('is our own membership, with nothing to press, when no provider is speaking', () => {
		renderPanel();

		expect(group('In call').getByText('ada')).toBeInTheDocument();
		expect(group('Not in the call').getByText('grace')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /Call actions/ })).not.toBeInTheDocument();
	});

	it('hands a member the controls of the participant they were resolved to', () => {
		renderPanel(
			buildProvider({
				participants: [buildParticipant({ uuid: 'p-ada', displayName: 'Ada Lovelace' })],
				self: { canControl: true } as ProviderPluginControls['self'],
			}),
		);

		expect(group('In call').getByRole('button', { name: 'Call actions for ada' })).toBeInTheDocument();
		// Nobody in the roster answers for Grace, so there is nothing a request about her could name.
		expect(group('Not in the call').queryByRole('button', { name: /Call actions/ })).not.toBeInTheDocument();
	});

	// Guests with a link, dial-ins, anyone who arrived at the provider by an address rather than an invitation.
	it('shows a participant belonging to no member as an external row in the call', () => {
		renderPanel(
			buildProvider({
				participants: [buildParticipant({ uuid: 'p-guest', displayName: 'Someone Else' })],
				self: { canControl: true } as ProviderPluginControls['self'],
			}),
		);

		expect(group('In call').getByText('Someone Else')).toBeInTheDocument();
		expect(group('In call').getByText('External participant')).toBeInTheDocument();
		expect(group('In call').getByRole('button', { name: 'Call actions for Someone Else' })).toBeInTheDocument();
	});

	// Ahead of both other groups, because everyone in it is waiting on somebody looking at this panel. The
	// viewer has to control the conference for the door to be theirs to open — the provider says nothing about
	// controlling someone who is not in the call yet, so it cannot come from the waiting participant.
	it('puts whoever is in the lobby in a group of their own, with the two answers they need', async () => {
		renderPanel(
			buildProvider({
				participants: [buildParticipant({ uuid: 'p-ada', displayName: 'ada', isWaiting: true })],
				self: { canControl: true } as ProviderPluginControls['self'],
			}),
		);

		expect(screen.getByRole('list', { name: 'Waiting to join' })).toBeInTheDocument();
		expect(screen.queryByRole('list', { name: 'In call' })).not.toBeInTheDocument();

		await userEvent.click(group('Waiting to join').getByRole('button', { name: 'Admit' }));
		expect(actions.admit).toHaveBeenCalledWith('p-ada');

		await userEvent.click(group('Waiting to join').getByRole('button', { name: 'Reject' }));
		expect(actions.disconnect).toHaveBeenCalledWith('p-ada');
	});
});
