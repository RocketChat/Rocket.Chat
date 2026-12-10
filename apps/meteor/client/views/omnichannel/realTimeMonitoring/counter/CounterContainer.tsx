import { Skeleton } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import CounterItem from '../layout/CounterItem';
import CounterRow from '../layout/CounterRow';

export type CounterContainerProps = {
	totals: {
		title: string;
		value: number | string;
	}[];
};

const CounterContainer = ({ totals }: CounterContainerProps) => {
	const { t } = useTranslation();

	return (
		<CounterRow>
			{totals.map(({ title, value }, i) => (
				<CounterItem key={i} title={title ? t(title) : <Skeleton width='x60' />} count={value} />
			))}
		</CounterRow>
	);
};

export default CounterContainer;
