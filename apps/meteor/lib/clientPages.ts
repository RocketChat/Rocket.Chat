/** The pages the web client is built into, each with an entry of its own; named by the HTML file the build starts from. */
export const clientPages = ['index.html', 'conference.html'] as const;

export type ClientPage = (typeof clientPages)[number];

const CONFERENCE_WINDOW_PATH = '/conference-window';

/** The page that answers a path inside the `ROOT_URL` path prefix, with the prefix removed. */
export const clientPageAt = (pathname: string): ClientPage =>
	pathname === CONFERENCE_WINDOW_PATH || pathname.startsWith(`${CONFERENCE_WINDOW_PATH}/`) ? 'conference.html' : 'index.html';
