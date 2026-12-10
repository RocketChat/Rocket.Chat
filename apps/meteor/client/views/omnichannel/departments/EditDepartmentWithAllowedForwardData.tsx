import { FormSkeleton, GenericNoResults } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { EditDepartmentProps } from './EditDepartment';
import EditDepartment from './EditDepartment';

const EditDepartmentWithAllowedForwardData = ({ data, ...props }: Omit<EditDepartmentProps, 'allowedToForwardData'>) => {
	const { t } = useTranslation();
	const getDepartmentListByIds = useEndpoint('GET', '/v1/livechat/department.listByIds');

	const {
		data: allowedToForwardData,
		isLoading,
		isError,
	} = useQuery({
		queryKey: ['/v1/livechat/department.listByIds', data?.department?.departmentsAllowedToForward],

		queryFn: () =>
			getDepartmentListByIds({
				ids: data?.department?.departmentsAllowedToForward ?? [],
			}),
	});

	if (isLoading) {
		return <FormSkeleton />;
	}

	if (isError) {
		return <GenericNoResults icon='warning' title={t('Not_Available')} />;
	}

	return <EditDepartment data={data} allowedToForwardData={allowedToForwardData} {...props} />;
};

export default EditDepartmentWithAllowedForwardData;
