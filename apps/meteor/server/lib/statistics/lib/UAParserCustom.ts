import UAParser from 'ua-parser-js';

type CustomUA = {
	device?: Partial<UAParser.IDevice>;
	app?: { name?: string; version?: string; bundle?: string };
	os?: Partial<UAParser.IOS>;
};

export const UAParserMobile = {
	appName: 'RC Mobile',
	device: 'mobile-app',
	uaSeparator: ';',
	isMobileApp(uaString: string) {
		if (!uaString || typeof uaString !== 'string') {
			return false;
		}

		return uaString.split(this.uaSeparator, 1)[0].trim() === this.appName;
	},

	uaObject(uaString: string): CustomUA {
		if (!this.isMobileApp(uaString)) {
			return {};
		}

		const [name, osPart, appPart] = uaString.split(this.uaSeparator);
		const app: NonNullable<CustomUA['app']> = { name };
		const result: CustomUA = { device: { type: this.device }, app };
		if (osPart !== undefined) {
			const [name, version] = osPart.trim().split(' ');
			result.os = version === undefined ? { name } : { name, version };
		}
		if (appPart !== undefined) {
			const [version, bundle] = appPart.trim().split(' ');
			app.version = version.replace(/^v/, '');
			if (bundle !== undefined) app.bundle = bundle.replace(/[()]/g, '');
		}
		return result;
	},
};

export const UAParserDesktop = {
	device: 'desktop-app',

	isDesktopApp(uaString: string) {
		if (!uaString || typeof uaString !== 'string') {
			return false;
		}

		return uaString.includes(' Electron/');
	},

	uaObject(uaString: string): CustomUA {
		if (!this.isDesktopApp(uaString)) {
			return {};
		}

		const ua = new UAParser(uaString);
		const uaParsed = ua.getResult();

		const [, name, version] = uaString.match(/(Rocket\.Chat)\/(\d+(\.\d+)+)/) || [];

		return {
			device: {
				type: this.device,
			},
			os: uaParsed.os,
			app: {
				name,
				version,
			},
		};
	},
};
