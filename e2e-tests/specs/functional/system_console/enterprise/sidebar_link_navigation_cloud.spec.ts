// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, patchConfigWithRestore, test} from '@mattermost/playwright-lib';

import {adminConsoleNavigation, urlPattern, verifyCanNavigate, verifyCannotNavigate} from './admin_console_navigation';

const SERVER_TYPE = 'cloud_enterprise';
const SUBSCRIPTION_URL = '/admin_console/billing/subscription';

test.describe('System Console - Cloud', () => {
    /**
     * @objective Verify each System Console sidebar link navigates to its page on a Cloud Enterprise server with
     * RestrictSystemAdmin on, and links not available there are hidden and redirect to Subscription.
     */
    adminConsoleNavigation.forEach((testCase, index) => {
        const canNavigate = testCase.type.includes(SERVER_TYPE);
        const title = `MM-T4264_${index + 1} ${canNavigate ? 'can' : 'cannot'} navigate to ${testCase.header}`;

        test(title, {tag: '@system_console'}, async ({pw}) => {
            const {adminUser, adminClient} = await pw.initSetup();
            await pw.skipIfNotCloud();

            const restore = await patchConfigWithRestore(adminClient, {
                ExperimentalSettings: {RestrictSystemAdmin: true},
            });

            try {
                // # Open the System Console and land on Subscription
                const {page} = await pw.testBrowser.login(adminUser);
                await page.goto('/admin_console');
                await expect(page).toHaveURL(urlPattern(SUBSCRIPTION_URL));
                await expect(page.getByTestId('admin-console-header')).toHaveText('Subscription');

                if (canNavigate) {
                    await verifyCanNavigate(page, testCase);
                } else {
                    await verifyCannotNavigate(page, testCase, SUBSCRIPTION_URL);
                }
            } finally {
                await restore();
            }
        });
    });
});
