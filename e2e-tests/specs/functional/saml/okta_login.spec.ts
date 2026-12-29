// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';
import type {PlaywrightExtended} from '@mattermost/playwright-lib';

import {endOktaSession, oktaUsers, setupOktaSuite, signInWithOkta} from './okta_helpers';
import type {OktaSuite, OktaUser} from './okta_helpers';

// The Okta tenant is described by environment variables, see okta_helpers.ts. Setup instructions live in
// mattermost/platform-private/config/saml-okta-setup.txt.
const tags = ['@saml', '@enterprise', '@okta'];

const guestNoChannels = 'Your guest account has no channels assigned. Please contact an administrator.';

/**
 * Signs the user in through Okta, checks the account Mattermost provisioned for the SAML attributes, then signs out.
 * Regular users and admins are added to the team so they land in a channel view; guests land on the
 * "no channels assigned" page.
 */
async function loginAndLogout(
    pw: PlaywrightExtended,
    suite: OktaSuite,
    user: OktaUser,
    expected: {guest: boolean; admin: boolean},
    teamId: string,
) {
    const {adminClient, okta} = suite;

    // # Log in through the SAML button and the Okta sign-in form
    await pw.hasSeenLandingPage();
    await pw.loginPage.goto();
    await pw.loginPage.toBeVisible();
    await signInWithOkta(pw.loginPage.page, okta, user);

    // * Verify the provisioned account has the expected roles
    const provisioned = await adminClient.getUserByEmail(user.email);
    expect(provisioned.auth_service).toBe('saml');
    expect(provisioned.roles.split(' ').includes('system_guest')).toBe(expected.guest);
    expect(provisioned.roles.split(' ').includes('system_admin')).toBe(expected.admin);

    if (expected.guest) {
        // * Verify a guest has no channels and can log out
        await expect(pw.loginPage.page.getByText(guestNoChannels)).toBeVisible();
        await pw.loginPage.page.getByText('Logout').click();
    } else {
        // # Add the user to a team and open it
        await adminClient.addToTeam(teamId, provisioned.id);
        const team = await adminClient.getTeam(teamId);
        await pw.channelsPage.goto(team.name);

        // * Verify the user reaches the channel view and can log out
        await pw.channelsPage.toBeVisible();
        await pw.channelsPage.logout();
    }

    // * Verify the login page is shown after logout
    await pw.loginPage.expectOnLoginPage();
    await endOktaSession(okta, user);
}

/** Logs a new and then an existing user in and out, with the given attribute provisioning. */
async function verifyNewAndExistingLogin(
    pw: PlaywrightExtended,
    user: OktaUser,
    samlOverrides: Parameters<typeof setupOktaSuite>[1],
    expected: {guest: boolean; admin: boolean},
) {
    const suite = await setupOktaSuite(pw, samlOverrides);
    try {
        const team = await pw.createNewTeam(suite.adminClient);

        // # Log in as a new user, then again as the existing user
        await loginAndLogout(pw, suite, user, expected, team.id);
        await loginAndLogout(pw, suite, user, expected, team.id);
    } finally {
        await suite.restore();
    }
}

test.describe('Okta SAML login flow', () => {
    /**
     * @objective Verify a new and an existing regular Okta user can log in and out through SAML.
     *
     * @precondition
     * A manually provisioned Okta tenant with the Mattermost SAML application (OKTA_* environment variables).
     */
    test('Saml login new and existing MM regular user', {tag: tags}, async ({pw}) => {
        await verifyNewAndExistingLogin(pw, oktaUsers.regular, {}, {guest: false, admin: false});
    });

    /**
     * @objective Verify a new and an existing Okta user matching GuestAttribute "UserType=Guest" is provisioned as a
     * guest.
     *
     * @precondition
     * A manually provisioned Okta tenant with the Mattermost SAML application (OKTA_* environment variables).
     */
    test('Saml login new and existing MM guest user(userType=Guest)', {tag: tags}, async ({pw}) => {
        await verifyNewAndExistingLogin(
            pw,
            oktaUsers.guestByType,
            {GuestAttribute: 'UserType=Guest'},
            {guest: true, admin: false},
        );
    });

    /**
     * @objective Verify a new and an existing Okta user matching GuestAttribute "IsGuest=true" is provisioned as a
     * guest.
     *
     * @precondition
     * A manually provisioned Okta tenant with the Mattermost SAML application (OKTA_* environment variables).
     */
    test('Saml login new and existing MM guest(isGuest=true)', {tag: tags}, async ({pw}) => {
        await verifyNewAndExistingLogin(
            pw,
            oktaUsers.guestByFlag,
            {GuestAttribute: 'IsGuest=true'},
            {guest: true, admin: false},
        );
    });

    /**
     * @objective Verify a new and an existing Okta user matching AdminAttribute "UserType=Admin" is provisioned as an
     * admin.
     *
     * @precondition
     * A manually provisioned Okta tenant with the Mattermost SAML application (OKTA_* environment variables).
     */
    test('Saml login new and existing MM admin(userType=Admin)', {tag: tags}, async ({pw}) => {
        await verifyNewAndExistingLogin(
            pw,
            oktaUsers.adminByType,
            {EnableAdminAttribute: true, AdminAttribute: 'UserType=Admin'},
            {guest: false, admin: true},
        );
    });

    /**
     * @objective Verify a new and an existing Okta user matching AdminAttribute "IsAdmin=true" is provisioned as an
     * admin.
     *
     * @precondition
     * A manually provisioned Okta tenant with the Mattermost SAML application (OKTA_* environment variables).
     */
    test('Saml login new and existing MM admin(isAdmin=true)', {tag: tags}, async ({pw}) => {
        await verifyNewAndExistingLogin(
            pw,
            oktaUsers.adminByFlag,
            {EnableAdminAttribute: true, AdminAttribute: 'IsAdmin=true'},
            {guest: false, admin: true},
        );
    });

    /**
     * @objective Verify an Okta guest invited through a team invite link can log in through SAML.
     *
     * @precondition
     * A manually provisioned Okta tenant with the Mattermost SAML application (OKTA_* environment variables).
     */
    test('Saml login invited Guest user to a team', {tag: tags}, async ({pw}) => {
        const suite = await setupOktaSuite(pw, {GuestAttribute: 'UserType=Guest'});
        try {
            const team = await pw.createNewTeam(suite.adminClient);

            // # Log in as a regular user who belongs to the team, then log out
            await loginAndLogout(pw, suite, oktaUsers.regular, {guest: false, admin: false}, team.id);

            // # Open the team invite link and log in as the Okta guest
            await pw.loginPage.page.goto(`/signup_user_complete/?id=${team.invite_id}`);
            await signInWithOkta(pw.loginPage.page, suite.okta, oktaUsers.guestByType);

            // * Verify the guest is provisioned as a guest without channels
            const guest = await suite.adminClient.getUserByEmail(oktaUsers.guestByType.email);
            expect(guest.roles.split(' ')).toContain('system_guest');
            await expect(pw.loginPage.page.getByText(guestNoChannels)).toBeVisible();
            await pw.loginPage.page.getByText('Logout').click();
            await endOktaSession(suite.okta, oktaUsers.guestByType);
        } finally {
            await suite.restore();
        }
    });
});
