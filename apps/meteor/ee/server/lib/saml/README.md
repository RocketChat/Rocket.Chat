SAML
====

SAML v2 login for Rocket.Chat, available with the `saml-enterprise` license module.

## Configuration

SAML is configured in the admin settings, in the SAML group: the identity provider's entry point, issuer and
certificate, the service provider's own certificate and private key, the login button, the login behavior and the
attribute mapping.

The service provider endpoints are served under the `ROOT_URL` path prefix:

- `/_saml/metadata/<provider>`: the service provider metadata to register with the identity provider;
- `/_saml/validate/<provider>`: the assertion consumer service.

## Important Notes

* It has only been tested and verified with a few identity providers, among them [OpenAM](https://www.forgerock.org/openam).
* Most SAML IDPs don't allow SPs with a _localhost (127.0.0.1)_ address. Unless you run your own IDP (eg via your own OpenAM instance) you might experience issues.

## OpenAM Setup

1. Set up a realm whose name matches the one in the entry point URL: `https://openam.idp.io/openam/SSORedirect/metaAlias/<YOURREALM>/idp`.
2. Save the SP metadata from `/_saml/metadata/<provider>` in a file `sp-metadata.xml`.
3. Logon OpenSSO console as `amadmin` and select _Common Tasks > Register Remote Service Provider_
4. Select the corresponding realm and upload the metadata (alternatively, point OpenAM to the SP's metadata URL). If all goes well the new SP shows up under _Federation > Entity Providers_

## Credits
Based on Nat Strauser's Meteor/SAML package _natestrauser:meteor-accounts-saml_ which is
heavily derived from https://github.com/bergie/passport-saml.
