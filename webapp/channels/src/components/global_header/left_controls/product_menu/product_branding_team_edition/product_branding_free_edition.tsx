// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {useSelector} from 'react-redux';
import styled from 'styled-components';

import {getConfig} from 'mattermost-redux/selectors/entities/general';

const SiteName = styled.span`
    color: var(--sidebar-text);
    font-size: 16px;
    font-weight: 600;
    line-height: 24px;
`;

// This is a modified build, so it carries the site's own name and not the Mattermost logo.
const ProductBrandingFreeEdition = (): JSX.Element => {
    const siteName = useSelector(getConfig).SiteName;

    return <SiteName tabIndex={-1}>{siteName}</SiteName>;
};

export default ProductBrandingFreeEdition;
