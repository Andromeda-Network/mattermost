// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {FormattedMessage} from 'react-intl';

import PluginRegistry from 'plugins/registry';

import CrmButtons from './crm_buttons';
import CrmPanel from './crm_panel';
import {CRM_PLUGIN_ID, setCrmPanelId} from './request';

/** Built in, but placed through the plugin hooks, so the side panel needs no code of its own. */
export function registerCrm() {
    const registry = new PluginRegistry(CRM_PLUGIN_ID);
    const title = (
        <FormattedMessage
            id='crm.title'
            defaultMessage='CRM'
        />
    );
    setCrmPanelId(registry.registerRightHandSidebarComponent({component: CrmPanel, title}).id);
    registry.registerLeftSidebarHeaderComponent({component: CrmButtons});
}
