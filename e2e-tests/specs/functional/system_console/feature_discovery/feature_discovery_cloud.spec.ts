// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';

import {expect, test} from '@mattermost/playwright-lib';
import type {PlaywrightExtended} from '@mattermost/playwright-lib';

import {
    enterprisePaidFeatures,
    mockPreviousTrial,
    openFeatureDiscovery,
    professionalPaidFeatures,
} from './feature_discovery_helpers';

async function openConsoleOnCloud(pw: PlaywrightExtended) {
    await pw.skipIfNotCloud();

    const {adminUser} = await pw.initSetup();
    const {page} = await pw.testBrowser.login(adminUser);

    // # Mock the cloud subscription and that no trial has been used before
    await page.route('**/api/v4/cloud/subscription', (route) =>
        route.fulfill({
            status: 200,
            json: {id: 'sub_test1', product_id: 'prod_1', is_free_trial: 'false', trial_end_at: 1},
        }),
    );
    await mockPreviousTrial(page, false);

    // # Open the System Console
    await page.goto('/admin_console');

    return page;
}

async function expectContactSalesOnly(page: Page) {
    const primary = page.getByTestId('featureDiscovery_primaryCallToAction');

    // * Verify the primary action is Contact sales, with Learn more as the secondary action
    await expect(primary).toHaveText('Contact sales');
    await expect(page.getByTestId('featureDiscovery_secondaryCallToAction')).toHaveText('Learn more');

    // * Verify there is no Start trial or Upgrade action
    await expect(page.locator('#start_trial_btn')).toHaveCount(0);
    await expect(page.getByRole('button', {name: /Start trial|Upgrade now/})).toHaveCount(0);
}

test.describe('Feature discovery cloud', () => {
    /**
     * @objective Verify feature discovery offers Contact sales instead of a trial when no trial has ever been done before
     */
    test(
        'MM-T5120 Cloud | feature discovery shows contact sales instead of a trial when no trial has ever been done before',
        {tag: '@system_console'},
        async ({pw}) => {
            const page = await openConsoleOnCloud(pw);

            // # Visit each feature discovery page
            for (const feature of [...professionalPaidFeatures, ...enterprisePaidFeatures]) {
                await openFeatureDiscovery(page, feature);

                // * Verify Contact sales replaces the Start trial action
                await expectContactSalesOnly(page);
            }
        },
    );

    /**
     * @objective Verify feature discovery for professional features shows Contact sales rather than an upgrade option
     */
    test(
        'MM-T5121 Cloud | feature discovery for professional features shows contact sales',
        {tag: '@system_console'},
        async ({pw}) => {
            const page = await openConsoleOnCloud(pw);

            // # Visit each professional feature discovery page
            for (const feature of professionalPaidFeatures) {
                await openFeatureDiscovery(page, feature);

                // * Verify the primary action is Contact sales and no upgrade option is offered
                await expectContactSalesOnly(page);
            }
        },
    );

    /**
     * @objective Verify feature discovery for enterprise features shows an option to contact sales
     */
    test(
        'MM-T5122 Cloud | feature discovery for enterprise features shows option to contact sales',
        {tag: '@system_console'},
        async ({pw}) => {
            const page = await openConsoleOnCloud(pw);

            // # Visit each enterprise feature discovery page
            for (const feature of enterprisePaidFeatures) {
                await openFeatureDiscovery(page, feature);

                // * Verify the primary action is Contact sales
                await expect(page.getByTestId('featureDiscovery_primaryCallToAction')).toHaveText('Contact sales');
            }
        },
    );
});
