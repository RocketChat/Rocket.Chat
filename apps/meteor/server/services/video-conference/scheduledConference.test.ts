import { beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { createService, resetAll } from './testHarness';

const findOneByProviderNameAndSipAlias = sinon.stub();
const findOneLiveByScheduledConferenceId = sinon.stub();
const createGroup = sinon.stub().resolves('call1');
const setSipAliasById = sinon.stub();
const addMemberById = sinon.stub();
const findOneById = sinon.stub();
const findOneByEmailAddress = sinon.stub();
const findRoomById = sinon.stub();
const findActiveByEmailAddresses = sinon.stub();
const addUserToRoom = sinon.stub().resolves();
const createRoom = sinon.stub().resolves({ _id: 'discussion1' });
const hasPermissionAsync = sinon.stub();
const createScheduledConference = sinon.stub();
const findScheduledConferenceById = sinon.stub();
const findScheduledConferenceBySipAlias = sinon.stub();
const setScheduledConferenceDiscussionRid = sinon.stub();

const stubs = [
	findOneByProviderNameAndSipAlias,
	findOneLiveByScheduledConferenceId,
	createGroup,
	setSipAliasById,
	addMemberById,
	findOneById,
	findOneByEmailAddress,
	findActiveByEmailAddresses,
	addUserToRoom,
	createRoom,
	hasPermissionAsync,
	createScheduledConference,
	findScheduledConferenceById,
	findScheduledConferenceBySipAlias,
	setScheduledConferenceDiscussionRid,
	findRoomById,
];

const settingValues: Record<string, unknown> = {};

const user = { _id: 'user1', name: 'User One', username: 'user.one' };
const requester = { _id: 'requester1', name: 'Requester', username: 'requester', avatarETag: 'etag1' };

const duplicateKeyError = () => new Error('E11000 duplicate key error collection');

const VideoConfService = createService({
	models: {
		VideoConference: {
			findOneByProviderNameAndSipAlias,
			findOneLiveByScheduledConferenceId,
			createGroup,
			setSipAliasById,
			addMemberById,
		},
		Users: {
			findOneById,
			findOneByEmailAddress,
			findActiveByEmailAddresses,
			findByUsernames: () => ({ toArray: async () => [user] }),
		},
		Rooms: { findOneById: findRoomById },
		ScheduledConferences: {
			create: createScheduledConference,
			findOneById: findScheduledConferenceById,
			findOneBySipAlias: findScheduledConferenceBySipAlias,
			setDiscussionRidById: setScheduledConferenceDiscussionRid,
		},
	},
	overrides: {
		'../../settings': { settings: { get: (key: string) => settingValues[key] } },
		'../../lib/rooms/createRoom': { createRoom },
		'../../lib/authorization/hasPermission': { hasAtLeastOnePermissionAsync: async () => true, hasPermissionAsync },
		'@rocket.chat/core-services': {
			api: { broadcast: sinon.stub().resolves() },
			ServiceClassInternal: class {
				onEvent() {
					/* no-op */
				}
			},
			Message: { saveSystemMessage: sinon.stub().resolves() },
			Room: { addUserToRoom },
		},
	},
});

let service: any;

beforeEach(() => {
	service = new VideoConfService();
	resetAll(...stubs);
	stubs.forEach((stub) => stub.resetBehavior());

	findOneByProviderNameAndSipAlias.resolves(null);
	findOneLiveByScheduledConferenceId.resolves(null);
	createGroup.resolves('call1');
	setSipAliasById.resolves();
	addMemberById.resolves();
	findOneById.callsFake(async (uid: string) => [user, requester].find(({ _id }) => _id === uid) ?? null);
	findOneByEmailAddress.resolves({ _id: 'requester1', active: true });
	findActiveByEmailAddresses.returns({ toArray: sinon.stub().resolves([]) });
	addUserToRoom.resolves();
	createRoom.resolves({ _id: 'discussion1' });
	hasPermissionAsync.resolves(true);
	createScheduledConference.resolves('booking1');
	findScheduledConferenceById.resolves(null);
	findScheduledConferenceBySipAlias.resolves(null);
	setScheduledConferenceDiscussionRid.resolves();
	findRoomById.resolves({ _id: 'parent1', t: 'c', fname: 'External calls' });

	settingValues.Pexip_Integration_Enabled = true;
	settingValues.Pexip_Integration_SIP_AddAlias = true;
	settingValues.Pexip_Integration_PersistentChat_ExternalRoom = [{ _id: 'external1' }];
	settingValues.UI_Use_Real_Name = false;
	settingValues.Site_Url = 'https://chat.example.com/';
	settingValues.Pexip_Integration_Outlook_AddIn_Text_With_Alias = 'Join at {url} or dial {sipAlias} # ({sipAlias}), PIN {guestPin}';
	settingValues.Pexip_Integration_Outlook_AddIn_Text_Without_Alias = 'Join at {url}';
});

const booking = (overrides: Record<string, unknown> = {}) => ({
	_id: 'booking1',
	uid: 'requester1',
	requesterEmail: 'requester@example.com',
	inviteeEmails: [],
	discussionRid: 'discussion1',
	createdAt: new Date('2026-11-09T00:00:00.000Z'),
	_updatedAt: new Date('2026-11-09T00:00:00.000Z'),
	...overrides,
});

describe('VideoConfService.initializeOrJoinScheduledConference', () => {
	// The alias is only meaningful while the workspace hands them out; without that there is nothing it names.
	it('should refuse when Pexip is off', async () => {
		settingValues.Pexip_Integration_Enabled = false;

		await expect(service.initializeOrJoinScheduledConference('12345678', 'user1')).to.be.rejectedWith('feature-disabled');
	});

	it('should refuse when aliases are not being handed out', async () => {
		settingValues.Pexip_Integration_SIP_AddAlias = false;

		await expect(service.initializeOrJoinScheduledConference('12345678', 'user1')).to.be.rejectedWith('feature-disabled');
	});

	it('should look the alias up scoped to the internal Pexip provider', async () => {
		await service.initializeOrJoinScheduledConference('12345678', 'user1');

		expect(findOneByProviderNameAndSipAlias.firstCall.args[0]).to.equal('core.pexip');
		expect(findOneByProviderNameAndSipAlias.firstCall.args[1]).to.equal('12345678');
	});

	describe('when the alias has never been dialled', () => {
		it('should build the conference on the room the workspace named for them', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(createGroup.firstCall.args[0]).to.include({ rid: 'external1', sipAlias: '12345678' });
		});

		// The alias is the only thing the caller supplied, so it stands in as the name until one is set.
		it('should title the conference after the alias', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(createGroup.firstCall.args[0].title).to.equal('12345678');
		});

		// `createGroup` takes the discussion, so the chat has to exist before the conference does.
		it('should create the chat first and hand it to the conference', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(createRoom.calledBefore(createGroup)).to.be.true;
			expect(createGroup.firstCall.args[0].discussionRid).to.equal('discussion1');
		});

		it('should name the discussion after the room and whoever dialled', async () => {
			settingValues.UI_Use_Real_Name = true;

			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(createRoom.firstCall.args[6]).to.have.property('fname', 'External calls: User One');
		});

		// Nobody is being asked to answer: whoever dials the alias arrives of their own accord.
		it('should not ring', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(createGroup.firstCall.args[0]).to.not.have.property('ringing');
		});

		it('should refuse when no room has been named for external conferences', async () => {
			settingValues.Pexip_Integration_PersistentChat_ExternalRoom = '';

			await expect(service.initializeOrJoinScheduledConference('12345678', 'user1')).to.be.rejectedWith('invalid-room');
			expect(createGroup.called).to.be.false;
		});
	});

	describe('when the alias already stands for a conference', () => {
		beforeEach(() => {
			findOneByProviderNameAndSipAlias.resolves({ _id: 'existing1', discussionRid: 'discussion9' });
		});

		it('should join that conference rather than building another', async () => {
			const callId = await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(callId).to.equal('existing1');
			expect(createGroup.called).to.be.false;
		});

		it('should subscribe the caller to the chat that is already there', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(addUserToRoom.calledWith('discussion9', { _id: 'user1' })).to.be.true;
		});

		// Failing to subscribe somebody is not a reason to keep them out of the call.
		it('should still join when subscribing to the chat fails', async () => {
			addUserToRoom.rejects(new Error('no such room'));

			const callId = await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(callId).to.equal('existing1');
		});

		it('should do nothing about a chat when the conference has none', async () => {
			findOneByProviderNameAndSipAlias.resolves({ _id: 'existing1' });

			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(addUserToRoom.called).to.be.false;
		});
	});

	// Whoever dials first, the booking decides who the conference belongs to.
	describe('when the alias was booked', () => {
		beforeEach(() => {
			findScheduledConferenceBySipAlias.resolves(booking({ sipAlias: '12345678', title: 'Weekly sync' }));
		});

		it('should build the conference on the requester, not on whoever arrived', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(createGroup.firstCall.args[0].createdBy).to.deep.equal({ _id: 'requester1', name: 'Requester', username: 'requester' });
			expect(createGroup.firstCall.args[0]).to.include({ scheduledConferenceId: 'booking1', title: 'Weekly sync', sipAlias: '12345678' });
		});

		it('should still subscribe whoever arrived to the chat', async () => {
			await service.initializeOrJoinScheduledConference('12345678', 'user1');

			expect(addUserToRoom.calledWith('discussion1', { _id: 'user1' })).to.be.true;
		});
	});
});

