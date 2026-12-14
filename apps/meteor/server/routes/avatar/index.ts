import type { IncomingMessage, ServerResponse } from 'node:http';

import { mountNodeHandler } from '@rocket.chat/http-router';
import qs from 'qs';

import { contactAvatar } from './contact';
import { protectAvatars, protectAvatarsWithFallback } from './middlewares/auth';
import { roomAvatar } from './room';
import { userAvatarByUsername, userAvatarById } from './user';
import { setStaticFilesHeaders } from '../../lib/cors/cors';
import { httpApp } from '../../lib/http/httpServer';
import { getRootUrlPathPrefix } from '../../lib/rootUrl';

import './middlewares';

const prefix = getRootUrlPathPrefix();

const queryOf = (url = ''): qs.ParsedQs => {
	const start = url.indexOf('?');
	return start === -1 ? {} : qs.parse(url.slice(start + 1));
};

const setQueryAndStaticFilesHeaders = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
	setStaticFilesHeaders(req, res);
	Object.assign(req, { query: queryOf(req.url) });
	next();
};

mountNodeHandler(httpApp, setQueryAndStaticFilesHeaders, { prefix, path: '/avatar' });
mountNodeHandler(httpApp, protectAvatars, { prefix, path: '/avatar/uid' });
mountNodeHandler(httpApp, protectAvatars, { prefix, path: '/avatar/contact' });
mountNodeHandler(httpApp, protectAvatarsWithFallback, { prefix, path: '/avatar' });
mountNodeHandler(httpApp, roomAvatar, { prefix, path: '/avatar/room' });
mountNodeHandler(httpApp, contactAvatar, { prefix, path: '/avatar/contact' });
mountNodeHandler(httpApp, userAvatarById, { prefix, path: '/avatar/uid' });
mountNodeHandler(httpApp, userAvatarByUsername, { prefix, path: '/avatar' });
