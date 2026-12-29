// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';
import type {PlaywrightExtended} from '@mattermost/playwright-lib';

const count = 5;

async function setup(pw: PlaywrightExtended) {
    const {adminClient, team, user} = await pw.initSetup();
    const channel = await adminClient.createChannel(
        pw.random.channel({teamId: team.id, name: 'test-channel', displayName: 'Test Channel', unique: true}),
    );
    await adminClient.addToChannel(user.id, channel.id);
    const otherUser = await pw.createNewUserProfile(adminClient, {prefix: 'other'});
    await adminClient.addToTeam(team.id, otherUser.id);
    await adminClient.addToChannel(otherUser.id, channel.id);
    const {client: otherClient} = await pw.makeClient(otherUser, {useCache: false});

    const {channelsPage, page} = await pw.testBrowser.login(user);
    await channelsPage.goto(team.name, channel.name);
    await channelsPage.toBeVisible();

    return {channel, channelsPage, otherClient, otherUser, page, user};
}

test.describe('Keyboard usability across different regions in the app', () => {
    /**
     * @objective Verify search results can be navigated with the keyboard: tabs via arrow keys, team selector, and results via up/down arrows.
     */
    test('MM-T1513_2 Verify Keyboard support in Search Results', {tag: ['@accessibility', '@search']}, async ({pw}) => {
        const {channel, channelsPage, otherClient, otherUser, page} = await setup(pw);

        // # Post a few messages from both users
        for (let index = 0; index < count; index++) {
            await channelsPage.postMessage(`hello from current user: ${pw.random.id()}`);
            await otherClient.createPost({
                channel_id: channel.id,
                message: `hello from ${otherUser.username}: ${pw.random.id()}`,
            });
        }

        // # Search for a term
        await channelsPage.searchFor('hello');
        const results = channelsPage.searchResultsPanel.container;
        const items = results.locator('.files-or-messages-panel').locator('.search-item__container');
        await expect(items).not.toHaveCount(0);

        // # Move the focus to the messages and files tabs
        await results.locator('button.sidebar--right__expand').focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');

        // * The tabs can be switched with the left and right arrow keys
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#filesTab')).toHaveClass(/a11y--active/);
        await expect(page.locator('#filesTab')).toHaveClass(/a11y--focused/);

        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#messagesTab')).toHaveClass(/a11y--active/);
        await expect(page.locator('#messagesTab')).toHaveClass(/a11y--focused/);

        // # Move the focus to the team selector
        await page.keyboard.press('Tab');

        // * The team selector menu button is focused
        const teamSelector = page.locator('#searchTeamsSelectorMenuButton');
        await expect(teamSelector).toHaveClass(/a11y--active/);
        await expect(teamSelector).toHaveClass(/a11y--focused/);

        // # Move the focus to the search results items
        await page.keyboard.press('Tab');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowUp');

        // * The results are highlighted sequentially with the down arrow
        for (let index = 0; index < count; index++) {
            const post = items.nth(index).locator('.post');
            await expect(post).toHaveClass(/a11y--active/);
            await expect(post).toHaveClass(/a11y--focused/);
            await page.keyboard.press('ArrowDown');
        }

        // * The results are highlighted sequentially with the up arrow
        for (let index = count; index > 0; index--) {
            const post = items.nth(index).locator('.post');
            await expect(post).toHaveClass(/a11y--active/);
            await expect(post).toHaveClass(/a11y--focused/);
            await page.keyboard.press('ArrowUp');
        }
    });

    /**
     * @objective Verify posts in the RHS can be navigated with the up and down arrow keys, with the highlight order reversed.
     */
    test('MM-T1513_1 Verify Keyboard support in RHS', {tag: ['@accessibility', '@rhs']}, async ({pw}) => {
        const {channel, channelsPage, otherClient, otherUser, page, user} = await setup(pw);

        // # Post a message and open it in the RHS
        await channelsPage.postMessage(`hello from ${user.username}: ${pw.random.id()}`);
        const rootPost = await channelsPage.getLastPost();
        const postId = await rootPost.getId();
        await rootPost.hover();
        await rootPost.postMenu.reply();
        const rhs = channelsPage.sidebarRight;
        await rhs.toBeVisible();

        // # Post a few replies from both users
        for (let index = 0; index < count; index++) {
            await rhs.postMessage(`A reply ${pw.random.id()}`);
            await otherClient.createPost({
                channel_id: channel.id,
                message: `reply from ${otherUser.username}: ${pw.random.id()}`,
                root_id: postId,
            });
        }

        // * The highlight order is reversed in the RHS
        const content = page.locator('#rhsContainer .post-right__content');
        await expect(content).toHaveAttribute('data-a11y-order-reversed', 'true');
        await expect(content).toHaveAttribute('data-a11y-focus-child', 'true');

        // # Move the focus to the last post
        const total = count * 2 + 1;
        const posts = page.locator('#rhsContainer .post-right-comments-container .post');
        await expect(posts).toHaveCount(total);
        await rhs.container.locator('#reply_textbox').focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowDown');

        // * Posts are highlighted sequentially with the up arrow
        let row = total - 1;
        for (let index = count; index > 0; index--) {
            await expect(posts.nth(row)).toHaveClass(/a11y--active/);
            await expect(posts.nth(row)).toHaveClass(/a11y--focused/);
            await page.keyboard.press('ArrowUp');
            row--;
        }

        // * Posts are highlighted sequentially with the down arrow
        for (let index = count; index > 0; index--) {
            await expect(posts.nth(row)).toHaveClass(/a11y--active/);
            await expect(posts.nth(row)).toHaveClass(/a11y--focused/);
            await page.keyboard.press('ArrowDown');
            row++;
        }
    });

    /**
     * @objective Verify landmark regions use role=application so screen readers do not switch to virtual cursor mode.
     */
    test(
        'MM-T1499 Verify Screen reader should not switch to virtual cursor mode',
        {tag: ['@accessibility', '@screen_reader']},
        async ({pw}) => {
            const {channelsPage, page} = await setup(pw);
            await channelsPage.postMessage('hello');

            // # Open the RHS
            const lastPost = await channelsPage.getLastPost();
            await lastPost.hover();
            await lastPost.postMenu.reply();
            await channelsPage.sidebarRight.toBeVisible();

            // * Regions use role=application
            for (const region of ['#sidebar-left', '#rhsContainer .post-right__content', '#advancedTextEditorCell']) {
                await expect(page.locator(region).first()).toHaveAttribute('role', 'application');
            }
            await expect(page.locator('.search__form')).toHaveAttribute('role', 'search');
        },
    );
});
