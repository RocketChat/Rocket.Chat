import type { CSSProperties } from 'preact/compat';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type CharCounterProps = {
	className?: string;
	style?: CSSProperties;
	textLength: number;
	limitTextLength: number;
};

const CharCounter = ({ className, style = {}, textLength, limitTextLength }: CharCounterProps) => (
	<span className={createClassName(styles, 'footer__remainder', { highlight: textLength === limitTextLength }, [className])} style={style}>
		{textLength} / {limitTextLength}
	</span>
);

export default CharCounter;
