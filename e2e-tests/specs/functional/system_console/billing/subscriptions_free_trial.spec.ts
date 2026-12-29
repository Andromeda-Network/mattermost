// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';

import {expect, test} from '@mattermost/playwright-lib';

import {mockCloudGet} from './billing_helpers';

async function simulateSubscription(page: Page) {
    await mockCloudGet(page, '**/api/v4/cloud/subscription', {
        id: 'sub_test1',
        is_free_trial: 'true',
        customer_id: '5zqhakmibpgyix9juiwwkpfnmr',
        product_id: 'prod_Jh6tBLcgWWOOog',
        seats: 25,
        status: 'active',
    });

    await mockCloudGet(page, '**/api/v4/cloud/products**', [
        {id: 'prod_LSBESgGXq9KlLj', sku: 'cloud-starter', price_per_seat: 0, name: 'Cloud Free'},
        {id: 'prod_K0AxuWCDoDD9Qq', sku: 'cloud-professional', price_per_seat: 10, name: 'Cloud Professional'},
        {id: 'prod_Jh6tBLcgWWOOog', sku: 'cloud-enterprise', price_per_seat: 30, name: 'Cloud Enterprise'},
    ]);

    await mockCloudGet(page, '**/api/v4/cloud/customer', {
        name: 'Test environment ',
        email: 'test.mattermost.com@mattermost.com',
        num_employees: 12,
        monthly_subscription_alt_payment_method: '',
        id: 'oip7khhhkpbk7cjkrf7m66qyas',
        creator_id: 'iq9xcutqp7bpdramcij939yas',
        create_at: 1661456270000,
        billing_address: {
            city: 'Seattle',
            country: 'United States',
            line1: '123 Hello',
            line2: '',
            postal_code: '38383',
            state: 'AK',
        },
        company_address: {city: '', country: '', line1: '', line2: '', postal_code: '', state: ''},
        payment_method: {type: 'card', last_four: '4242', exp_month: 4, exp_year: 2028, card_brand: 'visa', name: ''},
    });
}

/**
 * @objective Verify the Subscription page of a Cloud workspace on a free trial shows the trial tag, the user count and the billing docs link.
 *
 * @precondition
 * Cloud-licensed server; the subscription, products and customer API responses are mocked.
 */
test('MM-T4118 Subscription page UI check', {tag: '@cloud_only'}, async ({pw}) => {
    await pw.ensureLicense();
    await pw.skipIfNoLicense();
    await pw.skipIfNotCloud();

    const {adminUser, adminClient} = await pw.initSetup();
    const {page} = await pw.testBrowser.login(adminUser!);
    await simulateSubscription(page);

    // # Visit the Subscription page
    await page.goto('/admin_console/billing/subscription');

    // * The Subscription header is visible
    await expect(page.locator('.admin-console__header').filter({hasText: 'Subscription'})).toBeVisible();

    // * The trial tag is visible
    await expect(page.locator('span').filter({hasText: 'trial'}).first()).toBeVisible();

    // * The user count matches the unique_user_count analytics
    const analytics = await adminClient.getAnalytics('standard');
    const userCount = analytics.find((metric) => metric.name === 'unique_user_count');
    expect(userCount, 'unique_user_count metric should exist').toBeDefined();
    await expect(page.locator('.PlanDetails__userCount > span')).toContainText(String(userCount!.value));

    // * The "See how billing works" link opens the billing docs in a new tab
    const link = page.getByRole('link').filter({hasText: 'See how billing works'});
    await expect(link).toHaveAttribute('href', /\/cloud-billing\.html/);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    // * The docs page is reachable
    const href = await link.getAttribute('href');
    const response = await page.request.get(href!);
    expect(response.status()).toBe(200);
});
