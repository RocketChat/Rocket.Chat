import { UserStatus as Status } from '@rocket.chat/core-typings';
import { ButtonGroup } from '@rocket.chat/fuselage';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { GenericMenu, GenericTableRow, GenericTableCell } from '@rocket.chat/ui-client';
import type { KeyboardEvent, SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';

import type { ManagedPresenceUser } from './useManagedPresenceUsers';
import { useResetUserPresenceRules } from './useResetUserPresenceRules';
import TableIdentityCell from '../../../components/TableCells/TableIdentityCell';
import { UserStatus } from '../../../components/UserStatus';
import WrappingOptionLabel from '../../../components/WrappingOptionLabel';

export type UserPresenceTabRowProps = {
	user: ManagedPresenceUser;
	onClick: (user: ManagedPresenceUser) => void;
};

const UserPresenceTabRow = ({ user, onClick }: UserPresenceTabRowProps) => {
	const { t } = useTranslation();
	const { _id, username, name, status, presenceDisabledByAdmin, statusVisibilityDeniedByAdmin } = user;
	const resetRules = useResetUserPresenceRules();

	const handleClick = () => onClick(user);

	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			handleClick();
		}
	};

	const stopPropagation = (event: SyntheticEvent) => event.stopPropagation();

	const menuItems: GenericMenuItemProps[] = [
		{ id: 'manage', icon: 'circle-unfilled', content: t('Manage_user_status'), onClick: handleClick },
		{
			id: 'reset',
			icon: 'undo',
			content: <WrappingOptionLabel>{t('Reset_managed_status_settings')}</WrappingOptionLabel>,
			onClick: () => resetRules(user),
		},
	];

	return (
		<GenericTableRow key={_id} action tabIndex={0} onClick={handleClick} onKeyDown={handleKeyDown}>
			<GenericTableCell truncate>
				<TableIdentityCell
					media={
						<>
							<UserAvatar size='x28' username={username ?? ''} />
							<UserStatus status={presenceDisabledByAdmin ? Status.OFFLINE : status || Status.OFFLINE} />
						</>
					}
					title={name || username}
				/>
			</GenericTableCell>
			<GenericTableCell truncate>{presenceDisabledByAdmin ? t('Hidden') : t('Visible')}</GenericTableCell>
			<GenericTableCell truncate>{presenceDisabledByAdmin ? t('Everyone') : statusVisibilityDeniedByAdmin.join(', ')}</GenericTableCell>
			<GenericTableCell onClick={stopPropagation} onKeyDown={stopPropagation}>
				<ButtonGroup align='end'>
					<GenericMenu detached title={t('More_actions')} sections={[{ title: '', items: menuItems }]} placement='bottom-end' />
				</ButtonGroup>
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default UserPresenceTabRow;
