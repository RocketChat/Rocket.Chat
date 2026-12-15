import type { ReactNode } from 'react';
import { useState } from 'react';

import ModalRegion from '../../components/Modal/ModalRegion';
import ModalProvider from './ModalProvider';

export type ModalProviderWithRegionProps = { children?: ReactNode };

const ModalProviderWithRegion = ({ children }: ModalProviderWithRegionProps) => {
	const [region] = useState(() => Symbol());

	return (
		<ModalProvider region={region}>
			<ModalRegion />
			{children}
		</ModalProvider>
	);
};

export default ModalProviderWithRegion;