const profileIds = (options: { profiles: { id: string }[] }) => options.profiles.map(({ id }) => id);

describe('VideoConfService.getSchedulingOptions', () => {
	it('should offer every profile, in order and named, when the user holds every permission', async () => {
		expect(await service.getSchedulingOptions('requester@example.com')).to.deep.equal({
			canSchedule: true,
			profiles: [
				{ id: 'audio', name: 'Audio Conference' },
				{ id: 'video', name: 'Video Conference' },
				{ id: 'audio-sip', name: 'Audio Conference with SIP dial-in' },
				{ id: 'video-sip', name: 'Video Conference with SIP dial-in' },
			],
		});
	});

	it('should name a profile as the workspace configured it', async () => {
		settingValues.Pexip_Integration_Outlook_AddIn_String_Profile_Video = 'Videokonferenz';

		const { profiles } = await service.getSchedulingOptions('requester@example.com');

		expect(profiles.find(({ id }: { id: string }) => id === 'video').name).to.equal('Videokonferenz');
	});

	it('should allow nothing to an address no user has', async () => {
		findOneByEmailAddress.resolves(null);

		expect(await service.getSchedulingOptions('nobody@example.com')).to.deep.equal({ canSchedule: false, profiles: [] });
	});

	it('should allow nothing to a deactivated user', async () => {
		findOneByEmailAddress.resolves({ _id: 'requester1', active: false });

		expect(await service.getSchedulingOptions('requester@example.com')).to.deep.equal({ canSchedule: false, profiles: [] });
	});

	it('should allow nothing while Pexip is off', async () => {
		settingValues.Pexip_Integration_Enabled = false;

		expect(await service.getSchedulingOptions('requester@example.com')).to.deep.equal({ canSchedule: false, profiles: [] });
	});

	// A booking nobody can start a conference from would only hand out a dead link.
	it('should allow nothing while no room is named for external conferences', async () => {
		settingValues.Pexip_Integration_PersistentChat_ExternalRoom = '';

		expect(await service.getSchedulingOptions('requester@example.com')).to.deep.equal({ canSchedule: false, profiles: [] });
	});

	it('should allow nothing to a user with neither the audio nor the video permission', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference').resolves(false);
		hasPermissionAsync.withArgs('requester1', 'schedule-conference-audio').resolves(false);

		expect(await service.getSchedulingOptions('requester@example.com')).to.deep.equal({ canSchedule: false, profiles: [] });
	});

	// Audio and video are granted independently: either one alone still lets the user book.
	it('should offer only the audio profiles without the video permission', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference').resolves(false);

		expect(profileIds(await service.getSchedulingOptions('requester@example.com'))).to.deep.equal(['audio', 'audio-sip']);
	});

	it('should offer only the video profiles without the audio permission', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference-audio').resolves(false);

		expect(profileIds(await service.getSchedulingOptions('requester@example.com'))).to.deep.equal(['video', 'video-sip']);
	});

	it('should not offer dial-in to a user without the alias permission', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference-sip-alias').resolves(false);

		expect(profileIds(await service.getSchedulingOptions('requester@example.com'))).to.deep.equal(['audio', 'video']);
	});

	it('should not offer dial-in while the workspace hands no aliases out', async () => {
		settingValues.Pexip_Integration_SIP_AddAlias = false;

		expect(profileIds(await service.getSchedulingOptions('requester@example.com'))).to.deep.equal(['audio', 'video']);
	});
});

