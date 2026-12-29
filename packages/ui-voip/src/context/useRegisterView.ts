import { useLayoutEffect } from 'react';

import { useMediaCallInstance } from './index.js';
import type { AvailableViews } from './MediaCallInstanceContext.js';

const useRegisterView = (view: AvailableViews) => {
	const { currentViews, registerView, unregisterView } = useMediaCallInstance();

	useLayoutEffect(() => {
		registerView(view);

		return () => unregisterView(view);
	}, [view, registerView, unregisterView]);

	return currentViews;
};

export default useRegisterView;
