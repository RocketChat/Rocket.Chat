import IncomingCall from './IncomingCall.js';
import NewCall from './NewCall.js';
import OngoingCall from './OngoingCall.js';
import OngoingCallWithScreen from './OngoingCallWithScreen.js';
import OutgoingCall from './OutgoingCall.js';
import { useMediaCallView } from '../../context/MediaCallViewContext.js';

const MediaCallWidgetViewRouter = () => {
	const {
		sessionState: { state, supportedFeatures },
	} = useMediaCallView();

	switch (state) {
		case 'ongoing':
			if (supportedFeatures.includes('screen-share')) {
				return <OngoingCallWithScreen />;
			}
			return <OngoingCall />;
		case 'ringing':
			return <IncomingCall />;
		case 'calling':
			return <OutgoingCall />;
		case 'none':
		default:
			return <NewCall />;
	}
};

export default MediaCallWidgetViewRouter;
