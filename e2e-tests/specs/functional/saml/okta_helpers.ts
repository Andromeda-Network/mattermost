// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';
import type {Client4} from '@mattermost/client';
import type {AdminConfig} from '@mattermost/types/config';

import {expect, patchConfigWithRestore, test, testConfig} from '@mattermost/playwright-lib';
import type {PlaywrightExtended, RestoreConfig} from '@mattermost/playwright-lib';

/**
 * The Okta suite signs real users in against a manually provisioned Okta tenant with a Mattermost SAML
 * application. It is driven by these environment variables and skips at runtime when any is missing:
 *
 * - OKTA_BASE_URL: Okta org URL, for example https://my-org.okta.com
 * - OKTA_API_URL: Okta management API URL, for example https://my-org.okta.com/api/v1
 * - OKTA_MM_APP_NAME: Okta application name used in the SSO URL
 * - OKTA_MM_APP_ID: Okta application id the test users are assigned to
 * - OKTA_MM_ENTITY_ID: Okta SAML application entity id
 * - OKTA_MM_APP_TOKEN: Okta API token (without the "SSWS " prefix)
 */
const OKTA_ENV_VARS = [
    'OKTA_BASE_URL',
    'OKTA_API_URL',
    'OKTA_MM_APP_NAME',
    'OKTA_MM_APP_ID',
    'OKTA_MM_ENTITY_ID',
    'OKTA_MM_APP_TOKEN',
] as const;

type OktaEnvVar = (typeof OKTA_ENV_VARS)[number];

export type OktaUser = {
    username: string;
    password: string;
    email: string;
    firstname: string;
    lastname: string;
    userType: string;
    isAdmin: string;
    isGuest: string;
};

const defaultPassword = 'Password1';

function oktaUser(username: string, firstname: string, lastname: string, extra: Partial<OktaUser> = {}): OktaUser {
    return {
        username,
        password: defaultPassword,
        email: `${username}@test.com`,
        firstname,
        lastname,
        userType: '',
        isAdmin: '',
        isGuest: '',
        ...extra,
    };
}

export const oktaUsers = {
    regular: oktaUser('samluser-1', 'saml1', 'user'),
    guestByType: oktaUser('samlguest-1', 'saml1', 'guest', {userType: 'Guest'}),
    guestByFlag: oktaUser('samlguest-2', 'saml2', 'guest', {isGuest: 'true'}),
    adminByType: oktaUser('samladmin-1', 'saml1', 'admin', {userType: 'Admin'}),
    adminByFlag: oktaUser('samladmin-2', 'saml2', 'admin', {isAdmin: 'true'}),
};

type OktaConfig = Record<OktaEnvVar, string>;

function readOktaConfig(): OktaConfig | undefined {
    const config = {} as OktaConfig;
    for (const name of OKTA_ENV_VARS) {
        const value = process.env[name];
        if (!value) {
            return undefined;
        }
        config[name] = value;
    }
    return config;
}

/** Thin client for the Okta management API calls the suite needs. */
class OktaApi {
    constructor(private readonly config: OktaConfig) {}

