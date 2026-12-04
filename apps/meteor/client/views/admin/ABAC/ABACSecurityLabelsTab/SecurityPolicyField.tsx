import type { IAbacSecurityPolicy, Serialized } from '@rocket.chat/core-typings';
import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { Field, FieldHint, FieldLabel, FieldRow, TextInput } from '@rocket.chat/fuselage-forms';
import { useSetModal, useSetting } from '@rocket.chat/ui-contexts';
import type { ChangeEvent } from 'react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import DeleteSecurityPolicyModal from './DeleteSecurityPolicyModal';
import SecurityPolicyDetailsModal from './SecurityPolicyDetailsModal';
import SecurityPolicyUploadModal from './SecurityPolicyUploadModal';

export type SecurityPolicyFieldProps = {
	policy: Serialized<Omit<IAbacSecurityPolicy, 'xml'>> | null | undefined;
	disabled?: boolean;
};

/**
 * The workspace's security policy file: upload one, replace it, read what it holds, or delete it.
 */
const SecurityPolicyField = ({ policy, disabled = false }: SecurityPolicyFieldProps) => {
	const { t, i18n } = useTranslation();
	const inputRef = useRef<HTMLInputElement>(null);
	const setModal = useSetModal();
	const maxSizeKb = useSetting('ABAC_Security_Labels_Max_SPIF_Size', 1024);

	const closeModal = () => setModal(null);

	const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		if (file) {
			setModal(<SecurityPolicyUploadModal file={file} replacing={Boolean(policy)} onClose={closeModal} />);
		}
	};

	return (
		<Field>
			<FieldLabel required>{t('ABAC_Security_Policy')}</FieldLabel>
			<FieldRow>
				<input
					ref={inputRef}
					type='file'
					accept='.xml,.spif,application/xml,text/xml'
					aria-label={t(policy ? 'ABAC_Security_Policy_Replace_File' : 'ABAC_Security_Policy_Upload')}
					hidden
					onChange={handleFile}
				/>
				<TextInput
					readOnly
					disabled={disabled}
					value={policy ? (policy.fileName ?? policy.name) : ''}
					placeholder={t('ABAC_Security_Policy_File_Placeholder', { size: new Intl.NumberFormat(i18n.language).format(maxSizeKb) })}
					endAddonFlush
					endAddon={
						<Button icon='cloud-arrow-up' size='small' variant='secondary' disabled={disabled} onClick={() => inputRef.current?.click()}>
							{t(policy ? 'ABAC_Security_Policy_Replace_File' : 'ABAC_Security_Policy_Upload')}
						</Button>
					}
				/>
			</FieldRow>
			<FieldHint>{t(policy ? 'ABAC_Security_Policy_Active_Hint' : 'ABAC_Security_Policy_Hint')}</FieldHint>
			{policy && (
				<FieldRow>
					<ButtonGroup>
						<Button
							size='small'
							variant='secondary'
							onClick={() => setModal(<SecurityPolicyDetailsModal policy={policy} onClose={closeModal} />)}
						>
							{t('ABAC_Security_Policy_View_Details')}
						</Button>
						<Button
							icon='trash'
							size='small'
							variant='secondary-danger'
							disabled={disabled}
							onClick={() => setModal(<DeleteSecurityPolicyModal onClose={closeModal} />)}
						>
							{t('ABAC_Security_Policy_Delete')}
						</Button>
					</ButtonGroup>
				</FieldRow>
			)}
		</Field>
	);
};

export default SecurityPolicyField;
