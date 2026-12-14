import type { IRole, IUser, Serialized } from '@rocket.chat/core-typings';
import { Callout } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { ContextualbarContent, FormSkeleton } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import AdminUserForm from './AdminUserForm';
import { useUserInfoQuery } from '../../../hooks/useUserInfoQuery';

export type AdminUserFormWithDataProps = {
	uid: IUser['_id'];
	onReload: () => void;
	context: string;
	roleData: { roles: Serialized<Omit<IRole, '_updatedAt'>>[] } | undefined;
	roleError: Error | null;
};

const AdminUserFormWithData = ({ uid, onReload, context, roleData, roleError }: AdminUserFormWithDataProps) => {
	const { t } = useTranslation();
	const { data, isPending, isError, refetch } = useUserInfoQuery({ userId: uid });

	const handleReload = useStableCallback(() => {
		onReload();
		refetch();
	});

	if (isPending) {
		return (
			<ContextualbarContent>
				<FormSkeleton />
			</ContextualbarContent>
		);
	}

	if (isError) {
		return (
			<ContextualbarContent spaced>
				<Callout type='danger'>{t('User_not_found')}</Callout>
			</ContextualbarContent>
		);
	}

	if (data?.user && !!data.user.federated) {
		return (
			<ContextualbarContent spaced>
				<Callout type='danger'>{t('Edit_Federated_User_Not_Allowed')}</Callout>
			</ContextualbarContent>
		);
	}

	return (
		<AdminUserForm
			userData={data?.user}
			onReload={onReload}
			context={context}
			refetchUserFormData={handleReload}
			roleData={roleData}
			roleError={roleError}
		/>
	);
};

export default AdminUserFormWithData;
