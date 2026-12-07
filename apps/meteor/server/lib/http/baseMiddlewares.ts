import { WebApp } from 'meteor/webapp';

import { compressResponses, leaveCompressionToRootApp } from './compression';
import { addBaseMiddlewares } from './httpServer';
import { forceSsl, securityHeaders } from '../cors/cors';
import { instanceIdHeader } from '../debug';

addBaseMiddlewares(compressResponses, forceSsl, instanceIdHeader, securityHeaders);
leaveCompressionToRootApp(WebApp.expressApp);
