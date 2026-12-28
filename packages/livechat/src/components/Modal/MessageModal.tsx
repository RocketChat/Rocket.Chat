import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type ModalMessageProps = {
	children: ComponentChildren;
};

const ModalMessage = ({ children }: ModalMessageProps) => <div className={createClassName(styles, 'modal__message')}>{children}</div>;

export default ModalMessage;
