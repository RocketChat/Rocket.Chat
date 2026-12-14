import { Logger } from '@rocket.chat/logger';

import { addSettings } from './lib/settings';
import { SAMLUtils } from './lib/Utils';
import { watchSamlServiceProviders } from './serviceProviders';

const logger = new Logger('steffo:meteor-accounts-saml');
SAMLUtils.setLoggerInstance(logger);

await addSettings('Default');

watchSamlServiceProviders();