describe('VideoConfService.getSchedulingParticipants', () => {
	const guest = { _id: 'guest1', name: 'Guest', username: 'guest', emails: [{ address: 'guest@example.com' }] };

	beforeEach(() => {
		findActiveByEmailAddresses.returns({ toArray: sinon.stub().resolves([guest]) });
	});

	it('should list the invitees who have accounts, as they were given', async () => {
		expect(await service.getSchedulingParticipants('requester@example.com', ['Guest@Example.com', 'outsider@example.com'])).to.deep.equal([
			{ email: 'Guest@Example.com', name: 'Guest', username: 'guest' },
		]);
	});

	// The requester hosts anyway; offering them the choice would only suggest otherwise.
	it('should leave out the requester', async () => {
		findActiveByEmailAddresses.returns({
			toArray: sinon.stub().resolves([{ ...requester, emails: [{ address: 'requester@example.com' }] }]),
		});

		expect(await service.getSchedulingParticipants('requester@example.com', ['requester@example.com'])).to.deep.equal([]);
	});

	it('should list someone invited under two addresses once', async () => {
		findActiveByEmailAddresses.returns({
			toArray: sinon.stub().resolves([{ ...guest, emails: [{ address: 'guest@example.com' }, { address: 'guest@other.com' }] }]),
		});

		const participants = await service.getSchedulingParticipants('requester@example.com', ['guest@example.com', 'guest@other.com']);

		expect(participants).to.have.lengthOf(1);
	});

	it('should fall back to the username for someone with no name', async () => {
		findActiveByEmailAddresses.returns({ toArray: sinon.stub().resolves([{ ...guest, name: undefined }]) });

		const [participant] = await service.getSchedulingParticipants('requester@example.com', ['guest@example.com']);

		expect(participant.name).to.equal('guest');
	});

	// Otherwise anyone could find out who has an account without being able to book anything.
	it('should tell nothing to someone who may not book', async () => {
		hasPermissionAsync.resolves(false);

		expect(await service.getSchedulingParticipants('requester@example.com', ['guest@example.com'])).to.deep.equal([]);
		expect(findActiveByEmailAddresses.called).to.be.false;
	});

	it('should tell nothing to an address no user has', async () => {
		findOneByEmailAddress.resolves(null);

		expect(await service.getSchedulingParticipants('nobody@example.com', ['guest@example.com'])).to.deep.equal([]);
		expect(findActiveByEmailAddresses.called).to.be.false;
	});
});

