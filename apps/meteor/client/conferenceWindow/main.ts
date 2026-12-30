import { Info } from '../../rocketchat.info';
import { installDesktopRequire } from '../lib/desktopRequire';
import '../meteor/startup';
import '../lib/sdk/ddpSdk';
import '../serviceWorker';

installDesktopRequire(window, Info);

void import('../meteor/login').then(() => import('./startup'));
