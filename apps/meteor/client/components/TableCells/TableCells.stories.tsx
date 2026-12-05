import { Box, Icon, Tag } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import {
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableRow,
} from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';

import TableIconLabel from './TableIconLabel';
import TableIdentityCell from './TableIdentityCell';
import TableTimestamp from './TableTimestamp';

const meta = {
	title: 'Components/TableCells',
	decorators: [
		(Story) => (
			<Box maxWidth='x640'>
				<Story />
			</Box>
		),
	],
} satisfies Meta;

export default meta;

export const UsersTable: StoryObj = {
	render: () => (
		<GenericTable aria-label='Agents'>
			<GenericTableHeader>
				<GenericTableHeaderCell>Name</GenericTableHeaderCell>
				<GenericTableHeaderCell>Email</GenericTableHeaderCell>
			</GenericTableHeader>
			<GenericTableBody>
				<GenericTableRow>
					<GenericTableCell>
						<TableIdentityCell media={<UserAvatar size='x40' username='rocket.cat' />} title='Rocket Cat' subtitle='@rocket.cat' />
					</GenericTableCell>
					<GenericTableCell>rocket.cat@rocket.chat</GenericTableCell>
				</GenericTableRow>
				<GenericTableRow>
					<GenericTableCell>
						<TableIdentityCell
							media={<UserAvatar size='x40' username='a.very.long.username' />}
							title='Someone with a name long enough to be cut with an ellipsis'
							subtitle='@a.very.long.username.that.does.not.fit'
						/>
					</GenericTableCell>
					<GenericTableCell>someone@rocket.chat</GenericTableCell>
				</GenericTableRow>
			</GenericTableBody>
		</GenericTable>
	),
};

export const ChatsTable: StoryObj = {
	render: () => (
		<GenericTable aria-label='Chats'>
			<GenericTableHeader>
				<GenericTableHeaderCell>Contact</GenericTableHeaderCell>
				<GenericTableHeaderCell>Source</GenericTableHeaderCell>
				<GenericTableHeaderCell>Started at</GenericTableHeaderCell>
				<GenericTableHeaderCell>Status</GenericTableHeaderCell>
			</GenericTableHeader>
			<GenericTableBody>
				<GenericTableRow>
					<GenericTableCell>
						<TableIdentityCell title='Jane Doe'>
							<div>
								<Tag disabled>billing</Tag> <Tag disabled>priority</Tag>
							</div>
						</TableIdentityCell>
					</GenericTableCell>
					<GenericTableCell>
						<TableIconLabel icon={<Icon name='livechat' size='x20' />}>Livechat</TableIconLabel>
					</GenericTableCell>
					<GenericTableCell>
						<TableTimestamp date='Nov 30, 2026 10:12 AM' relative='a day ago' />
					</GenericTableCell>
					<GenericTableCell>
						<TableIconLabel icon={<Icon name='warning' size='x20' color='danger' />}>Open</TableIconLabel>
					</GenericTableCell>
				</GenericTableRow>
			</GenericTableBody>
		</GenericTable>
	),
};
