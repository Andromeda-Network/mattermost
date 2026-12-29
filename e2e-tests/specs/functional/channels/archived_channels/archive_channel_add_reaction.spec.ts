// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';

/**
 * @objective Verify that reactions on a post in an archived channel can no longer be added to or incremented,
 * in both the center channel and the RHS thread.
 */
test('MM-T1720 Cannot add reactions to existing reactions', {tag: '@channels'}, async ({pw}) => {
    const {adminClient, team, user} = await pw.initSetup();
    const channel = await adminClient.createPublicChannel(team.id, `Archive React ${pw.random.id()}`);
    await adminClient.addToChannel(user.id, channel.id);

    const {channelsPage} = await pw.testBrowser.login(user);
    await channelsPage.goto(team.name, channel.name);
    await channelsPage.toBeVisible();

    // # Post a message in the channel
    await channelsPage.postMessage('Test add reaction in archive channels');
    const post = await channelsPage.getLastPost();
    const postId = await post.getId();

    // # Add a reaction through the emoji picker
    await post.openReactionPicker();
    await channelsPage.reactionEmojiPicker.searchEmoji('slightly_frowning_face');
    await channelsPage.reactionEmojiPicker.clickEmoji('slightly_frowning_face');

    // * Verify the reaction was added with a count of 1 and the add reaction button is present
    await post.toHaveReaction('slightly frowning face', 1);
    await expect(post.addReactionButton).toBeVisible();

    // # Archive the channel
    await channelsPage.archiveChannel();

    // * Verify there is no add reaction button anymore
    await expect(post.addReactionButton).not.toBeVisible();

    // # Click on the existing reaction
    const reaction = channelsPage.page.locator(`#postReaction-${postId}-slightly_frowning_face`).first();
    await reaction.click({force: true});

    // * Verify the reaction count did not increment
    await post.toHaveReaction('slightly frowning face', 1);

    // # Open the RHS thread of the post
    await post.reply();
    await channelsPage.sidebarRight.toBeVisible();
    const rhsPost = await channelsPage.sidebarRight.getPostById(postId);

    // * Verify there is no add reaction button in the RHS
    await expect(rhsPost.addReactionButton).not.toBeVisible();

    // # Click on the existing reaction in the RHS
    await rhsPost.container.locator(`#postReaction-${postId}-slightly_frowning_face`).click({force: true});

    // * Verify the reaction count did not increment
    await rhsPost.toHaveReaction('slightly frowning face', 1);
});