    private async request(method: string, path: string, body?: unknown) {
        const response = await fetch(`${this.config.OKTA_API_URL}${path}`, {
            method,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                Authorization: `SSWS ${this.config.OKTA_MM_APP_TOKEN}`,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const text = await response.text();
        return {status: response.status, data: text ? JSON.parse(text) : undefined};
    }

    private async createUser(user: OktaUser): Promise<string> {
        const response = await this.request('POST', '/users/', {
            profile: {
                firstName: user.firstname,
                lastName: user.lastname,
                email: user.email,
                login: user.email,
                userType: user.userType,
                isAdmin: user.isAdmin,
                isGuest: user.isGuest,
            },
            credentials: {
                password: {value: user.password},
                recovery_question: {
                    question: 'What is the best open source messaging platform for developers?',
                    answer: 'Mattermost',
                },
            },
        });
        expect(response.status).toBe(200);
        return response.data.id;
    }

    private async findUserId(email: string): Promise<string | undefined> {
        const response = await this.request('GET', `/users?q=${encodeURIComponent(email)}`);
        expect(response.status).toBe(200);
        return response.data[0]?.id;
    }

    private async assignToApplication(userId: string, user: OktaUser) {
        const response = await this.request('POST', `/apps/${this.config.OKTA_MM_APP_ID}/users`, {
            id: userId,
            scope: 'USER',
            profile: {firstName: user.firstname, lastName: user.lastname, email: user.email},
        });
        expect(response.status).toBe(200);
    }

    /** Returns the id of the Okta user, creating it when missing, and makes sure it is assigned to the SAML app. */
    async getOrCreateUser(user: OktaUser): Promise<string> {
        const userId = (await this.findUserId(user.email)) ?? (await this.createUser(user));
        await this.assignToApplication(userId, user);
        return userId;
    }

    /** Ends the user's Okta session so the next SAML login shows the Okta sign-in form. */
    async deleteSession(userId: string) {
        const response = await this.request('DELETE', `/users/${userId}/sessions`);
        expect(response.status).toBe(204);
    }
}

export type OktaSuite = {
    adminClient: Client4;
    okta: OktaApi;
    /** Restores the SAML and guest account settings found before the test. */
    restore: RestoreConfig;
};

/**
 * Skips unless the Okta environment variables are set and the server is licensed, then points the
 * server's SAML settings at the Okta application. Call `restore()` in a `finally` block.
 */
export async function setupOktaSuite(
    pw: PlaywrightExtended,
    samlOverrides: Partial<AdminConfig['SamlSettings']> = {},
): Promise<OktaSuite> {
    const config = readOktaConfig();
    test.skip(!config, `Okta tenant not configured: set ${OKTA_ENV_VARS.join(', ')}`);
    await pw.ensureLicense();
    await pw.skipIfNoLicense();

    const {adminClient} = await pw.getAdminClient();
    const {OKTA_BASE_URL, OKTA_MM_APP_NAME, OKTA_MM_ENTITY_ID} = config!;
    const idpMetadataUrl = `${OKTA_BASE_URL}/app/${OKTA_MM_ENTITY_ID}/sso/saml/metadata`;

    // # Fetch the IdP signing certificate from the Okta metadata and upload it
    const metadata = await adminClient.getSamlMetadataFromIdp(idpMetadataUrl);
    const pemBody = metadata.idp_public_certificate
        .replace(/\s+/g, '')
        .match(/.{1,64}/g)
        ?.join('\n');
    await adminClient.uploadIdpSamlCertificate(
        new File([`-----BEGIN CERTIFICATE-----\n${pemBody}\n-----END CERTIFICATE-----\n`], 'saml-idp.crt'),
    );

    const restore = await patchConfigWithRestore(adminClient, {
        SamlSettings: {
            Enable: true,
            EnableSyncWithLdap: false,
            EnableSyncWithLdapIncludeAuth: false,
            Verify: true,
            Encrypt: false,
            SignRequest: false,
            IdpURL: `${OKTA_BASE_URL}/app/${OKTA_MM_APP_NAME}/${OKTA_MM_ENTITY_ID}/sso/saml`,
            IdpDescriptorURL: `http://www.okta.com/${OKTA_MM_ENTITY_ID}`,
            IdpMetadataURL: idpMetadataUrl,
            ServiceProviderIdentifier: `${testConfig.baseURL}/login/sso/saml`,
            AssertionConsumerServiceURL: `${testConfig.baseURL}/login/sso/saml`,
            IdAttribute: '',
            GuestAttribute: '',
            EnableAdminAttribute: false,
            AdminAttribute: '',
            FirstNameAttribute: '',
            LastNameAttribute: '',
            EmailAttribute: 'Email',
            UsernameAttribute: 'Username',
            LoginButtonText: 'SAML',
            ...samlOverrides,
        },
        GuestAccountsSettings: {Enable: true},
    });

    return {adminClient, okta: new OktaApi(config!), restore};
}

/** Completes the Okta hosted sign-in form. */
async function submitOktaSignIn(page: Page, user: OktaUser) {
    await expect(page.getByText('Powered by')).toBeVisible();
    await page.locator('#okta-signin-username').fill(user.email);
    await page.locator('#okta-signin-password').fill(user.password);
    await page.locator('#okta-signin-submit').click();
}

/**
 * Signs the user in through the SAML button on the page currently shown (login or team invite page),
 * clearing the user's Okta session first so the Okta sign-in form is shown.
 */
export async function signInWithOkta(page: Page, okta: OktaApi, user: OktaUser) {
    const oktaUserId = await okta.getOrCreateUser(user);
    await okta.deleteSession(oktaUserId);
    await page.context().clearCookies();

    await page.locator('#saml').click();
    await submitOktaSignIn(page, user);
    await expect(page).toHaveURL((url) => url.href.startsWith(testConfig.baseURL), {timeout: 60_000});

    return oktaUserId;
}

/** Ends the user's Okta session so a later test does not inherit it. */
export async function endOktaSession(okta: OktaApi, user: OktaUser) {
    await okta.deleteSession(await okta.getOrCreateUser(user));
}
