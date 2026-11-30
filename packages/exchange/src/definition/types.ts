export type ExchangeProviderId = 'graph' | 'ews';

export type ExchangeProviderCapabilities = {
	supportsWebhooks: boolean;
	/** Whether it reads a contact's Outlook favorite. Where it can't, the user sets the favorite in Rocket.Chat */
	syncsFavorites: boolean;
};

export type DateRange = {
	start: Date;
	end: Date;
};

export type Page<T> = {
	items: T[];
	/** A Graph `deltaLink` or an EWS sync state. */
	cursor?: string;
	hasMore: boolean;
	/**
	 * How much of the scope `items` covers, the scope being the time window for events and the folder for
	 * contacts. `full` is everything in it, so whatever is stored and absent from it has been removed.
	 * `delta` is only what changed, deletions included. `partial` is a `full` the provider could not finish,
	 * which is never safe to reconcile against.
	 */
	coverage: 'full' | 'delta' | 'partial';
};

export type ExchangeEventDeletion = {
	kind: 'deleted';
	externalId: string;
};

export type ExchangeEventUpsert = {
	kind: 'upsert';
	externalId: string;
	seriesMasterId?: string;
	subject: string;
	description: string;
	startTime: Date;
	endTime?: Date;
	isCancelled: boolean;
	busy: boolean;
	meetingUrl?: string;
	reminderMinutesBeforeStart?: number;
};

export type ExchangeEvent = ExchangeEventUpsert | ExchangeEventDeletion;

/**
 * `resyncedSeries` names the series whose expansion this page carries in full, so whatever is
 * stored for them and missing from it is gone.
 */
export type EventPage = Page<ExchangeEvent> & { resyncedSeries?: string[]; unresolvedSeries?: string[] };

export type ExchangeContactPhone = {
	/** As it came from Exchange, kept for display and audit. */
	raw: string;
	/** E.164 normalized, the reverse-lookup key. Absent when `raw` could not be parsed. */
	e164?: string;
	label?: string;
};

export type ExchangeContactEmail = {
	address: string;
};

export type ExchangeContactUpsert = {
	kind: 'upsert';
	externalId: string;
	folderId: string;
	displayName: string;
	givenName?: string;
	surname?: string;
	companyName?: string;
	officeLocation?: string;
	emails: ExchangeContactEmail[];
	phones: ExchangeContactPhone[];
	categories: string[];
	favorite?: boolean;
};

export type ExchangeContactDeletion = {
	kind: 'deleted';
	externalId: string;
	folderId: string;
};

export type ExchangeContact = ExchangeContactUpsert | ExchangeContactDeletion;

export type ExchangeContactPhotoUpsert = {
	kind: 'upsert';
	data: Uint8Array;
	contentType: string;
	externalId: string;
};

export type ExchangeContactPhotoDeletion = {
	kind: 'deleted';
	externalId: string;
};

export type ExchangeContactPhoto = ExchangeContactPhotoUpsert | ExchangeContactPhotoDeletion;

export type ContactFolder = {
	id: string;
	displayName: string;
};

export type ContactFolderListing = {
	folders: ContactFolder[];
	/** False when a cap cut the listing short, so a folder missing from it is not known to be gone. */
	complete: boolean;
};
