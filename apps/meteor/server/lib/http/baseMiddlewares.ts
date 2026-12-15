import { WebApp } from 'meteor/webapp';

import { forceSsl, securityHeaders } from '../cors/cors';
import { instanceIdHeader } from '../debug';
import { compressResponses, leaveCompressionToRootApp } from './compression';
import { addBaseMiddlewares } from './httpServer';

addBaseMiddlewares(compressResponses, forceSsl, instanceIdHeader, securityHeaders);
leaveCompressionToRootApp(WebApp.expressApp);
