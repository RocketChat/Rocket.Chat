import type { AbacSecurityPolicyDescription, SecurityCategoryTagType } from '@rocket.chat/core-typings';
import { Skeleton, Stack, Text } from '@rocket.chat/fuselage';
import { FilePreviewIcon } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import SecurityPolicyFacts from './layout/SecurityPolicyFacts';
import SecurityPolicyFileCard from './layout/SecurityPolicyFileCard';
import { getFileExtension } from '../../../../../lib/utils/getFileExtension';
import { formatBytes } from '../../../../lib/utils/formatBytes';

export type SecurityPolicyOverviewProps = {
	file: { name: string; size?: number };
	policy?: { id: string; name: string; version?: string; description?: AbacSecurityPolicyDescription };
	/** Shown under the file card instead of the policy's facts, such as the reason the file is not a SPIF */
	children?: ReactNode;
};

const tagTypeLabels = {
	restrictive: 'ABAC_Security_Category_Restrictive',
	permissive: 'ABAC_Security_Category_Permissive',
	enumeratedRestrictive: 'ABAC_Security_Category_Enumerated_Restrictive',
	enumeratedPermissive: 'ABAC_Security_Category_Enumerated_Permissive',
	informative: 'ABAC_Security_Category_Informative',
} as const satisfies Record<SecurityCategoryTagType, string>;

const listFormat = (language: string, items: string[]) => new Intl.ListFormat(language, { type: 'conjunction' }).format(items);

const languageName = (language: string, code: string) => {
	try {
		return new Intl.DisplayNames([language], { type: 'language' }).of(code) ?? code;
	} catch {
		return code;
	}
};

/**
 * A security policy file and what it holds: its name, ID and version, its classifications lowest first, its
 * category tags, and the languages and forms of its markings.
 */
const SecurityPolicyOverview = ({ file, policy, children }: SecurityPolicyOverviewProps) => {
	const { t, i18n } = useTranslation();
	const extension = getFileExtension(file.name);
	const { description } = policy ?? {};

	const markings = description && [
		...(description.markingLanguages.length
			? [
					listFormat(
						i18n.language,
						description.markingLanguages.map((code) => languageName(i18n.language, code)),
					),
				]
			: []),
		listFormat(
			i18n.language,
			description.markingForms.map((form) =>
				t(form === 'full' ? 'ABAC_Security_Policy_Marking_Form_Full' : 'ABAC_Security_Policy_Marking_Form_Short'),
			),
		),
	];

	return (
		<Stack gap='x16'>
			<SecurityPolicyFileCard
				icon={<FilePreviewIcon format={extension} />}
				name={
					<Text fontScale='p2' color='info' truncate>
						{file.name}
					</Text>
				}
				details={
					<Text fontScale='c1' color='hint'>
						{file.size === undefined ? extension : `${formatBytes(file.size)} - ${extension}`}
					</Text>
				}
			/>
			{children}
			{!children && !policy && <Skeleton />}
			{!children && policy && (
				<SecurityPolicyFacts
					facts={[
						{ label: t('ABAC_Security_Policy_Fact_Policy'), value: policy.name },
						{ label: t('ABAC_Security_Policy_Fact_Policy_Id'), value: policy.id },
						...(policy.version ? [{ label: t('ABAC_Security_Policy_Fact_Version'), value: policy.version }] : []),
						...(description
							? [
									{
										label: t('ABAC_Security_Policy_Fact_Classifications'),
										value: description.classifications.map(({ lacv, marking, shortMarking }, index) => (
											<Text key={lacv}>{`${index + 1}. ${marking} (${shortMarking})`}</Text>
										)),
									},
									{
										label: t('ABAC_Security_Policy_Fact_Categories'),
										value: description.categories.map(({ name, tagType, values }) => (
											<Text key={`${name}-${tagType}`}>
												{t('ABAC_Security_Policy_Category', { name, tagType: t(tagTypeLabels[tagType]), count: values })}
											</Text>
										)),
									},
									...(markings ? [{ label: t('ABAC_Security_Policy_Fact_Markings'), value: markings.join(', ') }] : []),
								]
							: []),
					]}
				/>
			)}
		</Stack>
	);
};

export default SecurityPolicyOverview;
