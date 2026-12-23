import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { mockAbacRoomCreationRoot as abacRoot } from '../../../../tests/mocks/client/mockAbacRoomCreationRoot';
import { createFakeLicenseInfo } from '../../../../tests/mocks/data';
import CreateChannelModal from './CreateChannelModal';
import CreateChannelModalWithData from './CreateChannelModalWithData';

jest.mock('../../../lib/rooms/roomCoordinator', () => ({}));

const goToAttributesStep = async () => {
	await userEvent.type(await screen.findByRole('textbox', { name: 'Name' }), 'restricted');
	await userEvent.click(screen.getByRole('button', { name: 'Next' }));
	expect(await screen.findByText('ABAC_Room_Attributes')).toBeInTheDocument();
};

const selectAttributeValue = async (value: string) => {
	const comboboxes = screen.getAllByRole('combobox');
	await userEvent.click(comboboxes[comboboxes.length - 1]);

	const listboxes = await screen.findAllByRole('listbox', { hidden: true });
	const option = listboxes.map((element) => within(element).queryByText(value)).find(Boolean);
	if (!option) {
		throw new Error(`Could not find the option ${value}`);
	}

	await userEvent.click(option);
};

describe('CreateChannelModal', () => {
	describe('ABAC', () => {
		it('should keep the single-page modal when ABAC is disabled', () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: mockAppRoot().build() });

			expect(screen.queryByLabelText('ABAC_Managed')).not.toBeInTheDocument();
			expect(screen.getByText('Advanced_settings')).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
		});

		it('should take two steps for a room that is not ABAC-managed, with Federated on the first', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot() });

			expect(await screen.findByLabelText('ABAC_Managed')).not.toBeChecked();
			expect(screen.getByLabelText('Federation_Matrix_Federated')).toBeInTheDocument();
			expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
			expect(screen.queryByText('Advanced_settings')).not.toBeInTheDocument();

			await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'open');
			await userEvent.click(screen.getByRole('button', { name: 'Next' }));

			expect(await screen.findByText('Step 2 of 2')).toBeInTheDocument();
			expect(screen.queryByLabelText('Federation_Matrix_Federated')).not.toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
		});

		it('should clear a step error as soon as the field is corrected', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot() });

			await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
			expect(await screen.findByText('Required_field')).toBeInTheDocument();

			await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'fixed');

			await waitFor(() => expect(screen.queryByText('Required_field')).not.toBeInTheDocument());
			expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
		});

		it('should take four steps once ABAC-managed is on, forcing Private on', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot() });

			await userEvent.click(await screen.findByLabelText('ABAC_Managed'));

			expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
			expect(screen.getByLabelText('Private')).toBeChecked();
			expect(screen.getByLabelText('Private')).toBeDisabled();
			expect(screen.getByLabelText('ABAC_Managed')).toHaveAccessibleDescription('ABAC_Managed_Hint');

			await goToAttributesStep();
			expect(screen.getByText('Step 2 of 4')).toBeInTheDocument();
		});

		it('should walk the four steps and create the private channel with its attributes', async () => {
			const createGroup = jest.fn(() => ({ group: { _id: 'group-room' } }));
			const createChannel = jest.fn(() => ({ channel: { _id: 'channel-room' } }));
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({ requiredAttributes: ['dept'], createGroup, createChannel }),
			});

			await userEvent.click(await screen.findByLabelText('ABAC_Managed'));
			await goToAttributesStep();

			await selectAttributeValue('eng');
			await userEvent.click(screen.getByRole('button', { name: 'Next' }));
			expect(await screen.findByText('Step 3 of 4')).toBeInTheDocument();

			await userEvent.click(screen.getByRole('button', { name: 'Next' }));
			expect(await screen.findByText('Step 4 of 4')).toBeInTheDocument();

			const create = await screen.findByRole('button', { name: 'Create' });
			await waitFor(() => expect(create).toBeEnabled());
			await userEvent.click(create);

			await waitFor(() =>
				expect(createGroup).toHaveBeenCalledWith(expect.objectContaining({ name: 'restricted', abacAttributes: { dept: ['eng'] } })),
			);
			expect(createChannel).not.toHaveBeenCalled();
		});

		it('should lock ABAC-managed on under enforcement and say why', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot({ enforced: true }) });

			const managed = await screen.findByLabelText('ABAC_Managed');
			expect(managed).toBeChecked();
			expect(managed).toBeDisabled();
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Enforced_Hint');
			expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
		});

		it('should disable ABAC-managed with a reason for a creator without the permission', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot({ permissions: ['create-c', 'create-p'] }) });

			const managed = await screen.findByLabelText('ABAC_Managed');
			expect(managed).toBeDisabled();
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Not_Allowed_Hint');
		});

		it('should disable ABAC-managed with a reason for a creator who can only create public channels', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({ permissions: ['create-abac-managed-room', 'create-c'] }),
			});

			const managed = await screen.findByLabelText('ABAC_Managed');
			expect(managed).toBeDisabled();
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Private_Only_Hint');
		});

		it('should stop a creator who cannot create an ABAC-managed room under enforcement at the first step', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({ enforced: true, permissions: ['create-c', 'create-p'] }),
			});

			expect(await screen.findByText('ABAC_Room_Creation_Not_Allowed')).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
			expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
		});

		it('should release ABAC-managed and Private for a federated room under enforcement, and take them back when Federated is off', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot({ enforced: true, federation: true }) });

			const managed = await screen.findByLabelText('ABAC_Managed');
			const federated = screen.getByLabelText('Federation_Matrix_Federated');
			await waitFor(() => expect(federated).toBeEnabled());

			await userEvent.click(federated);

			await waitFor(() => expect(managed).not.toBeChecked());
			expect(managed).toBeDisabled();
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Federated_Hint');
			expect(screen.getByLabelText('Private')).toBeEnabled();
			expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();

			await userEvent.click(federated);

			await waitFor(() => expect(managed).toBeChecked());
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Enforced_Hint');
			expect(screen.getByLabelText('Private')).toBeDisabled();
			expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
		});

		it('should let a creator who cannot create an ABAC-managed room under enforcement go ahead with a federated one', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({ enforced: true, federation: true, permissions: ['create-c', 'create-p'] }),
			});

			expect(await screen.findByText('ABAC_Room_Creation_Federated_Only')).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

			await userEvent.click(screen.getByLabelText('Federation_Matrix_Federated'));

			await waitFor(() => expect(screen.queryByText('ABAC_Room_Creation_Federated_Only')).not.toBeInTheDocument());
			expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
		});

		it('should release ABAC-managed and Private for an XMPP federated room under enforcement, and take them back when XMPP Federated is off', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot({ enforced: true, xmpp: true }) });

			const managed = await screen.findByLabelText('ABAC_Managed');
			const xmppFederated = screen.getByLabelText('XMPP_Federated');
			await waitFor(() => expect(xmppFederated).toBeEnabled());

			await userEvent.click(xmppFederated);

			await waitFor(() => expect(managed).not.toBeChecked());
			expect(managed).toBeDisabled();
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Federated_Hint');
			expect(screen.getByLabelText('Private')).toBeEnabled();
			expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();

			await userEvent.click(xmppFederated);

			await waitFor(() => expect(managed).toBeChecked());
			expect(managed).toHaveAccessibleDescription('ABAC_Managed_Enforced_Hint');
			expect(screen.getByLabelText('Private')).toBeDisabled();
			expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
		});

		it('should let a creator who cannot create an ABAC-managed room under enforcement go ahead with an XMPP federated one', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({ enforced: true, xmpp: true, permissions: ['create-c', 'create-p'] }),
			});

			expect(await screen.findByText('ABAC_Room_Creation_Federated_Only')).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

			const xmppFederated = screen.getByLabelText('XMPP_Federated');
			await waitFor(() => expect(xmppFederated).toBeEnabled());
			await userEvent.click(xmppFederated);

			await waitFor(() => expect(screen.queryByText('ABAC_Room_Creation_Federated_Only')).not.toBeInTheDocument());
			expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
		});

		it('should create a federated room as a public channel for a creator who can only create public channels under enforcement', async () => {
			const createChannel = jest.fn(() => ({ channel: { _id: 'channel-room' } }));
			const createGroup = jest.fn(() => ({ group: { _id: 'group-room' } }));
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({
					enforced: true,
					federation: true,
					permissions: ['create-abac-managed-room', 'create-c'],
					createChannel,
					createGroup,
				}),
			});

			const federated = await screen.findByLabelText('Federation_Matrix_Federated');
			await waitFor(() => expect(federated).toBeEnabled());
			await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'open');
			await userEvent.click(federated);

			expect(screen.getByLabelText('Private')).not.toBeChecked();

			await userEvent.click(screen.getByRole('button', { name: 'Next' }));
			await userEvent.click(await screen.findByRole('button', { name: 'Create' }));

			await waitFor(() => expect(createChannel).toHaveBeenCalled());
			expect(createGroup).not.toHaveBeenCalled();
		});

		it('should pre-fill the required attributes without a Remove button, and let optional rows be added and removed', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({
					enforced: true,
					requiredAttributes: ['clearance', 'dept'],
					assignable: [
						{ key: 'clearance', values: ['secret'] },
						{ key: 'dept', values: ['eng'] },
					],
				}),
			});

			await goToAttributesStep();

			expect(screen.getAllByText('Attribute')).toHaveLength(2);
			expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();

			await userEvent.click(screen.getByRole('button', { name: 'ABAC_Add_Attribute' }));
			expect(screen.getAllByText('Attribute')).toHaveLength(3);

			await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
			expect(screen.getAllByText('Attribute')).toHaveLength(2);
		});

		it('should report missing values before the attributes step can be left', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot({ enforced: true, requiredAttributes: ['dept'] }) });

			await goToAttributesStep();
			await userEvent.click(screen.getByRole('button', { name: 'Next' }));

			expect(await screen.findAllByText('Required_field')).not.toHaveLength(0);
			expect(screen.getByText('Step 2 of 4')).toBeInTheDocument();
		});

		it('should stop a creator lacking a required attribute with an alert naming it', async () => {
			render(<CreateChannelModalWithData onClose={() => null} />, {
				wrapper: abacRoot({ enforced: true, requiredAttributes: ['clearance', 'dept'], assignable: [{ key: 'dept', values: ['eng'] }] }),
			});

			await goToAttributesStep();

			expect(screen.getByRole('alert')).toHaveTextContent('ABAC_Required_Attributes_Not_Held');
			expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
		});

		it('should wait for the required attributes rather than render the switches before they arrive', async () => {
			let resolveAssignableAttributes: (value: unknown) => void = () => undefined;
			const assignableAttributes = jest.fn(
				() =>
					new Promise((resolve) => {
						resolveAssignableAttributes = resolve;
					}),
			);

			render(<CreateChannelModalWithData onClose={() => null} />, { wrapper: abacRoot({ enforced: true, assignableAttributes }) });

			await waitFor(() => expect(assignableAttributes).toHaveBeenCalled());
			expect(screen.queryByLabelText('ABAC_Managed')).not.toBeInTheDocument();
			expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();

			resolveAssignableAttributes({ attributes: [], requiredKeys: [] });

			const managed = await screen.findByLabelText('ABAC_Managed');
			expect(managed).toBeChecked();
			expect(managed).toBeDisabled();
		});
	});

	describe('Encryption', () => {
		it('should render with encryption option disabled and set to off when E2E_Enable=false and E2E_Enabled_Default_PrivateRooms=false', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', false).withSetting('E2E_Enabled_Default_PrivateRooms', false).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			expect(encrypted).toBeInTheDocument();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
		});

		it('should render with encryption option enabled and set to off when E2E_Enable=true and E2E_Enabled_Default_PrivateRooms=false', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Enabled_Default_PrivateRooms', false).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			expect(encrypted).toBeInTheDocument();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeEnabled();
		});

		it('should render with encryption option disabled and set to off when E2E_Enable=false and E2E_Enabled_Default_PrivateRooms=true', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', false).withSetting('E2E_Enabled_Default_PrivateRooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			expect(encrypted).toBeInTheDocument();

			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
		});

		it('should render with encryption option enabled and set to on when E2E_Enable=true and E2E_Enabled_Default_PrivateRooms=True', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Enabled_Default_PrivateRooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeEnabled();
		});

		it('when Private goes ON → OFF: forces Encrypted OFF and disables it (E2E_Enable=true, E2E_Enabled_Default_PrivateRooms=true)', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Enabled_Default_PrivateRooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			const priv = screen.getByLabelText('Private') as HTMLInputElement;

			// initial: private=true, encrypted ON and enabled
			expect(priv).toBeChecked();
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeEnabled();

			// Private ON -> OFF: encrypted must become OFF and disabled
			await userEvent.click(priv);
			expect(priv).not.toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
		});

		it('when Private goes OFF → ON: keeps Encrypted OFF but re-enables it (E2E_Enable=true, E2E_Enabled_Default_PrivateRooms=true)', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Enabled_Default_PrivateRooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			const priv = screen.getByLabelText('Private') as HTMLInputElement;

			// turn private OFF to simulate user path from non-private
			await userEvent.click(priv);
			expect(priv).not.toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();

			// turn private back ON -> encrypted should remain OFF but become enabled
			await userEvent.click(priv);
			expect(priv).toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeEnabled();
		});

		it('private room: toggling Broadcast on/off does not change or disable Encrypted', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Enabled_Default_PrivateRooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			const broadcast = screen.getByLabelText('Broadcast') as HTMLInputElement;
			const priv = screen.getByLabelText('Private') as HTMLInputElement;

			expect(priv).toBeChecked();
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeEnabled();
			expect(broadcast).not.toBeChecked();

			// Broadcast: OFF -> ON (Encrypted unchanged + enabled)
			await userEvent.click(broadcast);
			expect(broadcast).toBeChecked();
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeEnabled();

			// Broadcast: ON -> OFF (Encrypted unchanged + enabled)
			await userEvent.click(broadcast);
			expect(broadcast).not.toBeChecked();
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeEnabled();

			// User can still toggle Encrypted freely while Broadcast is OFF
			await userEvent.click(encrypted);
			expect(encrypted).not.toBeChecked();

			// User can still toggle Encrypted freely while Broadcast is ON
			await userEvent.click(broadcast);
			expect(broadcast).toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeEnabled();
		});

		it('non-private room: Encrypted remains OFF and disabled regardless of Broadcast state', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Enabled_Default_PrivateRooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			const broadcast = screen.getByLabelText('Broadcast') as HTMLInputElement;
			const priv = screen.getByLabelText('Private') as HTMLInputElement;

			// Switch to non-private
			await userEvent.click(priv);
			expect(priv).not.toBeChecked();

			// Encrypted must be OFF + disabled (non-private cannot be encrypted)
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();

			// Broadcast: OFF -> ON (Encrypted stays OFF + disabled)
			await userEvent.click(broadcast);
			expect(broadcast).toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();

			// Broadcast: ON -> OFF (Encrypted still OFF + disabled)
			await userEvent.click(broadcast);
			expect(broadcast).not.toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
		});

		it('should render a private channel with encryption checked and disabled for changes when private room encryption is forced', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().withSetting('E2E_Enable', true).withSetting('E2E_Force_Encryption_For_Private_Rooms', true).build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));

			const encrypted = screen.getByLabelText('Encrypted') as HTMLInputElement;
			const priv = screen.getByLabelText('Private') as HTMLInputElement;

			// private by default: encrypted is forced ON and cannot be changed
			expect(priv).toBeChecked();
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeDisabled();

			// Private ON -> OFF: encrypted turns OFF and stays disabled (public rooms cannot be encrypted)
			await userEvent.click(priv);
			expect(priv).not.toBeChecked();
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();

			// Private OFF -> ON: encryption is forced back ON and remains disabled
			await userEvent.click(priv);
			expect(priv).toBeChecked();
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeDisabled();
		});
	});

	describe('Federation', () => {
		const renderFederatedChannel = async ({ allowEncrypted = true, native = false } = {}) => {
			const createGroup = jest.fn().mockResolvedValue({ group: { _id: 'room' } });
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot()
					.withJohnDoe()
					.withPermission('access-federation')
					.withPermission('create-c')
					.withPermission('create-p')
					.withSetting('Federation_Service_Enabled', true)
					.withSetting('Federation_Service_Join_Encrypted_Rooms', allowEncrypted)
					.withSetting('XMPP_Server_Enabled', true)
					.withSetting('E2E_Enable', native)
					.withSetting('E2E_Force_Encryption_For_Private_Rooms', native)
					.withSetting('UTF8_Channel_Names_Validation', '[0-9a-zA-Z-_.]+')
					.withEndpoint(
						'GET',
						'/v1/licenses.info',
						jest.fn().mockResolvedValue({ license: createFakeLicenseInfo({ activeModules: ['federation'] }) }),
					)
					.withEndpoint('GET', '/v1/rooms.nameExists', jest.fn().mockResolvedValue({ exists: false }))
					.withEndpoint('GET', '/v1/users.autocomplete', jest.fn().mockResolvedValue({ items: [] }))
					.withEndpoint('POST', '/v1/groups.create', createGroup)
					.build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));
			const federated = screen.getByLabelText('Federation_Matrix_Federated');
			await waitFor(() => expect(federated).toBeEnabled());
			await userEvent.click(federated);
			return { createGroup, federated, encrypted: screen.getByLabelText('Encrypted') };
		};

		it('clears a non-federated member error after switching back to Matrix without dropping the selected member', async () => {
			const { federated, createGroup } = await renderFederatedChannel();
			await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'confidential');
			const members = screen.getByRole('combobox', { name: 'Members' });
			await userEvent.type(members, '@alice:remote.test');
			await userEvent.click(await screen.findByRole('option', { name: 'alice:remote.test' }, { timeout: 2000 }));
			await userEvent.click(federated);
			await userEvent.click(screen.getByRole('button', { name: 'Create' }));
			expect(await screen.findByText('You_cannot_add_external_users_to_non_federated_room')).toBeVisible();
			expect(createGroup).not.toHaveBeenCalled();
			await userEvent.click(federated);
			await waitFor(() => expect(screen.queryByText('You_cannot_add_external_users_to_non_federated_room')).not.toBeInTheDocument());
			await userEvent.click(screen.getByRole('button', { name: 'Create' }));
			await waitFor(() => expect(createGroup).toHaveBeenCalledWith(expect.objectContaining({ members: ['@alice:remote.test'] })));
		});

		it('submits a private Matrix encryption request without requiring native E2EE', async () => {
			const { createGroup, federated, encrypted } = await renderFederatedChannel();
			expect(encrypted).toBeEnabled();
			expect(encrypted).not.toBeChecked();
			expect(federated).toHaveAccessibleDescription('Federation_Matrix_Private_Channel_Description');
			await userEvent.click(encrypted);
			expect(encrypted).toHaveAccessibleDescription('Federation_Matrix_Channel_encryption_hint');
			await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'confidential');
			await userEvent.click(screen.getByRole('button', { name: 'Create' }));
			await waitFor(() =>
				expect(createGroup).toHaveBeenCalledWith(
					expect.objectContaining({ name: 'confidential', extraData: expect.objectContaining({ encrypted: true, federated: true }) }),
				),
			);
		});

		it('does not force Matrix encryption under a native policy and clears it for public channels and XMPP', async () => {
			const { federated, encrypted } = await renderFederatedChannel({ native: true });
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeEnabled();
			await userEvent.click(encrypted);
			expect(encrypted).toBeChecked();
			await userEvent.click(screen.getByLabelText('Private'));
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
			await userEvent.click(screen.getByLabelText('Private'));
			expect(encrypted).not.toBeChecked();
			await userEvent.click(federated);
			expect(encrypted).toBeChecked();
			expect(encrypted).toBeDisabled();
			await userEvent.click(screen.getByLabelText('XMPP_Federated'));
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
		});

		it('never transfers a Matrix opt-in to a local room with native E2EE off', async () => {
			const { federated, encrypted } = await renderFederatedChannel();
			await userEvent.click(encrypted);
			expect(encrypted).toBeChecked();
			await userEvent.click(federated);
			expect(encrypted).not.toBeChecked();
			expect(encrypted).toBeDisabled();
		});

		it('keeps clear federation available when encrypted federation is disabled', async () => {
			const { createGroup, encrypted } = await renderFederatedChannel({ native: true, allowEncrypted: false });
			expect(encrypted).toBeDisabled();
			expect(encrypted).not.toBeChecked();
			await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'regular');
			await userEvent.click(screen.getByRole('button', { name: 'Create' }));
			await waitFor(() =>
				expect(createGroup).toHaveBeenCalledWith(
					expect.objectContaining({ extraData: expect.objectContaining({ encrypted: false, federated: true }) }),
				),
			);
		});

		it('should render with federated option disabled when user lacks license module', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot().build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));
			const federated = screen.getByLabelText('Federation_Matrix_Federated');
			expect(federated).toHaveAccessibleDescription('error-this-is-a-premium-feature');
			expect(federated).toBeInTheDocument();
			expect(federated).not.toBeChecked();
			expect(federated).toBeDisabled();
		});

		it('should render with federated option disabled if the feature is disabled for workspaces', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot()
					.withJohnDoe()
					.withSetting('Federation_Service_Enabled', false)
					.withEndpoint(
						'GET',
						'/v1/licenses.info',
						jest.fn().mockImplementation(() => ({
							license: createFakeLicenseInfo({ activeModules: ['federation'] }),
						})),
					)
					.build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));
			const federated = screen.getByLabelText('Federation_Matrix_Federated');

			expect(federated).toBeInTheDocument();
			expect(federated).not.toBeChecked();
			expect(federated).toBeDisabled();
			expect(federated).toHaveAccessibleDescription('Federation_Matrix_Federated_Description_disabled');
		});

		it('should render with federated option disabled when user lacks permission', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot()
					.withJohnDoe()
					.withSetting('Federation_Service_Enabled', true)
					.withEndpoint(
						'GET',
						'/v1/licenses.info',
						jest.fn().mockImplementation(() => ({
							license: createFakeLicenseInfo({ activeModules: ['federation'] }),
						})),
					)
					.build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));
			const federated = screen.getByLabelText('Federation_Matrix_Federated');

			expect(federated).toBeInTheDocument();
			expect(federated).not.toBeChecked();
			expect(federated).toBeDisabled();
			expect(federated).toHaveAccessibleDescription('error-not-authorized-federation');
		});

		it('should render with federated option enabled when user has license module, permission and feature enabled', async () => {
			render(<CreateChannelModal onClose={() => null} />, {
				wrapper: mockAppRoot()
					.withJohnDoe()
					.withSetting('Federation_Service_Enabled', true)
					.withPermission('access-federation')
					.withEndpoint(
						'GET',
						'/v1/licenses.info',
						jest.fn().mockImplementation(() => ({
							license: createFakeLicenseInfo({ activeModules: ['federation'] }),
						})),
					)
					.build(),
			});

			await userEvent.click(screen.getByText('Advanced_settings'));
			const federated = screen.getByLabelText('Federation_Matrix_Federated');
			expect(federated).toBeInTheDocument();
			expect(federated).not.toBeChecked();
			expect(federated).not.toBeDisabled();
			expect(federated).toHaveAccessibleDescription('Federation_Matrix_Federated_Description');
		});
	});
});
