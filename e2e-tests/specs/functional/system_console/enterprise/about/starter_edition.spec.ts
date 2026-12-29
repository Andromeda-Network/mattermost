// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';

/**
 * @objective Verify the Starter edition License page shows a View plans button that opens the pricing page in a new tab.
 */
test('MM-T5132 License page shows View plans button', {tag: ['@system_console', '@license_removal']}, async ({pw}) => {
    const {adminUser} = await pw.initSetup();
    await pw.skipIfCloud();

    // # Remove the license so the server runs as Starter (skips the test when it cannot be restored)
    await pw.removeLicense();

    try {
        // # Open Edition and License
        const {page} = await pw.testBrowser.login(adminUser);
        await page.goto('/admin_console/about/license');

        // * Verify the View plans button exists
        const viewPlans = page.locator('.StarterLeftPanel #starter_edition_view_plans');
        await expect(viewPlans).toContainText('View plans');

        // # Click View plans
        const [pricingPage] = await Promise.all([page.context().waitForEvent('page'), viewPlans.click()]);

        // * Verify the pricing page opens in a new tab
        expect(pricingPage.url()).toContain('pricing');
        await pricingPage.close();
    } finally {
        // # Restore the license from MM_LICENSE so later specs that need a license are unaffected
        await pw.restoreLicense();
    }
});
