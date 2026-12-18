import { lazy } from 'react';

import { _relativeToSiteRootUrl } from '../lib/absoluteUrl';
import type { EmbeddedCallProviderProps } from '../lib/videoConference/embeddedCallProviders';
import { embeddedCallProviders } from '../lib/videoConference/embeddedCallProviders';

const LiveKitCallProvider = lazy(() => import('@rocket.chat/ui-livekit'));

// Same origin and under the root path, since the page fetches an AudioWorklet module the way it fetches a script.
const rnnoiseBaseUrl = _relativeToSiteRootUrl('/video-conference/rnnoise');

const LiveKitCall = (props: EmbeddedCallProviderProps) => <LiveKitCallProvider {...props} rnnoiseBaseUrl={rnnoiseBaseUrl} />;

embeddedCallProviders.register('livekit', LiveKitCall);
