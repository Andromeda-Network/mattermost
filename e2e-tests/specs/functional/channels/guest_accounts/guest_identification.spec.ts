// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, generateTotp, getRecentEmail, SignupPage, test} from '@mattermost/playwright-lib';

import {addChannel, addInvitee, openInviteModal, useGuestConfig, verifyGuestInvitationEmail} from './guest_helpers';

const setGuestConfig = useGuestConfig();

/**
 * @objective Verify a guest invited by email is forced to set up MFA while creating their account when MFA is enabled and enforced for guests.
 *
 * @precondition
 * A licensed server with an SMTP server (Inbucket) to read the invitation email from.
 */
test('MM-T1390 Enforce Guest MFA when MFA is enabled and enforced', {tag: '@guest_account'}, async ({pw}) => {
    await pw.ensureLicense();
    await pw.skipIfNoLicense();

    const {adminClient, adminUser, team} = await pw.initSetup();
    const channel = await adminClient.createChannel(
        pw.random.channel({teamId: team.id, name: 'guest-mfa', displayName: 'Guest MFA', type: 'O', unique: true}),
    );

    // # Enable MFA and enforce it for guest accounts (restored after the test)
    await setGuestConfig(adminClient, {enable: true, emailInvitations: true, enforceMfa: true});
    await adminClient.patchConfig({ServiceSettings: {EnableMultifactorAuthentication: true}});

    const username = `g${pw.random.id()}`;
    const email = `${username}@sample.mattermost.com`;

    // # As the sysadmin, invite a guest by email to a channel
    const {channelsPage} = await pw.testBrowser.login(adminUser!);
    await channelsPage.goto(team.name, 'town-square');
    await channelsPage.toBeVisible();
    const modal = await openInviteModal(channelsPage);
    await addInvitee(modal, email, 1, `Invite ${email} as a guest`);
    await addChannel(modal, channel.name);
    await modal.getByTestId('inviteButton').click();
    await modal.getByTestId('confirm-done').click();

    // # Open the join link of the invitation email in a new, logged out browser context
    const invitation = await getRecentEmail(email);
    const invitationLink = verifyGuestInvitationEmail(invitation, {inviter: adminUser!.username, team});
    const {page} = await pw.testBrowser.newPage();
    await page.goto(invitationLink);

    // # Create an account with email and password
    const signupPage = new SignupPage(page);
    await signupPage.usernameInput.fill(username);
    await signupPage.passwordInput.fill(pw.newTestPassword());
    await signupPage.createAccountButton.click();

    // * The guest is forced to configure MFA while creating the account
    await expect(page).toHaveURL(/mfa\/setup/);
    const secretText = await page.getByText(/^Secret: /).textContent();
    const secret = secretText!.replace('Secret:', '').trim();

    // # Complete the MFA setup
    await page.getByPlaceholder('MFA Code').fill(generateTotp(secret));
    await page.getByRole('button', {name: 'Save'}).click();
    await page.getByRole('button', {name: 'Okay'}).click();

    // * The guest lands in the app
    await expect(page.locator('#SidebarContainer')).toBeVisible();
});