describe('VideoConfService.scheduleConference', () => {
	const request = { invitees: ['guest@example.com'], hosts: ['guest@example.com'], profile: 'video', title: 'Weekly sync' };

	it('should refuse an address no user has', async () => {
		findOneByEmailAddress.resolves(null);

		await expect(service.scheduleConference('nobody@example.com', request)).to.be.rejectedWith('error-invalid-user');
		expect(createScheduledConference.called).to.be.false;
	});

	it('should refuse a profile that does not exist', async () => {
		await expect(service.scheduleConference('requester@example.com', { ...request, profile: 'hologram' })).to.be.rejectedWith(
			'error-invalid-profile',
		);
		expect(createScheduledConference.called).to.be.false;
	});

	it('should refuse a video profile to a user who may only book audio', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference').resolves(false);

		await expect(service.scheduleConference('requester@example.com', request)).to.be.rejectedWith('error-not-allowed');
		expect(createScheduledConference.called).to.be.false;
	});

	it('should refuse an audio profile to a user who may only book video', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference-audio').resolves(false);

		await expect(service.scheduleConference('requester@example.com', { ...request, profile: 'audio' })).to.be.rejectedWith(
			'error-not-allowed',
		);
		expect(createScheduledConference.called).to.be.false;
	});

	// Booking without the alias instead would hand the add-in an invitation lacking what the user picked.
	it('should refuse a dial-in profile to a user who may not have an alias, booking nothing', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference-sip-alias').resolves(false);

		await expect(service.scheduleConference('requester@example.com', { ...request, profile: 'video-sip' })).to.be.rejectedWith(
			'error-not-allowed',
		);
		expect(createScheduledConference.called).to.be.false;
	});

	it('should store the request as received', async () => {
		await service.scheduleConference('Requester@Example.com', request);

		expect(createScheduledConference.firstCall.args[0]).to.deep.equal({
			uid: 'requester1',
			requesterEmail: 'Requester@Example.com',
			inviteeEmails: ['guest@example.com'],
			hostEmails: ['guest@example.com'],
			profile: 'video',
			callType: 'video',
			discussionRid: 'discussion1',
			title: 'Weekly sync',
		});
	});

	it('should book an audio profile as audio', async () => {
		await service.scheduleConference('requester@example.com', { ...request, profile: 'audio' });

		expect(createScheduledConference.firstCall.args[0]).to.include({ profile: 'audio', callType: 'audio' });
	});

	// Booked once, the chat is shared by every conference started from the booking.
	it('should create the discussion with the booking, owned by the requester and named after the title', async () => {
		await service.scheduleConference('requester@example.com', request);

		expect(createRoom.calledOnce).to.be.true;
		expect(createRoom.firstCall.args[2]).to.equal(requester);
		expect(createRoom.firstCall.args[6]).to.include({ fname: 'Weekly sync', prid: 'parent1' });
	});

	it('should give an untitled booking the usual discussion name: the room and the requester', async () => {
		await service.scheduleConference('requester@example.com', { ...request, title: undefined });

		expect(createRoom.firstCall.args[6].fname).to.equal('External calls: requester');
	});

	it('should create no discussion for a refused request', async () => {
		hasPermissionAsync.withArgs('requester1', 'schedule-conference').resolves(false);

		await expect(service.scheduleConference('requester@example.com', request)).to.be.rejectedWith('error-not-allowed');
		expect(createRoom.called).to.be.false;
	});

	it('should answer with the booking link and no alias when none was asked for', async () => {
		const invitation = await service.scheduleConference('requester@example.com', request);

		expect(invitation).to.deep.equal({
			url: 'https://chat.example.com/conference/booking1?scheduled=1',
			scheduledConferenceId: 'booking1',
			hostname: 'chat.example.com',
			text: 'Join at https://chat.example.com/conference/booking1?scheduled=1',
		});
		expect(createScheduledConference.firstCall.args[0]).to.not.have.property('sipAlias');
	});

	// The default template links through go.rocket.chat, which needs both to send the reader back here.
	it('should fill in the booking id and the host, port included, so a template can build its own link', async () => {
		settingValues.Site_Url = 'https://chat.example.com:3000/';
		settingValues.Pexip_Integration_Outlook_AddIn_Text_Without_Alias = 'https://go.example.com/?host={hostname}&id={scheduledConferenceId}';

		const { hostname, text } = await service.scheduleConference('requester@example.com', request);

		expect(hostname).to.equal('chat.example.com:3000');
		expect(text).to.equal('https://go.example.com/?host=chat.example.com:3000&id=booking1');
	});

	it('should reserve an eight-digit alias and answer with it', async () => {
		const invitation = await service.scheduleConference('requester@example.com', { ...request, profile: 'video-sip' });

		expect(invitation.sipAlias).to.match(/^[1-9]\d{7}$/);
		expect(createScheduledConference.firstCall.args[0].sipAlias).to.equal(invitation.sipAlias);
	});

	it('should word the invitation from the template for meetings with an alias, filling in every placeholder', async () => {
		const { url, sipAlias, guestPin, text } = await service.scheduleConference('requester@example.com', {
			...request,
			profile: 'video-sip',
		});

		expect(text).to.equal(`Join at ${url} or dial ${sipAlias} # (${sipAlias}), PIN ${guestPin}`);
	});

	it('should hand out a six-digit guest PIN with an alias, and keep it on the booking', async () => {
		const invitation = await service.scheduleConference('requester@example.com', { ...request, profile: 'video-sip' });

		expect(invitation.guestPin).to.match(/^\d{6}$/);
		expect(createScheduledConference.firstCall.args[0].guestPin).to.equal(invitation.guestPin);
	});

	// Whoever follows the link is let in by Rocket.Chat, so a PIN would only be one more thing to leak.
	it('should hand out no guest PIN without an alias', async () => {
		const invitation = await service.scheduleConference('requester@example.com', request);

		expect(invitation).to.not.have.property('guestPin');
		expect(createScheduledConference.firstCall.args[0]).to.not.have.property('guestPin');
	});

	// An empty template is the admin choosing to add nothing, not a reason to fail the booking.
	it('should answer with empty text when the template is empty', async () => {
		settingValues.Pexip_Integration_Outlook_AddIn_Text_Without_Alias = '';

		const { text } = await service.scheduleConference('requester@example.com', request);

		expect(text).to.equal('');
	});

	it('should not reserve an alias a live conference holds', async () => {
		findOneByProviderNameAndSipAlias.onFirstCall().resolves({ _id: 'live1' });

		await service.scheduleConference('requester@example.com', { ...request, profile: 'video-sip' });

		expect(findOneByProviderNameAndSipAlias.calledTwice).to.be.true;
		expect(createScheduledConference.calledOnce).to.be.true;
	});

	it('should draw again when another booking already holds the alias', async () => {
		createScheduledConference.onFirstCall().rejects(duplicateKeyError());

		const invitation = await service.scheduleConference('requester@example.com', { ...request, profile: 'video-sip' });

		expect(createScheduledConference.calledTwice).to.be.true;
		expect(invitation.url).to.equal('https://chat.example.com/conference/booking1?scheduled=1');
	});
});

