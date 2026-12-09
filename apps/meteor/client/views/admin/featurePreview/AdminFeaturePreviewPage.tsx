import {
	Accordion,
	AccordionItem,
	Button,
	ButtonGroup,
	Callout,
	Field,
	FieldGroup,
	FieldHint,
	FieldLabel,
	FieldRow,
	Stack,
	Text,
	ToggleSwitch,
} from '@rocket.chat/fuselage';
import {
	useDefaultSettingFeaturePreviewList,
	Page,
	PageHeader,
	PageScrollableContentWithShadow,
	PageFooter,
	useFeaturePreviewEnableQuery,
	disableBlockedFeaturePreviews,
} from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useSettingsDispatch } from '@rocket.chat/ui-contexts';
import type { ChangeEvent } from 'react';
import { Fragment } from 'react';
import { useForm, useWatch, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import ContentColumn from '../../../components/ContentColumn';
import { useEditableSetting } from '../EditableSettingsContext';
import FeaturePreviewImage from './layout/FeaturePreviewImage';
import Setting from '../settings/Setting';
import SettingsGroupPageSkeleton from '../settings/SettingsGroupPage/SettingsGroupPageSkeleton';

const AdminFeaturePreviewPage = () => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const allowFeaturePreviewSetting = useEditableSetting('Accounts_AllowFeaturePreview');
	const { features } = useDefaultSettingFeaturePreviewList();

	const { control, setValue, handleSubmit, reset } = useForm({
		defaultValues: { featuresPreview: features },
	});
	const { isDirty } = useFormState({ control });
	const featuresPreview = useWatch({ control, name: 'featuresPreview' });
	const dispatch = useSettingsDispatch();

	const handleSave = async () => {
		try {
			if (!allowFeaturePreviewSetting) {
				throw new Error('Setting Accounts_AllowFeaturePreview not found');
			}
			const featuresToBeSaved = featuresPreview.map((feature) => ({ name: feature.name, value: feature.value }));

			await dispatch([
				{ _id: allowFeaturePreviewSetting._id, value: allowFeaturePreviewSetting.value },
				{ _id: 'Accounts_Default_User_Preferences_featuresPreview', value: JSON.stringify(featuresToBeSaved) },
			]);
			dispatchToastMessage({ type: 'success', message: t('Preferences_saved') });
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
		} finally {
			reset({ featuresPreview });
		}
	};

	const handleFeatures = (e: ChangeEvent<HTMLInputElement>) => {
		const updated = featuresPreview.map((item) => (item.name === e.target.name ? { ...item, value: e.target.checked } : item));
		setValue('featuresPreview', disableBlockedFeaturePreviews(updated), { shouldDirty: true });
	};

	const grouppedFeaturesPreview = useFeaturePreviewEnableQuery(featuresPreview);

	if (!allowFeaturePreviewSetting) {
		// TODO: Implement FeaturePreviewSkeleton component
		return <SettingsGroupPageSkeleton />;
	}

	return (
		<Page>
			<PageHeader title={t('Feature_preview')} />
			<PageScrollableContentWithShadow>
				<ContentColumn padded>
					<Stack gap='x24'>
						<Text fontScale='p1'>{t('Feature_preview_admin_page_description')}</Text>
						<Callout>{t('Feature_preview_page_callout')}</Callout>
						<Callout>{t('Feature_preview_admin_page_callout')}</Callout>
						<Setting settingId='Accounts_AllowFeaturePreview' sectionChanged={allowFeaturePreviewSetting.changed} />
						<Accordion>
							{grouppedFeaturesPreview?.map(([group, features], index) => (
								<AccordionItem defaultExpanded={index === 0} key={group} title={t(group)}>
									<FieldGroup>
										{features.map((feature) => (
											<Fragment key={feature.name}>
												<Field>
													<FieldRow>
														<FieldLabel htmlFor={feature.name}>{t(feature.i18n)}</FieldLabel>
														<ToggleSwitch
															id={feature.name}
															checked={feature.value}
															name={feature.name}
															onChange={handleFeatures}
															disabled={feature.disabled || !allowFeaturePreviewSetting.value}
														/>
													</FieldRow>
													{feature.description && <FieldHint>{t(feature.description)}</FieldHint>}
												</Field>
												{feature.disabled && feature.disabledDescription && <Callout type='info'>{t(feature.disabledDescription)}</Callout>}
												{feature.imageUrl && <FeaturePreviewImage src={feature.imageUrl} />}
											</Fragment>
										))}
									</FieldGroup>
								</AccordionItem>
							))}
						</Accordion>
					</Stack>
				</ContentColumn>
			</PageScrollableContentWithShadow>
			<PageFooter isDirty={isDirty || allowFeaturePreviewSetting.changed}>
				<ButtonGroup>
					<Button onClick={() => reset({ featuresPreview: features })}>{t('Cancel')}</Button>
					<Button variant='primary' disabled={!(isDirty || allowFeaturePreviewSetting.changed)} onClick={handleSubmit(handleSave)}>
						{t('Save_changes')}
					</Button>
				</ButtonGroup>
			</PageFooter>
		</Page>
	);
};

export default AdminFeaturePreviewPage;
