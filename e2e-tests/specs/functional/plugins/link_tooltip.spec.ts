// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';

/**
 * @objective Verify the demo plugin's custom link tooltip appears when a link in a post is focused.
 */
test('MM-T3422 Link tooltips fade in and out with an animation', {tag: ['@channels', '@plugins']}, async ({pw}) => {
    const {adminClient, team, user} = await pw.initSetup();
    await pw.ensureDemoPlugin();

    // # Enable the settings the demo plugin needs, restoring them afterwards
    const config = await adminClient.getConfig();
    const restore = {
        ServiceSettings: {EnableGifPicker: config.ServiceSettings.EnableGifPicker},
        FileSettings: {EnablePublicLink: config.FileSettings.EnablePublicLink},
        PluginSettings: {Enable: config.PluginSettings.Enable},
    };
    await adminClient.patchConfig({
        PluginSettings: {Enable: true},
        ServiceSettings: {EnableGifPicker: true},
        FileSettings: {EnablePublicLink: true},
    });

    try {
        // # Open a channel and post a link
        const {channelsPage} = await pw.testBrowser.login(user);
        await channelsPage.goto(team.name, 'town-square');
        await channelsPage.toBeVisible();
        const url = 'www.test.com';
        await channelsPage.postMessage(url);
        const lastPost = await channelsPage.getLastPost();
        await expect(lastPost.container).toContainText(url);

        // # Focus the plugin link
        await lastPost.container.getByText(url).focus();

        // * The custom tooltip has appeared
        await expect(channelsPage.page.getByText('This is a custom tooltip from the Demo Plugin')).toBeVisible();

        // # Close the tooltip
        await channelsPage.page.keyboard.press('Escape');
    } finally {
        await adminClient.patchConfig(restore);
    }
});
