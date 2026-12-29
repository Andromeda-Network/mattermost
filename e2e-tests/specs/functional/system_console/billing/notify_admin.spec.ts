// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Page} from '@playwright/test';
import type {Client4} from '@mattermost/client';
import type {Team} from '@mattermost/types/teams';
import type {Channel} from '@mattermost/types/channels';
import type {UserProfile} from '@mattermost/types/users';

import {expect, test} from '@mattermost/playwright-lib';
import type {PlaywrightExtended} from '@mattermost/playwright-lib';

import {cloudProducts, mockCloudGet} from './billing_helpers';

type Subscription = {id: string; product_id: string; is_free_trial: string; trial_end_at?: number};

const featureTitles: Record<string, string> = {
    'mattermost.feature.custom_user_groups': 'Custom User groups',
    'mattermost.feature.all_professional': 'All Professional features',
    'mattermost.feature.all_enterprise': 'All Enterprise features',
};

async function simulateSubscription(page: Page, subscription: Subscription, limits: object, postsCount: number) {
    await mockCloudGet(page, '**/api/v4/cloud/subscription', subscription);
    await mockCloudGet(page, '**/api/v4/cloud/products**', cloudProducts);
    await mockCloudGet(page, '**/api/v4/cloud/limits', limits);
    await mockCloudGet(page, '**/api/v4/usage/posts', {count: postsCount});
}

async function createUsers(pw: PlaywrightExtended, adminClient: Client4, team: Team, channel: Channel, count: number) {
    const users: UserProfile[] = [];
    for (let i = 0; i < count; i++) {
        const input = await pw.random.user('other');
        const user = await adminClient.createUser(input, '', '');
        await adminClient.addToTeam(team.id, user.id);
        await adminClient.addToChannel(user.id, channel.id);
        users.push({...user, password: input.password});
    }
    return users;
}

async function notifyForPlan(page: Page, plan: 'professional' | 'enterprise') {
    await page.locator('#product_switch_menu').click();
    await page.locator('#view_plans_cta').click();
    await page.locator(`#pricingModal #${plan}`).locator('#notify_admin_cta').click();
    await page.locator('#closeIcon').click();
}

async function notifyForUserGroups(page: Page) {
    await page.locator('#product_switch_menu').click();
    await page.locator('#mattermost_feature_custom_user_groups-restricted-indicator').click();
    await expect(page.locator('#FeatureRestrictedModal')).toBeVisible();
    await page.locator('#button-plans').click();
    await page.locator('.GenericModal .modal-header').getByRole('button', {name: 'Close'}).click();
}

async function assertNotification(
    adminPage: Page,
    featureId: string,
    minimumPlan: string,
    totalRequests: number,
    requestsCount: number,
    teamName: string,
    trial = false,
) {
    // # Open the system-bot DM
    await adminPage.goto(`/${teamName}/messages/@system-bot`);

    // * The last post is the notification from the system-bot
    const lastPost = adminPage.getByTestId('postView').last();
    await expect(lastPost).toBeVisible();
    const postId = ((await lastPost.getAttribute('id')) ?? '').replace(/^post_/, '');
    const message = adminPage.locator(`#${postId}_message`);

    if (trial) {
        await expect(message.getByRole('link', {name: /Enterprise trial/})).toBeVisible();
    } else {
        await expect(message).toContainText(
            `${totalRequests} members of the workspace have requested a workspace upgrade for:`,
        );
    }

    const idBase = featureId.replaceAll('.', '_');
    await expect(adminPage.locator(`#${idBase}-title`)).toContainText(featureTitles[featureId]);

    if (requestsCount >= 5) {
        await expect(adminPage.locator(`#${idBase}-subtitle`)).toContainText(
            `${requestsCount} members requested access to this feature`,
        );
        await adminPage.locator(`#${postId}_at_sum_of_members_mention`).click();
        await expect(adminPage.locator('#notificationFromMembersModal')).toBeVisible();
        await expect(adminPage.locator('#invitation_modal_title')).toContainText(
            `Members that requested ${featureTitles[featureId]}`,
        );
        await adminPage.locator('.GenericModal .modal-header').getByRole('button', {name: 'Close'}).click();
    }

    if (minimumPlan === 'Professional plan') {
        await adminPage.locator(`#${idBase}-title`).locator('#at_plan_mention').click();
        await expect(adminPage.locator('.PricingModal__header')).toBeVisible();
        await adminPage.locator('#closeIcon').click();
    }

    return postId;
}

/**
 * @objective Verify members requesting trial/enterprise features from the pricing modal result in a notify-admin message to the admin once notifications are triggered.
 *
 * @precondition
 * Cloud-licensed server; cloud subscription, products, limits and usage responses are mocked.
 */
