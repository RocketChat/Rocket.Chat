import { Button, Callout, Card, CardBody, CardHeader, CardTitle, FramedIcon, Skeleton, Stack, Text } from '@rocket.chat/fuselage';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import type { ReactElement } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import MarkdownText from '../../components/MarkdownText';
import { useCanManageAISettings } from '../../hooks/useCanManageAISettings';

const LLM_PROVIDER_SETTINGS = ['AI_LLM_OpenAI_Base_URL', 'AI_LLM_OpenAI_API_Key', 'AI_LLM_OpenAI_Model'];

const adminAnswerErrors: Record<string, TranslationKey> = {
	'error-ai-provider-request-failed': 'Search_AI_answer_error_provider_request_failed',
	'error-ai-provider-empty-response': 'Search_AI_answer_error_provider_empty_response',
	'error-ai-provider-not-configured': 'Search_AI_answer_disabled',
};

const getAnswerErrorMessage = (error: unknown, canManageAISettings: boolean): TranslationKey => {
	if (!canManageAISettings) {
		return 'Search_AI_answer_error_unavailable';
	}

	const errorType = typeof error === 'object' && error !== null && 'errorType' in error ? error.errorType : undefined;

	return (typeof errorType === 'string' && adminAnswerErrors[errorType]) || 'Search_AI_answer_error';
};

export type SearchAnswerPanelProps = {
	answer?: string;
	provider?: { name: string; model: string };
	isLoading: boolean;
	error?: unknown;
	disabled: boolean;
	emptyReason: string;
	onRetry: () => void;
};

const SearchAnswerPanel = ({
	answer,
	provider,
	isLoading,
	error,
	disabled,
	emptyReason,
	onRetry,
}: SearchAnswerPanelProps): ReactElement => {
	const { t } = useTranslation();
	const titleId = useId();
	const info = provider ? t('Search_AI_answer_provider', { provider: provider.name, model: provider.model }) : t('Search_AI_overview_info');
	const canManageAISettings = useCanManageAISettings(LLM_PROVIDER_SETTINGS);

	let content: ReactElement;
	if (isLoading) {
		content = (
			<Stack gap='x4' aria-busy='true' aria-label={t('Loading')}>
				<Skeleton width='60%' />
				<Skeleton width='100%' />
				<Skeleton width='95%' />
				<Skeleton width='88%' />
				<Skeleton width='72%' />
			</Stack>
		);
	} else if (error && !isLoading && !disabled) {
		content = (
			<Callout
				type='danger'
				role='alert'
				actions={
					<Button size='small' onClick={onRetry}>
						{t('Try_again')}
					</Button>
				}
			>
				{t(getAnswerErrorMessage(error, canManageAISettings))}
			</Callout>
		);
	} else if (answer) {
		// the answer is untrusted model output, so it renders as text only
		content = <MarkdownText variant='documentTextOnly' content={answer} parseEmoji fontScale='p2' />;
	} else {
		content = (
			<Text color='hint' fontScale='p2'>
				{disabled ? emptyReason : t('Search_AI_answer_ready')}
			</Text>
		);
	}

	return (
		<Card role='region' aria-labelledby={titleId}>
			<CardHeader>
				<FramedIcon icon='stars' />
				<CardTitle id={titleId} info={info}>
					{t('Search_AI_answer')}
				</CardTitle>
			</CardHeader>
			<CardBody flexDirection='column'>{content}</CardBody>
		</Card>
	);
};

export default SearchAnswerPanel;
