// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {expect, test} from '@mattermost/playwright-lib';

/**
 * @objective Verify the Add Groups modal of a group-constrained channel lists fewer groups once the parent team is group-constrained.
 *
 * @precondition
 * An LDAP server with at least 2 groups and a license that includes LDAP.
 */
test('limits the listed groups if the parent team is group-constrained', {tag: '@ldap_group'}, async ({pw}) => {
    await pw.ensureLicense();
    await pw.skipIfNoLicense();
    await pw.ensureOpenldap();

    const {adminUser, adminClient, team} = await pw.initSetup();

    // # Link 2 LDAP groups
    const ldapGroups = await adminClient.getLdapGroups();
    const groups = [];
    for (let i = 0; i < 2; i++) {
        groups.push(await adminClient.linkLdapGroup(ldapGroups.groups[i].primary_key));
    }

    try {
        // # Associate one group to the team and group-constrain the channel
        await adminClient.linkGroupSyncable(groups[0].id, team.id, 'team', {auto_add: true});
        const offTopic = await adminClient.getChannelByName(team.id, 'off-topic');
        await adminClient.patchChannel(offTopic.id, {group_constrained: true});

        const {channelsPage, page} = await pw.testBrowser.login(adminUser!);
        await channelsPage.goto(team.name, 'off-topic');
        await channelsPage.toBeVisible();

        const openAddGroupsModal = async () => {
            await channelsPage.centerView.header.openChannelMenu();
            await page.locator('#channelAddGroups').click();
            await expect(page.locator('#addGroupsToChannelModal')).toBeVisible();
        };

        // # Open the Add Groups modal
        await openAddGroupsModal();

        // * At least 2 groups are listed
        const rows = page.locator('#addGroupsToChannelModal .more-modal__row');
        await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(2);
        const beforeCount = await rows.count();

        // # Group-constrain the parent team and open the modal again
        await adminClient.patchTeam({id: team.id, group_constrained: true});
        await channelsPage.goto(team.name, 'off-topic');
        await openAddGroupsModal();

        // * Only one group less is listed
        await expect(rows).toHaveCount(beforeCount - 1);
    } finally {
        for (const group of groups) {
            await adminClient.unlinkLdapGroup(group.remote_id!);
        }
    }
});
