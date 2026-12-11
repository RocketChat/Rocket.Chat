import type { IUserInRole, Serialized } from '@rocket.chat/core-typings';
import { IconButton } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { GenericTableRow, GenericTableCell } from '@rocket.chat/ui-client';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { getUserEmailAddress } from '../../../../../../lib/getUserEmailAddress';
import TableIdentityCell from '../../../../../components/TableCells/TableIdentityCell';

export type UsersInRoleTableRowProps = {
	user: Serialized<IUserInRole>;
	onRemove: (username: IUserInRole['username']) => void;
};

const UsersInRoleTableRow = ({ user, onRemove }: UsersInRoleTableRowProps) => {
	const { t } = useTranslation();
	const { _id, name, username, avatarETag } = user;
	const email = getUserEmailAddress(user);

	const handleRemove = useStableCallback(() => {
		onRemove(username);
	});

	return (
		<GenericTableRow key={_id} tabIndex={0} role='link'>
			<GenericTableCell truncate>
				<TableIdentityCell
					media={<UserAvatar size='x40' username={username ?? ''} etag={avatarETag} />}
					title={name || username}
					subtitle={name && `@${username}`}
				/>
			</GenericTableCell>
			<GenericTableCell truncate>{email}</GenericTableCell>
			<GenericTableCell>
				<IconButton size='small' icon='trash' title={t('Remove')} variant='danger' onClick={handleRemove} />
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default memo(UsersInRoleTableRow);
