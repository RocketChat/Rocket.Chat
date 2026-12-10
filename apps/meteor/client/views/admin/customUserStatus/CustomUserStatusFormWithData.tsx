import type { IUserStatus } from '@rocket.chat/core-typings';
import { Callout } from '@rocket.chat/fuselage';
import { ContextualbarContent, FormSkeleton } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import CustomUserStatusForm from './CustomUserStatusForm';

export type CustomUserStatusFormWithDataProps = {
	_id?: IUserStatus['_id'];
	onClose: () => void;
	onReload: () => void;
};

const CustomUserStatusFormWithData = ({ _id, onReload, onClose }: CustomUserStatusFormWithDataProps) => {
	const { t } = useTranslation();
	const query = useMemo(() => ({ _id }), [_id]);

	const getCustomUserStatus = useEndpoint('GET', '/v1/custom-user-status.list');

	const { data, isPending, error, refetch } = useQuery({
		queryKey: ['custom-user-statuses', query],

		queryFn: async () => {
			const customUserStatus = await getCustomUserStatus(query);
			return customUserStatus;
		},
	});

	const handleReload = (): void => {
		onReload?.();
		refetch?.();
	};

	if (!_id) {
		return <CustomUserStatusForm onReload={handleReload} onClose={onClose} />;
	}

	if (isPending) {
		return <FormSkeleton paddingInline={20} />;
	}

	if (error || !data || data.count < 1) {
		return (
			<ContextualbarContent spaced>
				<Callout type='danger'>{t('Custom_User_Status_Error_Invalid_User_Status')}</Callout>
			</ContextualbarContent>
		);
	}

	return <CustomUserStatusForm status={data.statuses[0]} onReload={handleReload} onClose={onClose} />;
};

export default CustomUserStatusFormWithData;
