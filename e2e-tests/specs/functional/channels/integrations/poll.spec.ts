// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';

import {expect, installAndEnablePlugin, test} from '@mattermost/playwright-lib';
import type {PlaywrightExtended} from '@mattermost/playwright-lib';

const matterpollPluginId = 'com.github.matterpoll.matterpoll';
const matterpollPluginUrl =
    'https://github.com/matterpoll/matterpoll/releases/download/v1.8.0/com.github.matterpoll.matterpoll-1.8.0.tar.gz';

const tags = ['@integrations', '@plugin'];

async function setup(pw: PlaywrightExtended) {
    const {adminClient, team, user} = await pw.initSetup();
    const otherUser = await pw.createNewUserProfile(adminClient);
    await adminClient.addToTeam(team.id, otherUser.id);

    // # Enable plugins and install the matterpoll plugin
    await adminClient.patchConfig({PluginSettings: {Enable: true}});
    await installAndEnablePlugin(adminClient, matterpollPluginUrl, matterpollPluginId);

    return {team, user, otherUser};
}

function pollPost(page: Page, text: string | RegExp) {
    return page
        .getByTestId('postView')
        .filter({has: page.getByLabel('matterpoll')})
        .filter({hasText: text})
        .first();
}

/**
 * @objective Verify the full /poll lifecycle: create, vote, change vote, reply poll in RHS, vote by another user and end the poll.
 */
test('MM-T576_1 /poll', {tag: tags}, async ({pw}) => {
    const {team, user, otherUser} = await setup(pw);
    const question = 'Do you like https://mattermost.com?';

    const {channelsPage, page} = await pw.testBrowser.login(user);
    await channelsPage.goto(team.name, 'off-topic');
    await channelsPage.toBeVisible();

    // # Post a poll with a link in the question
    await channelsPage.postMessage(`/poll "${question}"`);
    const poll = pollPost(page, 'Do you like');

    // * The poll displays and the URL renders as a live link
    await expect(poll.getByLabel('matterpoll')).toBeVisible();
    await expect(poll.getByRole('link', {name: 'https://mattermost.com'})).toHaveAttribute(
        'href',
        'https://mattermost.com',
    );

    // # Vote "Yes"
    await poll.getByText('Yes', {exact: true}).click();

    // * An ephemeral message confirms the vote
    await expect(page.getByText('Your vote has been counted.')).toBeVisible();

    // # Change the vote to "No"
    await poll.getByText('No', {exact: true}).click();

    // * An ephemeral message confirms the vote was updated
    await expect(page.getByText('Your vote has been updated')).toBeVisible();

    // # Post a message and reply to it from the RHS with /poll reply
    await channelsPage.postMessage(`message ${pw.random.id()}`);
    const lastPost = await channelsPage.getLastPost();
    await lastPost.reply();
    await channelsPage.sidebarRight.postMessage('/poll reply');

    // * A poll displays in the RHS
    await expect(channelsPage.sidebarRight.container.getByLabel('matterpoll')).toBeVisible();

    // # Another user votes "No"
    const other = await pw.testBrowser.login(otherUser);
    await other.channelsPage.goto(team.name, 'off-topic');
    await other.channelsPage.toBeVisible();
    await pollPost(other.page, 'Do you like').getByText('No', {exact: true}).click();
    await expect(other.page.getByText('Your vote has been counted.')).toBeVisible();

    // # The creator ends the poll
    await page.reload();
    await pollPost(page, 'Do you like').getByText('End Poll').click();
    await page.getByRole('button', {name: 'End', exact: true}).click();

    // * The "ended" message is posted and the original poll shows who created it
    await expect(page.getByText(`The poll ${question} has ended`)).toBeVisible();
    const original = pollPost(page, 'This poll has ended');
    await expect(original).toBeVisible();
    await expect(original).toContainText(user.nickname);
});

/**
 * @objective Verify voting on a poll increases the total vote count and the voter gets a confirmation.
 */
