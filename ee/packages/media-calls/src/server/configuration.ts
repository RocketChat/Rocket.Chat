import { MediaCallCastDirector } from './CastDirector.js';
import { setCastDirector, setMediaCallServer } from './injection.js';
import { MediaCallServer } from './MediaCallServer.js';

export const castDirector = new MediaCallCastDirector();
export const callServer = new MediaCallServer();

setCastDirector(castDirector);
setMediaCallServer(callServer);
