import { isToday, isYesterday, parseISO, startOfTomorrow } from 'date-fns';
import type { TFunction } from 'i18next';
import type { CSSProperties } from 'preact/compat';
import { memo, useEffect, useState } from 'preact/compat';
import { useTranslation } from 'react-i18next';

import { createClassName } from '../../../helpers/createClassName';
import styles from './styles.module.scss';

export type MessageSeparatorProps = {
	date?: string;
	unread?: boolean;
	className?: string;
	style?: CSSProperties;
	use?: any;
};

const formatDateLabel = (date: string, t: TFunction): string => {
	const d = parseISO(date);
	if (isToday(d)) {
		return t('today').toUpperCase();
	}
	if (isYesterday(d)) {
		return t('yesterday').toUpperCase();
	}
	return t('message_separator_date', {
		val: d,
		formatParams: {
			val: { month: 'short', day: '2-digit', year: 'numeric' },
		},
	}).toUpperCase();
};

// TODO: find a better way to pass `use` and do not default to a string
const MessageSeparator = ({ date, unread, use: Element = 'div', className, style = {} }: MessageSeparatorProps) => {
	const { t } = useTranslation();
	const [midnightTick, setMidnightTick] = useState(0);

	useEffect(() => {
		if (!date) {
			return;
		}

		const parsedDate = parseISO(date);
		if (!isToday(parsedDate) && !isYesterday(parsedDate)) {
			return;
		}

		const delay = Math.max(0, startOfTomorrow().getTime() - Date.now()) + 1000;
		const timer = setTimeout(() => {
			setMidnightTick((tick) => tick + 1);
		}, delay);

		return () => {
			clearTimeout(timer);
		};
	}, [date, midnightTick]);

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
					{(!!date && formatDateLabel(date, t)) || (unread && t('unread_messages'))}
				</span>
			)}
			<hr className={createClassName(styles, 'separator__line')} />
		</Element>
	);
};

export default memo(MessageSeparator);
