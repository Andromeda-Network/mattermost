// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';

export const cloudProducts = [
    {id: 'prod_1', sku: 'cloud-starter', price_per_seat: 0, name: 'Cloud Free'},
    {id: 'prod_2', sku: 'cloud-professional', price_per_seat: 10, name: 'Cloud Professional'},
    {id: 'prod_3', sku: 'cloud-enterprise', price_per_seat: 30, name: 'Cloud Enterprise'},
];

/**
 * Mocks a cloud API GET endpoint with a JSON body.
 */
export async function mockCloudGet(page: Page, urlGlob: string, body: unknown) {
    await page.route(urlGlob, async (route) => {
        if (route.request().method() !== 'GET') {
            await route.fallback();
            return;
        }
        await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(body)});
    });
}
