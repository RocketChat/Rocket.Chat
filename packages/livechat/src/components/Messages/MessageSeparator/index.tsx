import type { CSSProperties } from 'preact/compat';
import { memo } from 'preact/compat';
import { useTranslation } from 'react-i18next';

import styles from './styles.module.scss';
import { createClassName } from '../../../helpers/createClassName';

export type MessageSeparatorProps = {
	date?: string;
	unread?: boolean;
	className?: string;
	style?: CSSProperties;
	use?: any;
};

const formatDateLabel = (date: string, t: TFunction): string => {
	const d = new Date(date);
	if (isToday(d)) return t('today').toUpperCase();
	if (isYesterday(d)) return t('yesterday').toUpperCase();
	return t('message_separator_date', {
		val: d,
		formatParams: { val: { month: 'short', day: '2-digit', year: 'numeric' } },
	}).toUpperCase();
};

// TODO: find a better way to pass `use` and do not default to a string
const MessageSeparator = ({ date, unread, use: Element = 'div', className, style = {} }: MessageSeparatorProps) => {
	const { t } = useTranslation();

	return (
		<Element
			className={createClassName(
				styles,
				'separator',
				{
					date: !!date && !unread,
					unread: !date && !!unread,
				},
				[className],
			)}
			style={style}
		>
			<hr className={createClassName(styles, 'separator__line')} />
			{(date || unread) && (
				<span className={createClassName(styles, 'separator__text')}>
					{(!!date &&
						t('message_separator_date', {
							val: new Date(date),
							formatParams: {
								val: { month: 'short', day: '2-digit', year: 'numeric' },
							},
						}).toUpperCase()) ||
						(unread && t('unread_messages'))}
				</span>
			)}
			<hr className={createClassName(styles, 'separator__line')} />
		</Element>
	);
};

export default memo(MessageSeparator);
