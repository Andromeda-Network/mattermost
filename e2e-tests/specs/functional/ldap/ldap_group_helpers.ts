// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {Client4} from '@mattermost/client';
import type {Group} from '@mattermost/types/groups';
import type {UserProfile} from '@mattermost/types/users';
import type {Locator, Page} from '@playwright/test';

import {expect, test} from '@mattermost/playwright-lib';
import type {LdapUser, PlaywrightExtended} from '@mattermost/playwright-lib';

export const ldapGroupTags = ['@enterprise', '@ldap', '@ldap_group'];

/** Skips unless the server is licensed for LDAP groups, then points it at the OpenLDAP container. */
export async function requireLdapGroups(pw: PlaywrightExtended) {
    await pw.ensureLicense();
    await pw.skipIfNoLicense();

    const {adminClient} = await pw.getAdminClient();
    const license = await adminClient.getClientLicenseOld();
    test.skip(license.LDAPGroups !== 'true', 'Skipping test - server license does not include LDAP groups');

    await pw.ensureOpenldap();
}

export type LinkedLdapGroup = {
    /** The group's name in the directory, which is also its display name in Mattermost. */
    name: string;
    group: Group;
};

/** Creates an LDAP group with the given members (which must exist in the directory) and links it to Mattermost. */
export async function createLinkedLdapGroup(
    pw: PlaywrightExtended,
    adminClient: Client4,
    memberUsernames: [string, ...string[]],
    prefix = 'ldapgroup',
): Promise<LinkedLdapGroup> {
    const name = await pw.createLdapGroup(memberUsernames, prefix);
    const {groups} = await adminClient.getLdapGroups(0, 100, {q: name});
    const ldapGroup = groups.find((candidate) => candidate.name === name);
    if (!ldapGroup) {
        throw new Error(`LDAP group ${name} not found; was ensureOpenldap() called first?`);
    }

    const group = await adminClient.linkLdapGroup(ldapGroup.primary_key);
    return {name, group};
}

/** Creates an LDAP user and returns the Mattermost profile it gets by logging in once, with its password. */
export async function provisionLdapUser(
    pw: PlaywrightExtended,
    prefix = 'ldapuser',
): Promise<{ldapUser: LdapUser; profile: UserProfile}> {
    const ldapUser = await pw.createLdapUser(pw.generateLdapUser(prefix));
    const {user} = await pw.makeClient({username: ldapUser.username, password: ldapUser.password}, {useCache: false});
    if (!user) {
        throw new Error(`LDAP user ${ldapUser.username} could not log in`);
    }
    return {ldapUser, profile: user};
}

/** The data grid search box of a System Console list page. */
export function gridSearchInput(page: Page): Locator {
    return page.locator('.DataGrid_searchBar').getByPlaceholder('Search');
}

/** Waits for the System Console Save button to go back to "Save", i.e. for the save to finish. */
export async function expectSaved(page: Page) {
    await expect(page.locator('#saveSetting')).toHaveText('Save');
}

/**
 * Opens the "Add Groups" dialog behind `toggleSelector`, selects the group with the given name and confirms.
 */
export async function addGroupToSyncable(page: Page, toggleSelector: string, groupName: string) {
    await page.locator(toggleSelector).click();
    const list = page.locator('#multiSelectList');
    await expect(list).toBeVisible();

    // Other specs link groups too, so narrow the list down to the group instead of taking its first row
    await page.locator('#selectItems input').fill(groupName);
    await list.getByText(groupName, {exact: true}).click();
    await page.getByRole('button', {name: 'Add', exact: true}).click();
}

/** Picks the team or channel with the given name in the dialog behind a group page's "Add Team or Channel" menu. */
export async function addSyncableToGroup(page: Page, kind: 'team' | 'channel', name: string) {
    await page.locator('#add_team_or_channel').click();
    await page.locator(`#add_${kind}`).click();
    const list = page.locator('#multiSelectList');
    await expect(list).toBeVisible();
    await page.locator('#selectItems input').fill(name);
    await list.getByText(name, {exact: true}).click();
    await page.getByRole('button', {name: 'Add', exact: true}).click();
}
