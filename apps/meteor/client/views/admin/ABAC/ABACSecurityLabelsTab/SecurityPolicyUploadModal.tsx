import type { AbacSecurityPolicyCheck, AbacSecurityPolicyProblem } from '@rocket.chat/core-typings';
import { Text } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useEndpoint, useSetting, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChangeEvent } from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import SecurityPolicyOverview from './SecurityPolicyOverview';
import { ABACQueryKeys } from '../../../../lib/queryKeys';
import { readFileAsText } from '../../../../lib/utils/readFileAsText';

export type SecurityPolicyUploadModalProps = {
	file: File;
	/** Whether a policy is active, which the uploaded one replaces */
	replacing: boolean;
	onClose: () => void;
};

type CheckedFile = (AbacSecurityPolicyCheck & { ok: true; xml: string }) | { ok: false; error: AbacSecurityPolicyProblem };

/**
 * Takes an administrator from a chosen SPIF to an active security policy: it checks the file, shows what the policy
 * holds or why the file is refused, asks for confirmation when the policy replaces local attributes, and activates
 * it. Another file can be chosen from a refusal without leaving the dialog.
 */
const SecurityPolicyUploadModal = ({ file: initialFile, replacing, onClose }: SecurityPolicyUploadModalProps) => {
	const { t, i18n } = useTranslation();
	const inputRef = useRef<HTMLInputElement>(null);
	const [file, setFile] = useState(initialFile);
	const [step, setStep] = useState<'review' | 'confirm'>('review');

	const maxSizeKb = useSetting('ABAC_Security_Labels_Max_SPIF_Size', 1024);
	const checkSecurityPolicy = useEndpoint('POST', '/v1/abac/security-policy.check');
	const activateSecurityPolicy = useEndpoint('POST', '/v1/abac/security-policy');
	const getAttributes = useEndpoint('GET', '/v1/abac/attributes');
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();

	const { data: checked, isError } = useQuery({
		queryKey: [...ABACQueryKeys.securityPolicy(), 'check', file.name, file.size, file.lastModified],
		queryFn: async (): Promise<CheckedFile> => {
			if (file.size > maxSizeKb * 1024) {
				return {
					ok: false,
					error: {
						code: 'too-large',
						message: t('ABAC_Security_Policy_Too_Large', { size: new Intl.NumberFormat(i18n.language).format(maxSizeKb) }),
					},
				};
			}
			const xml = await readFileAsText(file);
			const check = await checkSecurityPolicy({ xml });
			return check.ok ? { ...check, xml } : check;
		},
		gcTime: 0,
	});

	const { data: replacesLocalAttributes = false } = useQuery({
		queryKey: [...ABACQueryKeys.roomAttributes.all(), 'any'],
		queryFn: async () => (await getAttributes({ offset: 0, count: 1 })).total > 0,
		enabled: !replacing,
	});

	const activate = useMutation({
		mutationFn: async (xml: string) => activateSecurityPolicy({ xml, fileName: file.name }),
		onSuccess: () => {
			dispatchToastMessage({
				type: 'success',
				message: t(replacing ? 'ABAC_Security_Policy_Replaced_Successfully' : 'ABAC_Security_Policy_Activated_Successfully'),
			});
			onClose();
			void queryClient.invalidateQueries({ queryKey: ABACQueryKeys.all });
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	const fileInput = (
		<input
			ref={inputRef}
			type='file'
			accept='.xml,.spif,application/xml,text/xml'
			aria-label={t('ABAC_Security_Policy_Choose_Another_File')}
			hidden
			onChange={(event: ChangeEvent<HTMLInputElement>) => {
				const next = event.currentTarget.files?.[0];
				event.currentTarget.value = '';
				if (next) {
					setFile(next);
					setStep('review');
				}
			}}
		/>
	);

	if (checked?.ok === false || isError) {
		const problem = checked?.ok === false ? checked.error : undefined;
		return (
			<GenericModal
				variant='warning'
				icon={null}
				title={t('ABAC_Security_Policy')}
				confirmText={t('ABAC_Security_Policy_Choose_Another_File')}
				onConfirm={() => inputRef.current?.click()}
				onCancel={onClose}
				onClose={onClose}
			>
				{fileInput}
				<SecurityPolicyOverview file={file}>
					<Text is='p' fontScale='p2' color='danger'>
						{(() => {
							if (!problem) {
								return t('ABAC_Security_Policy_Check_Failed');
							}
							if (problem.code === 'too-large') {
								return problem.message;
							}
							return problem.line === undefined
								? t('ABAC_Security_Policy_Invalid', { message: problem.message })
								: t('ABAC_Security_Policy_Invalid_At_Line', { line: problem.line, message: problem.message });
						})()}
					</Text>
				</SecurityPolicyOverview>
			</GenericModal>
		);
	}

	if (step === 'confirm' && checked?.ok) {
		return (
			<GenericModal
				variant='warning'
				icon={null}
				title={t('ABAC_Security_Policy_Activate')}
				confirmText={t('ABAC_Security_Policy_Activate')}
				cancelText={t('Back')}
				annotation={t('Proceed_with_caution')}
				confirmLoading={activate.isPending}
				onConfirm={() => activate.mutate(checked.xml)}
				onCancel={() => setStep('review')}
				onClose={onClose}
			>
				<Text is='p' fontScale='p2'>
					{t('ABAC_Security_Policy_Activate_Confirmation')}
				</Text>
			</GenericModal>
		);
	}

	const needsConfirmation = !replacing && replacesLocalAttributes;

	return (
		<GenericModal
			variant='warning'
			icon={null}
			title={t('ABAC_Security_Policy')}
			confirmText={needsConfirmation ? t('Next') : t('ABAC_Security_Policy_Activate')}
			confirmDisabled={!checked?.ok}
			confirmLoading={activate.isPending}
			onConfirm={() => {
				if (!checked?.ok) {
					return;
				}
				if (needsConfirmation) {
					setStep('confirm');
					return;
				}
				activate.mutate(checked.xml);
			}}
			onCancel={onClose}
			onClose={onClose}
		>
			<SecurityPolicyOverview
				file={file}
				policy={
					checked?.ok
						? { id: checked.summary.id, name: checked.summary.name, version: checked.summary.version, description: checked.description }
						: undefined
				}
			/>
		</GenericModal>
	);
};

export default SecurityPolicyUploadModal;
