// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';

import mergeObjects from 'packages/mattermost-redux/test/merge_objects';
import {act, renderWithContext, screen, userEvent} from 'tests/react_testing_utils';
import {TestHelper} from 'utils/test_helper';

import CrmButtons from './crm_buttons';
import CrmPanel from './crm_panel';
import {openCrm, takeCrmRequest} from './request';

const user = TestHelper.getUserMock({id: 'me', username: 'crm7'});
const state = {
    entities: {
        general: {config: {CrmURL: 'https://crm.example.com'}},
        users: {currentUserId: 'me', profiles: {me: user}},
    },
};

const fromFrame = (origin: string) => act(() => {
    const frame = screen.getByTitle<HTMLIFrameElement>('CRM');
    window.dispatchEvent(new MessageEvent('message', {origin, source: frame.contentWindow, data: {type: 'andropay-crm:ready'}}));
});

describe('CRM', () => {
    afterEach(() => {
        takeCrmRequest();
    });

    test('shows no buttons without a CRM address', () => {
        renderWithContext(<CrmButtons/>, mergeObjects(state, {entities: {general: {config: {CrmURL: ''}}}}));
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    test('a button asks for its screen', async () => {
        renderWithContext(<CrmButtons/>, state);
        await userEvent.click(screen.getByRole('button', {name: 'New task'}));
        expect(takeCrmRequest()).toEqual({view: 'new-task'});
    });

    test('hands a request over once, to the CRM only', () => {
        const {store} = renderWithContext(<CrmPanel/>, state);
        const frame = screen.getByTitle<HTMLIFrameElement>('CRM');
        expect(frame.src).toContain('https://crm.example.com/messenger/panel?as=crm7&theme=');
        const post = jest.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});

        act(() => {
            store.dispatch(openCrm({view: 'new-task', text: 'Call the bank'}));
        });
        fromFrame('https://elsewhere.example.com');
        expect(post).not.toHaveBeenCalled();

        fromFrame('https://crm.example.com');
        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith(expect.objectContaining({view: 'new-task', text: 'Call the bank'}), 'https://crm.example.com');

        fromFrame('https://crm.example.com');
        expect(post).toHaveBeenCalledTimes(2);
        expect(post.mock.calls[1][0]).not.toHaveProperty('view');
    });
});
