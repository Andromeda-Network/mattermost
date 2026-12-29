// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';

import {renderWithContext, screen} from 'tests/react_testing_utils';

import ProductBrandingFreeEdition from './product_branding_free_edition';

describe('ProductBrandingFreeEdition', () => {
    test('shows the site name and no Mattermost logo', () => {
        const {container} = renderWithContext(
            <ProductBrandingFreeEdition/>,
            {entities: {general: {config: {SiteName: 'Our messenger'}}}},
        );

        expect(screen.getByText('Our messenger')).toBeInTheDocument();
        expect(container.querySelector('svg')).not.toBeInTheDocument();
    });
});
