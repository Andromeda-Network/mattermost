// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';

import type {ChannelType} from '@mattermost/types/channels';

import Constants from 'utils/constants';
import {getPeerColorIndex, getPeerInitial} from 'utils/peer_color';

type Props = {
    channelType: ChannelType;
    channelId: string;
    displayName: string;
}

const SidebarBaseChannelIcon = ({
    channelType,
    channelId,
    displayName,
}: Props) => {
    if (channelType !== Constants.OPEN_CHANNEL && channelType !== Constants.PRIVATE_CHANNEL) {
        return null;
    }

    return (
        <span
            className={`ChannelAvatar peer-color-${getPeerColorIndex(channelId)}`}
            aria-hidden='true'
        >
            {getPeerInitial(displayName)}
            {channelType === Constants.PRIVATE_CHANNEL && (
                <i className='icon icon-lock ChannelAvatar__lock'/>
            )}
        </span>
    );
};

export default SidebarBaseChannelIcon;
