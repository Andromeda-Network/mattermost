// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';

/**
 * @objective Verify the Site URL cannot be cleared from System Console > Environment > Web Server
 */
test(
    'MM-T3279 - Does not allow clearing site URL in System Console',
    {tag: ['@system_console', '@not_cloud']},
    async ({pw}) => {
        await pw.skipIfCloud();

        const {adminUser} = await pw.initSetup();
        const {page} = await pw.testBrowser.login(adminUser);

        // # Navigate to System Console > Environment > Web Server and note the site URL value
        await page.goto('/admin_console/environment/web_server');
        const siteUrlInput = page.getByTestId('ServiceSettings.SiteURLinput');
        await expect(siteUrlInput).toBeVisible();
        const originalSiteURL = await siteUrlInput.inputValue();

        // Servers that take the Site URL from MM_SERVICESETTINGS_SITEURL show the field read-only
        test.skip(
            await siteUrlInput.isDisabled(),
            'The Site URL is set by an environment variable and cannot be edited',
        );

        // # Clear the Site URL and save
        await siteUrlInput.clear();
        const saveButton = page.getByTestId('saveSetting');
        await saveButton.click();
        await expect(saveButton).toHaveText('Save');

        // * Verify the error message is shown
        await expect(page.getByTestId('errorMessage')).toContainText('Site URL cannot be cleared.');

        // # Reload the page
        await page.goto('/admin_console/environment/web_server');

        // * Verify the setting still has the original value
        await expect(page.getByTestId('ServiceSettings.SiteURLinput')).toHaveValue(originalSiteURL);
    },
);