describe('VideoConfService.initializeOrJoinScheduledConferenceById', () => {
	beforeEach(() => {
		findScheduledConferenceById.resolves(booking({ inviteeEmails: ['guest@example.com'], title: 'Weekly sync' }));
	});

	it('should refuse a booking that does not exist', async () => {
		findScheduledConferenceById.resolves(null);

		await expect(service.initializeOrJoinScheduledConferenceById('missing', 'user1')).to.be.rejectedWith('invalid-scheduled-conference');
	});

	it('should refuse while Pexip is off', async () => {
		settingValues.Pexip_Integration_Enabled = false;

		await expect(service.initializeOrJoinScheduledConferenceById('booking1', 'user1')).to.be.rejectedWith('feature-disabled');
	});

	describe('when no conference is running for it', () => {
		it('should start one owned by the requester, so they are its host', async () => {
			const callId = await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(callId).to.equal('call1');
			expect(createGroup.firstCall.args[0].createdBy).to.deep.equal({ _id: 'requester1', name: 'Requester', username: 'requester' });
			expect(createGroup.firstCall.args[0]).to.include({ rid: 'external1', providerName: 'core.pexip', scheduledConferenceId: 'booking1' });
		});

		it("should reuse the booking's discussion rather than creating one", async () => {
			findScheduledConferenceById.resolves(booking({ discussionRid: 'discussion7' }));

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createRoom.called).to.be.false;
			expect(createGroup.firstCall.args[0].discussionRid).to.equal('discussion7');
		});

		it("should replace the booking's discussion when it has been deleted", async () => {
			findScheduledConferenceById.resolves(booking({ discussionRid: 'deleted9', title: 'Weekly sync' }));
			findRoomById.withArgs('deleted9').resolves(null);

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createRoom.firstCall.args[2]).to.equal(requester);
			expect(createRoom.firstCall.args[6].fname).to.equal('Weekly sync');
			expect(setScheduledConferenceDiscussionRid.calledOnceWith('booking1', 'discussion1')).to.be.true;
			expect(createGroup.firstCall.args[0].discussionRid).to.equal('discussion1');
		});

		// The race used to leave the loser's freshly created discussion behind.
		it('should create no room at all when two people start it at once', async () => {
			createGroup.rejects(duplicateKeyError());
			findOneLiveByScheduledConferenceId.onSecondCall().resolves({ _id: 'winner1', discussionRid: 'discussion1' });

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createRoom.called).to.be.false;
		});

		it('should title it after the booking', async () => {
			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].title).to.equal('Weekly sync');
		});

		it('should fall back to the alias for a title', async () => {
			findScheduledConferenceById.resolves(booking({ sipAlias: '12345678' }));

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].title).to.equal('12345678');
		});

		// An empty title is what any untitled conference has: its room names it.
		it('should leave the title empty when the booking has neither', async () => {
			findScheduledConferenceById.resolves(booking());

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].title).to.equal('');
		});

		it('should carry the reserved alias', async () => {
			findScheduledConferenceById.resolves(booking({ sipAlias: '12345678' }));

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].sipAlias).to.equal('12345678');
		});

		// The requester asked for no number, whatever the workspace does for other conferences.
		it('should give a booking without an alias none', async () => {
			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].sipAlias).to.be.undefined;
			expect(setSipAliasById.called).to.be.false;
		});

		// Listed from the start, so the call shows who is still missing.
		it('should list the requester and the invitees who have accounts as members, once each', async () => {
			const guest = { _id: 'guest1', username: 'guest', name: 'Guest', avatarETag: 'etag2' };
			findActiveByEmailAddresses.returns({ toArray: sinon.stub().resolves([guest, { ...requester }]) });

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(addMemberById.callCount).to.equal(2);
			expect(addMemberById.firstCall.args[0]).to.equal('call1');
			expect(addMemberById.firstCall.args[1]).to.include(requester);
			expect(addMemberById.secondCall.args[1]).to.include(guest);
		});

		it('should subscribe the invitees who have accounts, and whoever arrived', async () => {
			findActiveByEmailAddresses.returns({
				toArray: sinon.stub().resolves([{ _id: 'guest1', username: 'guest', name: 'Guest', avatarETag: null }]),
			});

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(findActiveByEmailAddresses.firstCall.args[0]).to.deep.equal(['guest@example.com']);
			expect(addUserToRoom.calledWith('discussion1', { _id: 'guest1' })).to.be.true;
			expect(addUserToRoom.calledWith('discussion1', { _id: 'user1' })).to.be.true;
		});

		it('should not ring', async () => {
			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0]).to.not.have.property('ringing');
		});

		// The PIN printed on the invitation has to keep working for every conference started from the booking.
		it("should start it with the booking's guest PIN", async () => {
			findScheduledConferenceById.resolves(booking({ sipAlias: '12345678', guestPin: '012345' }));

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].providerData).to.deep.equal({ guestPin: '012345' });
		});

		it('should leave the PINs to the provider for a booking without one', async () => {
			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0]).to.not.have.property('providerData');
		});

		it('should carry the call type the booking was made with', async () => {
			findScheduledConferenceById.resolves(booking({ callType: 'audio' }));

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].callType).to.equal('audio');
		});

		// Bookings made before profiles existed name no call type; the conference then is video, like any other.
		it('should leave the call type out for a booking that names none', async () => {
			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].callType).to.be.undefined;
		});

		it('should make hosts of the host addresses that have accounts, other than the requester', async () => {
			findScheduledConferenceById.resolves(booking({ hostEmails: ['host@example.com', 'requester@example.com'] }));
			findActiveByEmailAddresses
				.withArgs(['host@example.com', 'requester@example.com'])
				.returns({ toArray: sinon.stub().resolves([{ _id: 'host1' }, { _id: 'requester1' }]) });

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(createGroup.firstCall.args[0].hosts).to.deep.equal(['host1']);
		});

		it('should list a host left off the invitees as a member all the same', async () => {
			findScheduledConferenceById.resolves(booking({ inviteeEmails: ['guest@example.com'], hostEmails: ['host@example.com'] }));

			await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(findActiveByEmailAddresses.lastCall.args[0]).to.deep.equal(['guest@example.com', 'host@example.com']);
		});

		it('should join the conference that won when two people start it at once', async () => {
			createGroup.rejects(duplicateKeyError());
			findOneLiveByScheduledConferenceId.onSecondCall().resolves({ _id: 'winner1', discussionRid: 'discussion9' });

			const callId = await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(callId).to.equal('winner1');
			expect(addUserToRoom.calledWith('discussion9', { _id: 'user1' })).to.be.true;
		});

		it('should refuse when the requester no longer exists', async () => {
			findScheduledConferenceById.resolves(booking({ uid: 'deleted1' }));

			await expect(service.initializeOrJoinScheduledConferenceById('booking1', 'user1')).to.be.rejectedWith('invalid-user');
			expect(createGroup.called).to.be.false;
		});
	});

	describe('when a conference is running for it', () => {
		beforeEach(() => {
			findOneLiveByScheduledConferenceId.resolves({ _id: 'existing1', discussionRid: 'discussion9' });
		});

		it('should join it rather than starting another', async () => {
			const callId = await service.initializeOrJoinScheduledConferenceById('booking1', 'user1');

			expect(callId).to.equal('existing1');
			expect(createGroup.called).to.be.false;
			expect(addMemberById.called).to.be.false;
			expect(addUserToRoom.calledWith('discussion9', { _id: 'user1' })).to.be.true;
		});
	});
});

describe('VideoConfService.initializeScheduledConferenceBySipAlias', () => {
	it('should do nothing for an alias nobody booked', async () => {
		expect(await service.initializeScheduledConferenceBySipAlias('12345678')).to.be.null;
		expect(createGroup.called).to.be.false;
	});

	// A SIP endpoint has no Rocket.Chat user to subscribe; the conference is still the requester's.
	it('should start the booked conference on the requester alone', async () => {
		findScheduledConferenceBySipAlias.resolves(booking({ sipAlias: '12345678' }));

		const callId = await service.initializeScheduledConferenceBySipAlias('12345678');

		expect(callId).to.equal('call1');
		expect(createGroup.firstCall.args[0].createdBy).to.deep.equal({ _id: 'requester1', name: 'Requester', username: 'requester' });
		expect(addUserToRoom.called).to.be.false;
	});

	it('should do nothing while Pexip is off', async () => {
		settingValues.Pexip_Integration_Enabled = false;
		findScheduledConferenceBySipAlias.resolves(booking({ sipAlias: '12345678' }));

		expect(await service.initializeScheduledConferenceBySipAlias('12345678')).to.be.null;
	});
});
