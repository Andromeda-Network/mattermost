// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {showRHSPlugin} from 'actions/views/rhs';

import type {ActionFunc} from 'types/store';

/** A screen of the CRM panel, with the message it starts from. The CRM falls back to its first screen. */
export type CrmRequest = {
    view: 'today' | 'tasks' | 'customers' | 'new-task';
    text?: string;
    link?: string;
};

export const CRM_PLUGIN_ID = 'andropay-crm';

let panelId = '';
let pending: CrmRequest | undefined;
let deliver: (() => void) | undefined;

export function setCrmPanelId(id: string) {
    panelId = id;
}

/** The panel takes a request once, so opening it again later does not repeat it. */
export function takeCrmRequest(): CrmRequest | undefined {
    const request = pending;
    pending = undefined;
    return request;
}

export function onCrmRequest(listener: () => void): () => void {
    deliver = listener;
    return () => {
        if (deliver === listener) {
            deliver = undefined;
        }
    };
}

export function openCrm(request: CrmRequest): ActionFunc<boolean> {
    return (dispatch) => {
        pending = request;
        dispatch(showRHSPlugin(panelId));
        deliver?.();
        return {data: true};
    };
}