test('Notify Admin should test trial notifications', {tag: '@cloud_only'}, async ({pw}) => {
    await pw.ensureLicense();
    await pw.skipIfNoLicense();
    await pw.skipIfNotCloud();

    const {adminUser, adminClient, team} = await pw.initSetup();
    const channel = await adminClient.getChannelByName(team.id, 'off-topic');
    const {restore} = await adminClient.patchConfig({ServiceSettings: {EnableAPITriggerAdminNotifications: true}});

    try {
        const subscription = {id: 'sub_test1', product_id: 'prod_1', is_free_trial: 'false', trial_end_at: 0};
        const limits = {messages: {history: 8000}, teams: {active: 0, teamsLoaded: true}};
        const professionalUsers = await createUsers(pw, adminClient, team, channel, 5);
        const enterpriseUsers = await createUsers(pw, adminClient, team, channel, 3);

        const {page: adminPage} = await pw.testBrowser.login(adminUser!);
        await adminClient.triggerNotifyAdminPosts(false);

        // # Each professional-features requester clicks notify admin on the pricing modal
        for (const [users, plan] of [
            [professionalUsers, 'professional'],
            [enterpriseUsers, 'enterprise'],
        ] as const) {
            for (const user of users) {
                const {page, channelsPage} = await pw.testBrowser.login(user);
                await simulateSubscription(page, subscription, limits, 4500);
                await channelsPage.goto(team.name, channel.name);
                await channelsPage.toBeVisible();
                await notifyForPlan(page, plan);
            }
        }

        // # Manually trigger the saved notifications
        await adminClient.triggerNotifyAdminPosts(true);

        // * The admin receives the trial notifications
        await assertNotification(
            adminPage,
            'mattermost.feature.all_professional',
            'Professional plan',
            8,
            5,
            team.name,
            true,
        );
        await assertNotification(
            adminPage,
            'mattermost.feature.all_enterprise',
            'Enterprise plan',
            8,
            3,
            team.name,
            true,
        );

        // * The trial message offers learning more about the trial and viewing upgrade options
        await expect(adminPage.locator('#learn_more_about_trial')).toContainText('Learn more about trial');
        await adminPage.locator('#learn_more_about_trial').click();
        await expect(adminPage.locator('.LearnMoreTrialModal')).toBeVisible();
        await adminPage.locator('.GenericModal .modal-header').getByRole('button', {name: 'Close'}).click();
        await adminPage.getByText('View upgrade options').click();
        await expect(adminPage.locator('#pricingModal')).toBeVisible();
    } finally {
        await restore();
    }
});

/**
 * @objective Verify members requesting custom user groups result in an upgrade notify-admin message to the admin once notifications are triggered.
 *
 * @precondition
 * Cloud-licensed server; cloud subscription, products, limits and usage responses are mocked.
 */
test('Notify Admin should test upgrade notifications', {tag: '@cloud_only'}, async ({pw}) => {
    await pw.ensureLicense();
    await pw.skipIfNoLicense();
    await pw.skipIfNotCloud();

    const {adminUser, adminClient, team} = await pw.initSetup();
    const channel = await adminClient.getChannelByName(team.id, 'off-topic');
    const {restore} = await adminClient.patchConfig({ServiceSettings: {EnableAPITriggerAdminNotifications: true}});

    try {
        const subscription = {id: 'sub_test1', product_id: 'prod_1', is_free_trial: 'false'};
        const limits = {messages: {history: 7500}, teams: {active: 0, teamsLoaded: true}};
        const users = await createUsers(pw, adminClient, team, channel, 5);

        const {page: adminPage} = await pw.testBrowser.login(adminUser!);
        await adminClient.triggerNotifyAdminPosts(false);

        // # Each member clicks notify admin to allow user groups creation
        for (const user of users) {
            const {page, channelsPage} = await pw.testBrowser.login(user);
            await simulateSubscription(page, subscription, limits, 7000);
            await channelsPage.goto(team.name, channel.name);
            await channelsPage.toBeVisible();
            await notifyForUserGroups(page);
        }

        // # Manually trigger the saved notifications
        await adminClient.triggerNotifyAdminPosts(false);

        // * The admin receives the upgrade notification
        await assertNotification(
            adminPage,
            'mattermost.feature.custom_user_groups',
            'Enterprise plan',
            5,
            5,
            team.name,
        );

        // * The message offers viewing the upgrade options
        await expect(adminPage.locator('#view_upgrade_options')).toContainText('View upgrade options');
        await adminPage.locator('#view_upgrade_options').click();
        await expect(adminPage.locator('#pricingModal')).toBeVisible();
    } finally {
        await restore();
    }
});
