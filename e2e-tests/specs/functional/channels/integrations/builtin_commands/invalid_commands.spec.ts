// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Locator} from '@playwright/test';

import {expect, test} from '@mattermost/playwright-lib';

import {gotoChannelAs} from './helpers';

const incorrectCommand1 = 'notacommand-1';
const incorrectCommand2 = 'notacommand-2';
const incorrectCommand3 = 'notacommand-3';

async function expectNonCommandError(scope: Locator, command: string) {
    await expect(scope.getByText(`Command with a trigger of '/${command}' not found.`)).toBeVisible();
    await expect(scope.getByText('Click here to send as a message.')).toBeVisible();
}

async function expectNoNonCommandError(scope: Locator, command: string) {
    await expect(scope.getByText(`Command with a trigger of '/${command}' not found.`)).toHaveCount(0);
    await expect(scope.getByText('Click here to send as a message.')).toHaveCount(0);
}

/**
 * @objective Verify a message starting with a slash that is not a command shows an error and can be sent as plain
 * text.
 */
test('MM-T667 - Start message with slash and non-command', {tag: '@integrations'}, async ({pw}) => {
    const {team, user} = await pw.initSetup();
    const {channelsPage} = await gotoChannelAs(pw, user, team.name, 'off-topic');
    const center = channelsPage.centerView.container;
    const input = channelsPage.centerView.postCreate.input;

    // # Type an incorrect slash command and press enter
    await input.fill(`/${incorrectCommand1} `);
    await input.press('Enter');

    // * The error is displayed and the center textbox keeps focus
    await expectNonCommandError(center, incorrectCommand1);
    await expect(input).toBeFocused();

    // # Backspace in the center textbox
    await input.press('Backspace');

    // * The error disappears
    await expectNoNonCommandError(center, incorrectCommand1);

    // # Type another incorrect slash command
    await input.fill(`/${incorrectCommand2} `);
    await input.press('Enter');

    // * The error is displayed again
    await expectNonCommandError(center, incorrectCommand2);

    // # Click the link to post the command as plain text
    await center.getByText('Click here to send as a message.').click();

    // * The command is posted as plain text
    let lastPost = await channelsPage.getLastPost();
    await expect(lastPost.container.getByText(`/${incorrectCommand2}`)).toBeVisible();

    // # Post another incorrect command with a second enter press
    await input.fill(`/${incorrectCommand3} `);
    await input.press('Enter');
    await expectNonCommandError(center, incorrectCommand3);
    await input.press('Enter');

    // * The command is posted as plain text
    lastPost = await channelsPage.getLastPost();
    await expect(lastPost.container.getByText(`/${incorrectCommand3}`)).toBeVisible();
});

/**
 * @objective Verify a reply starting with a slash that is not a command shows an error in the RHS and can be sent
 * as plain text.
 */
test('MM-T668 Start reply with slash and non-command', {tag: '@integrations'}, async ({pw}) => {
    const {team, user} = await pw.initSetup();
    const {channelsPage} = await gotoChannelAs(pw, user, team.name, 'off-topic');
    const rhs = channelsPage.sidebarRight;
    const replyInput = rhs.postCreate.input;

    // # Post a message and reply to it in the RHS
    await channelsPage.centerView.postMessage(`root ${pw.random.id()}`);
    const rootPost = await channelsPage.getLastPost();
    await rootPost.reply();
    await rhs.toBeVisible();
    await rhs.postMessage(`reply ${pw.random.id()}`);

    // # Type an incorrect slash command in the RHS and press enter
    await replyInput.fill(`/${incorrectCommand1} `);
    await replyInput.press('Enter');

    // * The error is displayed in the RHS and the RHS textbox keeps focus
    await expectNonCommandError(rhs.container, incorrectCommand1);
    await expect(replyInput).toBeFocused();
    await expect(channelsPage.centerView.postCreate.input).not.toBeFocused();

    // # Backspace in the RHS textbox
    await replyInput.press('Backspace');

    // * The error disappears
    await expectNoNonCommandError(rhs.container, incorrectCommand1);

    // # Type another incorrect command, press enter, then press enter again
    await replyInput.fill(`/${incorrectCommand2} `);
    await replyInput.press('Enter');
    await expectNonCommandError(rhs.container, incorrectCommand2);
    await replyInput.press('Enter');

    // * The command is posted as plain text
    let lastReply = await rhs.getLastPost();
    await expect(lastReply.container.getByText(`/${incorrectCommand2}`)).toBeVisible();

    // # Type a third incorrect command and click the link to send it as a message
    await replyInput.fill(`/${incorrectCommand3} `);
    await replyInput.press('Enter');
    await expectNonCommandError(rhs.container, incorrectCommand3);
    await rhs.container.getByText('Click here to send as a message.').click();

    // * The command is posted as plain text
    lastReply = await rhs.getLastPost();
    await expect(lastReply.container.getByText(`/${incorrectCommand3}`)).toBeVisible();

    // # Close the RHS
    await rhs.close();
});
