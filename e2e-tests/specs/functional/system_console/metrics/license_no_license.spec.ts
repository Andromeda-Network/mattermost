// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {test} from '@mattermost/playwright-lib';

import {checkMetrics, toggleMetricsOn} from './metrics_helpers';

/**
 * @objective Verify the metrics endpoint is only served without a license in dev builds (BUILD_NUMBER == dev).
 *
 * @precondition
 * Removes the server license and restores it afterwards; runs only with Testcontainers and MM_LICENSE set.
 */
test(
    'Metrics without a license is only served in dev builds',
    {tag: ['@metrics', '@license_removal']},
    async ({pw}) => {
        const {adminClient} = await pw.initSetup();

        // # Remove the license (skips the test when it cannot be restored afterwards)
        await pw.removeLicense();

        try {
            // # Turn metrics off and on again to evaluate it without a license
            const restore = await toggleMetricsOn(adminClient);

            try {
                const {BuildNumber} = await adminClient.getClientConfig();

                // * 200 on dev builds (metrics enabled), 404 otherwise
                await checkMetrics(adminClient, BuildNumber === 'dev' ? 200 : 404);
            } finally {
                await restore();
            }
        } finally {
            // # Restore the license from MM_LICENSE
            await pw.restoreLicense();
        }
    },
);
