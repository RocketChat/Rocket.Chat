import { forceSsl, securityHeaders } from '../cors/cors';
import { instanceIdHeader } from '../debug';
import { compressResponses } from './compression';
import { addBaseMiddlewares } from './httpServer';

addBaseMiddlewares(compressResponses, forceSsl, instanceIdHeader, securityHeaders);
