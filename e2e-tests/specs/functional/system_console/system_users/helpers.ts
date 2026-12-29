// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import type {ClientError} from '@mattermost/client';

import {makeClient} from '@mattermost/playwright-lib';

/**
 * Tries to log in with the credentials and returns the HTTP status the server answered with:
 * 200 when the login succeeded, otherwise the status of the rejection (e.g. 401).
 */
export async function loginStatus(loginId: string, password: string): Promise<number> {
    const {client} = await makeClient();
    try {
        await client.login(loginId, password);
        return 200;
    } catch (error) {
        return (error as ClientError).status_code ?? 0;
    }
}
