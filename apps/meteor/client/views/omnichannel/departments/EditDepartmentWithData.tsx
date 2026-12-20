import { FormSkeleton, GenericNoResults } from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import EditDepartment from './EditDepartment';
import EditDepartmentWithAllowedForwardData from './EditDepartmentWithAllowedForwardData';

const params = { onlyMyDepartments: 'true' } as const;

export type EditDepartmentWithDataProps = {
	id?: string;
	title: string;
};

const EditDepartmentWithData = ({ id, title }: EditDepartmentWithDataProps) => {
	const { t } = useTranslation();
	const getDepartment = useEndpoint('GET', '/v1/livechat/department/:_id', { _id: id ?? '' });
	const { data, isLoading, isError } = useQuery({
		queryKey: ['/v1/livechat/department/:_id', id],
		queryFn: () => getDepartment(params),
		enabled: !!id,
	});

	if (isLoading) {
		return <FormSkeleton paddingBlock='x24' paddingInline='x16' maxWidth='37.5rem' margin='0 auto' />;
	}

	if (isError || (id && !data?.department)) {
		return <GenericNoResults icon='magnifier' title={t('Department_not_found')} />;
	}

	if (data?.department?.archived === true) {
		return <GenericNoResults icon='archive' title={t('Department_archived')} />;
	}

	return (
		<>
			{data?.department?.departmentsAllowedToForward && data.department.departmentsAllowedToForward.length > 0 ? (
				<EditDepartmentWithAllowedForwardData id={id} data={data} title={title} />
			) : (
				<EditDepartment id={id} data={data} title={title} />
			)}
		</>
	);
};

export default EditDepartmentWithData;
