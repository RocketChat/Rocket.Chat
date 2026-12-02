export const ACCEPTED_IMPORT_FILE_TYPES: Record<string, { extensions: string[]; accept: string }> = {
	'slack-users': {
		extensions: ['.csv'],
		accept: '.csv, text/csv, text/comma-separated-values, application/vnd.ms-excel',
	},
	'omnichannel_contact': {
		extensions: ['.csv'],
		accept: '.csv, text/csv, text/comma-separated-values, application/vnd.ms-excel',
	},
	'csv': {
		extensions: ['.zip'],
		accept: '.zip, application/zip, application/x-zip-compressed',
	},
	'slack': {
		extensions: ['.zip'],
		accept: '.zip, application/zip, application/x-zip-compressed',
	},
};

export const isValidImportFileName = (fileName: string, importerKey?: string): boolean => {
	if (!importerKey) {
		return true;
	}

	const mapping = ACCEPTED_IMPORT_FILE_TYPES[importerKey];
	if (!mapping) {
		return true;
	}

	const extensionStart = fileName.lastIndexOf('.');
	if (extensionStart <= 0) {
		return false;
	}

	const fileExtension = fileName.slice(extensionStart).toLowerCase();
	return mapping.extensions.includes(fileExtension);
};
