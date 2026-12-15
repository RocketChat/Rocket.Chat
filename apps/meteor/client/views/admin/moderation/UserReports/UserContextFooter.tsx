import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { GenericMenu } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import useDeactivateUserAction from '../hooks/useDeactivateUserAction';
import useDismissUserAction from '../hooks/useDismissUserAction';
import useResetAvatarAction from '../hooks/useResetAvatarAction';

export type UserContextFooterProps = { userId: string; deleted: boolean };

const UserContextFooter = ({ userId, deleted }: UserContextFooterProps) => {
	const { t } = useTranslation();

	const dismissUserAction = useDismissUserAction(userId, true);
	const deactivateUserAction = useDeactivateUserAction(userId, true);

	return (
		<ButtonGroup stretch>
			<Button onClick={dismissUserAction.onClick}>{t('Moderation_Dismiss_all_reports')}</Button>
			<Button disabled={deleted} onClick={deactivateUserAction.onClick} variant='secondary-danger'>
				{t('Moderation_Deactivate_User')}
			</Button>
			<GenericMenu size='large' title={t('More')} items={[{ ...useResetAvatarAction(userId), disabled: deleted }]} placement='top-end' />
		</ButtonGroup>
	);
};

export default UserContextFooter;
