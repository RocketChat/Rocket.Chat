import type { ILivechatBusinessHour, Serialized } from '@rocket.chat/core-typings';
import { LivechatBusinessHourTypes } from '@rocket.chat/core-typings';
import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { canonicalizeTimezone } from '@rocket.chat/tools';
import { Page, PageFooter, PageHeader, PageScrollableContentWithShadow } from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useRouter, useEndpoint } from '@rocket.chat/ui-contexts';
import { useId } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import ContentColumn from '../../../components/ContentColumn';
import type { BusinessHoursFormData } from './BusinessHoursForm';
import BusinessHoursForm from './BusinessHoursForm';
import { defaultWorkHours } from './mapBusinessHoursForm';
import { useIsSingleBusinessHours } from './useIsSingleBusinessHours';
import { useRemoveBusinessHour } from './useRemoveBusinessHour';
import { useToggleBusinessHours } from './useToggleBusinessHours';

const getInitialData = (businessHourData: Serialized<ILivechatBusinessHour> | undefined) => ({
	name: businessHourData?.name || '',
	timezoneName: canonicalizeTimezone(businessHourData?.timezone?.name || 'America/Sao_Paulo'),
	daysOpen: (businessHourData?.workHours || defaultWorkHours()).filter(({ open }) => !!open).map(({ day }) => day),
	daysTime: (businessHourData?.workHours || defaultWorkHours())
		.filter(({ open }) => !!open)
		.map(({ day, start: { time: startTime }, finish: { time: finishTime }, open }) => ({
			day,
			start: { time: startTime },
			finish: { time: finishTime },
			open,
		})),
	departmentsToApplyBusinessHour: '',
	active: businessHourData?.active ?? true,
	departments: businessHourData?.departments?.map(({ _id, name }) => ({ value: _id, label: name })) || [],
});

export type EditBusinessHoursProps = {
	businessHourData?: Serialized<ILivechatBusinessHour>;
	type: LivechatBusinessHourTypes;
};

const EditBusinessHours = ({ businessHourData, type }: EditBusinessHoursProps) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const isSingleBH = useIsSingleBusinessHours();

	const saveBusinessHour = useEndpoint('POST', '/v1/livechat/business-hours.save');
	const handleRemove = useRemoveBusinessHour();
	const { canToggleBusinessHours, setBusinessHoursEnabled, isPending } = useToggleBusinessHours();

	const router = useRouter();

	const methods = useForm({ values: getInitialData(businessHourData) });
	const {
		reset,
		handleSubmit,
		formState: { isDirty },
	} = methods;

	const handleSave = useStableCallback(async ({ departments, ...data }: BusinessHoursFormData) => {
		const departmentsToApplyBusinessHour = departments?.map((dep) => dep.value).join(',') || '';

		try {
			const payload = {
				...data,
				...(businessHourData?._id && { _id: businessHourData._id }),
				type,
				departmentsToApplyBusinessHour,
				timezone: data.timezoneName,
				workHours: data.daysTime.map(({ day, start: { time: startTime }, finish: { time: finishTime }, open }) => ({
					day,
					start: startTime,
					finish: finishTime,
					open,
				})),
			};

			await saveBusinessHour(payload);
			dispatchToastMessage({ type: 'success', message: t('Business_hours_updated') });
			router.navigate('/omnichannel/businessHours');
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
		}
	});

	const formId = useId();

	return (
		<Page>
			<PageHeader title={t('Business_Hours')}>
				<ButtonGroup>
					{isSingleBH && canToggleBusinessHours && (
						<Button disabled={isPending || isDirty} onClick={() => setBusinessHoursEnabled(false)}>
							{t('Disable_business_hours')}
						</Button>
					)}
					{!isSingleBH && <Button onClick={() => router.navigate('/omnichannel/businessHours')}>{t('Back')}</Button>}
					{type === LivechatBusinessHourTypes.CUSTOM && businessHourData?._id && (
						<Button variant='danger' onClick={() => handleRemove(businessHourData?._id, type)}>
							{t('Delete')}
						</Button>
					)}
				</ButtonGroup>
			</PageHeader>
			<PageScrollableContentWithShadow>
				<ContentColumn>
					<FormProvider {...methods}>
						<form id={formId} onSubmit={handleSubmit(handleSave)}>
							<BusinessHoursForm type={type} />
						</form>
					</FormProvider>
				</ContentColumn>
			</PageScrollableContentWithShadow>
			<PageFooter isDirty={isDirty}>
				<ButtonGroup>
					<Button onClick={() => reset()}>{t('Cancel')}</Button>
					<Button form={formId} variant='primary' type='submit'>
						{t('Save')}
					</Button>
				</ButtonGroup>
			</PageFooter>
		</Page>
	);
};

export default EditBusinessHours;
