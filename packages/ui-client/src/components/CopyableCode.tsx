import { Callout, CodeSnippet, Stack, Text } from '@rocket.chat/fuselage';
import { useClipboard } from '@rocket.chat/fuselage-hooks';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type CopyableCodeProps = {
	'label': string;
	'code': string;
	'data-testid'?: string;
};

/** A password, a recovery key or a fingerprint that the user has to keep or compare. */
const CopyableCode = ({ label, code, 'data-testid': testId }: CopyableCodeProps) => {
	const { t } = useTranslation();
	const labelId = useId();
	const [copyFailed, setCopyFailed] = useState(false);
	const { copy, hasCopied } = useClipboard(code, {
		onCopyError: () => setCopyFailed(true),
		onCopySuccess: () => setCopyFailed(false),
	});

	return (
		<Stack gap='x8'>
			<Text is='p' id={labelId}>
				{label}
			</Text>
			<CodeSnippet
				data-testid={testId}
				aria-labelledby={labelId}
				buttonText={hasCopied ? t('Copied') : t('Copy')}
				buttonDisabled={hasCopied}
				onPress={() => copy()}
			>
				{code}
			</CodeSnippet>
			{copyFailed && (
				<Callout type='warning' role='status'>
					{t('Copy_failed')}
				</Callout>
			)}
		</Stack>
	);
};

export default CopyableCode;
