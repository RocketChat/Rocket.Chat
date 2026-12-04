import type { IRoom, IRoomSecurityLabels, SecurityLabelOptions } from '@rocket.chat/core-typings';
import { Button, ButtonGroup, Divider, Stack, Text } from '@rocket.chat/fuselage';
import { Field, FieldGroup, FieldHint, FieldLabel, FieldRow, MultiSelect, Select, ToggleSwitch } from '@rocket.chat/fuselage-forms';
import {
	ContextualbarBack,
	ContextualbarClose,
	ContextualbarFooter,
	ContextualbarHeader,
	ContextualbarScrollableContent,
	ContextualbarTitle,
} from '@rocket.chat/ui-client';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { NO_DEFAULT, toDefaultLabel, toSecurityLabelsFormData } from './roomSecurityLabelsFormData';
import type { SecurityLabelsFormData } from './roomSecurityLabelsFormData';
import { SecurityLabelChip, useSecurityLabelDescription } from '../../../../components/ABAC/SecurityLabels';
import { ABACQueryKeys } from '../../../../lib/queryKeys';

export type SecurityLabelsPanelProps = {
	room: IRoom;
	onBack: () => void;
	onClose: () => void;
	onSaved: () => void;
};

type SecurityLabelsFormProps = SecurityLabelsPanelProps & {
	options: SecurityLabelOptions;
};

/**
 * The room's label settings, once the labels it can use are known.
 */
const SecurityLabelsForm = ({ room, options, onBack, onClose, onSaved }: SecurityLabelsFormProps) => {
	const { t } = useTranslation();
	const formId = useId();
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();

	const {
		control,
		handleSubmit,
		formState: { isDirty },
	} = useForm<SecurityLabelsFormData>({ defaultValues: toSecurityLabelsFormData(room.securityLabels, options) });

	const [enabled, classification, categories] = useWatch({ control, name: ['enabled', 'classification', 'categories'] });
	const defaultLabel = toDefaultLabel({ classification, categories }, options);
	const { data: description } = useSecurityLabelDescription(enabled ? defaultLabel : undefined);

	const saveSecurityLabels = useEndpoint('POST', '/v1/abac/rooms/:rid/security-labels', { rid: room._id });
	const saveMutation = useMutation({
		mutationFn: (settings: IRoomSecurityLabels) => saveSecurityLabels(settings),
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('ABAC_Security_Labels_Updated') });
			void queryClient.invalidateQueries({ queryKey: ABACQueryKeys.securityLabelOptions(room._id, 'sender') });
			onSaved();
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	const classificationOptions: [string, string][] = [
		[NO_DEFAULT, t('ABAC_No_Default')],
		...options.classifications.map(({ lacv, marking }): [string, string] => [String(lacv), marking]),
	];
	const hasClassification = enabled && classification !== NO_DEFAULT;

	return (
		<>
			<ContextualbarHeader>
				<ContextualbarBack onClick={onBack} />
				<ContextualbarTitle>{t('ABAC_Manage_labels')}</ContextualbarTitle>
				<ContextualbarClose onClick={onClose} />
			</ContextualbarHeader>
			<ContextualbarScrollableContent
				is='form'
				id={formId}
				onSubmit={handleSubmit((values) =>
					saveMutation.mutate({ enabled: values.enabled, ...(values.enabled && defaultLabel && { defaultLabel }) }),
				)}
			>
				<Stack gap='x24'>
					<Field>
						<FieldRow>
							<FieldLabel>{t('ABAC_Security_Labels')}</FieldLabel>
							<Controller
								control={control}
								name='enabled'
								render={({ field: { value, ...field } }) => <ToggleSwitch {...field} checked={value} />}
							/>
						</FieldRow>
						<FieldHint>{t('ABAC_Security_Labels_Room_Switch_Hint')}</FieldHint>
					</Field>
					<Divider />
					<Stack gap='x4'>
						<Text is='h4' fontScale='h5' color='titles-labels'>
							{t('ABAC_Default_Label')}
						</Text>
						<Text fontScale='c1' color='hint'>
							{t('ABAC_Default_Label_Description')}
						</Text>
					</Stack>
					<FieldGroup>
						<Field>
							<FieldLabel>{t('ABAC_Classification')}</FieldLabel>
							<FieldRow>
								<Controller
									control={control}
									name='classification'
									render={({ field }) => <Select {...field} options={classificationOptions} disabled={!enabled} />}
								/>
							</FieldRow>
						</Field>
						{options.tags.map(({ tagSetId, name, singleSelection, categories: tagCategories }, index) => {
							const tagOptions = tagCategories.map(({ lacv, name }): [string, string] => [lacv, name]);
							return (
								<Field key={`${tagSetId}|${name}`}>
									<FieldLabel>{name}</FieldLabel>
									<FieldRow>
										<Controller
											control={control}
											name={`categories.${index}`}
											render={({ field: { value, onChange, ...field } }) =>
												singleSelection ? (
													<Select
														{...field}
														options={[[NO_DEFAULT, t('None')], ...tagOptions]}
														value={value[0] ?? NO_DEFAULT}
														onChange={(key) => onChange(key === NO_DEFAULT ? [] : [String(key)])}
														disabled={!hasClassification}
													/>
												) : (
													<MultiSelect
														{...field}
														options={tagOptions}
														value={value}
														onChange={(keys) => onChange(keys.map(String))}
														disabled={!hasClassification}
													/>
												)
											}
										/>
									</FieldRow>
								</Field>
							);
						})}
					</FieldGroup>
					{enabled && (
						<Stack gap='x6' align='start'>
							<Text fontScale='c1' color='default'>
								{t('ABAC_Composer_Shows')}
							</Text>
							<SecurityLabelChip
								text={defaultLabel && description ? description.portionMarking.text : t('ABAC_Select_Label')}
								color={defaultLabel && description ? description.portionMarking.bgcolor : undefined}
							/>
						</Stack>
					)}
				</Stack>
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					<Button onClick={onBack}>{t('Back')}</Button>
					<Button variant='primary' type='submit' form={formId} disabled={!isDirty} loading={saveMutation.isPending}>
						{t('Save')}
					</Button>
				</ButtonGroup>
			</ContextualbarFooter>
		</>
	);
};

export default SecurityLabelsForm;
