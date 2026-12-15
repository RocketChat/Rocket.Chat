import { type MouseEventHandler } from 'preact/compat';
import { useTranslation } from 'react-i18next';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

const handleMouseUp: MouseEventHandler<HTMLButtonElement> = ({ target }) => (target as HTMLButtonElement | null)?.blur();

export type OptionsTriggerProps = {
	pop: () => void;
};

const OptionsTrigger = ({ pop }: OptionsTriggerProps) => {
	const { t } = useTranslation();

	return (
		<button className={createClassName(styles, 'footer__options')} onClick={pop} onMouseUp={handleMouseUp}>
			{t('options')}
		</button>
	);
};

export default OptionsTrigger;
