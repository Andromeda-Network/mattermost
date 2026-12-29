// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';

import {hrefTo} from './customization_helpers';

const links = {
    askCommunity: 'https://mattermost.com/pl/default-ask-mattermost-community/',
    documentation: '/_documentation/',
    about: 'https://mattermost.com/pl/about-mattermost',
    privacyPolicy: 'https://mattermost.com/pl/privacy-policy/',
    terms: 'https://mattermost.com/pl/terms-of-use/',
    help: 'https://mattermost.com/pl/help/',
};

/**
 * @objective Verify the fixed support links on a Cloud server in the Help menu, on the login page and on the signup page
 */
test(
    'MM-T1031 - Customization Change all links (Cloud)',
    {tag: ['@system_console', '@enterprise', '@cloud_only']},
    async ({pw}) => {
        await pw.skipIfNotCloud();

        const {adminUser} = await pw.initSetup();
        const {channelsPage, page} = await pw.testBrowser.login(adminUser);

        // # Open the Help menu
        await channelsPage.goto();
        await channelsPage.toBeVisible();
        await channelsPage.globalHeader.openHelpMenu();
        const helpMenu = page.getByRole('menu', {name: 'Help menu'});

        // * Verify the links are the Cloud fixed links
        await expect(helpMenu.getByRole('menuitem', {name: 'Ask the community'})).toHaveAttribute(
            'href',
            hrefTo(links.askCommunity),
        );
        await expect(helpMenu.getByRole('menuitem', {name: 'Mattermost documentation'})).toHaveAttribute(
            'href',
            hrefTo(links.documentation),
        );
        await expect(helpMenu.getByRole('menuitem', {name: 'Report a problem'})).toHaveAttribute(
            'href',
            'mailto:reportaproblem@mattermost.com',
        );
        await expect(helpMenu.getByRole('menuitem', {name: 'Keyboard shortcuts'})).toBeVisible();

        // # Log out
        await channelsPage.logout();

        // * Verify the user was redirected to the login page
        await expect(page).toHaveURL(/\/login/);

        const footerLinks = [
            {name: 'About', href: links.about},
            {name: 'Privacy Policy', href: links.privacyPolicy},
            {name: 'Terms', href: links.terms},
            {name: 'Help', href: links.help},
        ];
        const footer = page.getByTestId('hfroute-footer');

        // * Verify the links are correct on the login page
        for (const {name, href} of footerLinks) {
            await expect(footer.getByRole('link', {name, exact: true})).toHaveAttribute('href', hrefTo(href));
        }

        // # Visit the signup page
        await page.getByRole('link', {name: "Don't have an account?"}).click();
        await expect(page).toHaveURL(/\/signup_user_complete/);

        // * Verify the links are correct on the signup page
        for (const {name, href} of footerLinks) {
            await expect(footer.getByRole('link', {name, exact: true})).toHaveAttribute('href', hrefTo(href));
        }
    },
);