test('MM-T576_2 /poll', {tag: tags}, async ({pw}) => {
    const {team, user} = await setup(pw);
    const {channelsPage, page} = await pw.testBrowser.login(user);
    await channelsPage.goto(team.name, 'off-topic');
    await channelsPage.toBeVisible();

    // # Post a poll with custom answers
    await channelsPage.postMessage('/poll "Q" "A1" "A2"');
    const poll = pollPost(page, 'Total votes');
    await expect(poll).toContainText('Total votes: 0');

    // # Click an answer option
    await poll.getByText('A1', {exact: true}).click();

    // * The vote count goes up and the voter is told their vote was counted
    await expect(poll).toContainText('Total votes: 1');
    await expect(page.getByText('Your vote has been counted.')).toBeVisible();
});

/**
 * @objective Verify ending a poll posts a message with a link back to the poll, which lists the voters.
 */
test('MM-T576_3 /poll', {tag: tags}, async ({pw}) => {
    const {team, user, otherUser} = await setup(pw);
    const question = 'Do you like https://mattermost.com?';
    const {channelsPage, page} = await pw.testBrowser.login(user);
    await channelsPage.goto(team.name, 'off-topic');
    await channelsPage.toBeVisible();

    // # Post a poll and vote
    await channelsPage.postMessage(`/poll "${question}"`);
    await pollPost(page, 'Do you like').getByText('Yes', {exact: true}).click();
    await expect(page.getByText('Your vote has been counted.')).toBeVisible();

    // # Another user votes
    const other = await pw.testBrowser.login(otherUser);
    await other.channelsPage.goto(team.name, 'off-topic');
    await other.channelsPage.toBeVisible();
    await pollPost(other.page, 'Do you like').getByText('Yes', {exact: true}).click();
    await expect(other.page.getByText('Your vote has been counted.')).toBeVisible();

    // # The creator ends the poll
    await page.reload();
    await pollPost(page, 'Do you like').getByText('End Poll').click();
    await page.getByRole('button', {name: 'End', exact: true}).click();

    // * A message announces the poll ended, with a "here" link
    const ended = page
        .getByTestId('postView')
        .filter({
            hasText: `The poll ${question} has ended and the original post has been updated. You can jump to it by pressing here.`,
        })
        .last();
    await expect(ended).toBeVisible();

    // # Click the "here" link
    await ended.getByRole('link', {name: 'here'}).click();

    // * The poll post is highlighted and lists the voters
    const original = pollPost(page, 'This poll has ended');
    await expect(original).toHaveClass(/post--highlight/);
    await expect(original.getByText(`@${user.username}`)).toBeVisible();
    await expect(original.getByText(`@${otherUser.username}`)).toBeVisible();
});

/**
 * @objective Verify emoji names in a poll question and answers render as emoji.
 */
test('MM-T576_4 /poll', {tag: tags}, async ({pw}) => {
    const {team, user} = await setup(pw);
    const {channelsPage, page} = await pw.testBrowser.login(user);
    await channelsPage.goto(team.name, 'off-topic');
    await channelsPage.toBeVisible();

    // # Post a poll using emoji names
    await channelsPage.postMessage('/poll  ":pizza:" ":thumbsup:" ":thumbsdown:"');
    const poll = pollPost(page, 'Total votes');

    // * The question shows the pizza emoji instead of the word
    await expect(poll.locator('h1 > span[data-emoticon="pizza"]')).toBeVisible();
    await expect(poll.getByText('pizza', {exact: true})).toHaveCount(0);

    // * The answers show emoji instead of words
    await expect(poll.locator('button > span[data-emoticon="thumbsup"]')).toBeVisible();
    await expect(poll.locator('button > span[data-emoticon="thumbsdown"]')).toBeVisible();
    await expect(poll.getByText('thumbsup', {exact: true})).toHaveCount(0);
    await expect(poll.getByText('thumbsdown', {exact: true})).toHaveCount(0);
});
