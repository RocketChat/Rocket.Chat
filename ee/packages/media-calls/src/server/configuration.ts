import { MediaCallCastDirector } from './CastDirector';
import { setCastDirector, setMediaCallServer } from './injection';
import { MediaCallServer } from './MediaCallServer';

export const castDirector = new MediaCallCastDirector();
export const callServer = new MediaCallServer();

setCastDirector(castDirector);
setMediaCallServer(callServer);
