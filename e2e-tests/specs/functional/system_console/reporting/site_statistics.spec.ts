// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';

import {expect, test} from '@mattermost/playwright-lib';

const STATISTICS_URL = '/admin_console/reporting/system_analytics';

async function readCount(page: Page, testId: string): Promise<number> {
    const text = (await page.getByTestId(testId).textContent()) ?? '';
    return Number.parseInt(text.replace(/[^\d]/g, ''), 10);
}

/**
 * @objective Verify deactivating an active user decrements the Total, Daily and Monthly Active Users counts
 */
test(
    'MM-T903 Site Statistics > Deactivating a user decrements the Daily and Monthly Active Users counts',
    {tag: ['@system_console', '@not_cloud']},
    async ({pw}) => {
        const {adminClient, adminUser, user, team} = await pw.initSetup();

        // # Post a message as the test user to make them a daily/monthly active user
        const {channelsPage} = await pw.testBrowser.login(user);
        await channelsPage.goto(team.name, 'off-topic');
        await channelsPage.toBeVisible();
        await channelsPage.postMessage('New Daily Message');

        // # Open the System Statistics page as an admin
        const {systemConsolePage} = await pw.testBrowser.login(adminUser);
        const page = systemConsolePage.page;
        await page.goto(STATISTICS_URL);
        await expect(page.getByTestId('totalActiveUsers')).toHaveText(/\d/);
        await expect(page.getByTestId('dailyActiveUsers')).toHaveText(/\d/);
        await expect(page.getByTestId('monthlyActiveUsers')).toHaveText(/\d/);

        // # Read the initial counts
        const total = await readCount(page, 'totalActiveUsers');
        const daily = await readCount(page, 'dailyActiveUsers');
        const monthly = await readCount(page, 'monthlyActiveUsers');

        // # Deactivate the user and reload the page
        await adminClient.updateUserActive(user.id, false);
        await page.reload();

        // * Verify each count decreased by one
        await expect.poll(() => readCount(page, 'totalActiveUsers')).toBe(total - 1);
        await expect.poll(() => readCount(page, 'dailyActiveUsers')).toBe(daily - 1);
        await expect.poll(() => readCount(page, 'monthlyActiveUsers')).toBe(monthly - 1);
    },
);

/**
 * @objective Verify Site Statistics on Team Edition shows the expected statistic cards with positive values
 */
test(
    'MM-T3804 Site Statistics displays expected content categories',
    {tag: ['@system_console', '@te_only']},
    async ({pw}) => {
        await pw.skipIfLicensed();
        const {adminUser} = await pw.initSetup();

        // # Visit the site statistics page
        const {systemConsolePage} = await pw.testBrowser.login(adminUser);
        const page = systemConsolePage.page;
        await page.goto(STATISTICS_URL);

        // * Verify the header has loaded
        await expect(systemConsolePage.header.title).toContainText('System Statistics');

        // * Verify each statistic is shown with the expected title and a positive value
        const stats: Array<[string, string]> = [
            ['totalActiveUsers', 'Total Active Users'],
            ['totalTeams', 'Total Teams'],
            ['totalChannels', 'Total Channels'],
            ['totalPosts', 'Total Posts'],
            ['dailyActiveUsers', 'Daily Active Users'],
            ['monthlyActiveUsers', 'Monthly Active Users'],
        ];
        for (const [id, title] of stats) {
            await expect(page.getByTestId(`${id}Title`)).toContainText(title);
            await expect
                .poll(() => readCount(page, id), {message: `${title} should be greater than 0`})
                .toBeGreaterThan(0);
        }
    },
);
