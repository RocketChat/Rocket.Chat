import { Box, Button } from '@rocket.chat/fuselage';
import { useContext } from 'react';

import { context, navMenuToggleAction } from '../../Context';
import BurgerIcon from './BurgerIcon';

const RightNavBtn = () => {
	const { state, dispatch } = useContext(context);

	return (
		<Box marginInlineEnd='x16' onClick={() => state.isMobile && dispatch(navMenuToggleAction(true))}>
			{state.isMobile ? <BurgerIcon /> : <Button variant='primary'>Send to RocketChat</Button>}
		</Box>
	);
};

export default RightNavBtn;
