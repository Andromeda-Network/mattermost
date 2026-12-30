// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {useIntl} from 'react-intl';
import {useDispatch, useSelector} from 'react-redux';

import {CalendarOutlineIcon, CheckCircleOutlineIcon, MessageTextOutlineIcon, PlusIcon} from '@mattermost/compass-icons/components';

import {getConfig} from 'mattermost-redux/selectors/entities/general';

import {close as closeLhs} from 'actions/views/lhs';

import {openCrm} from './request';
import type {CrmRequest} from './request';

import './crm.scss';

/** The CRM's screens as buttons above the channel list. */
const CrmButtons = () => {
    const {formatMessage} = useIntl();
    const dispatch = useDispatch();
    const crmUrl = useSelector(getConfig).CrmURL;
    if (!crmUrl) {
        return null;
    }

    const buttons: Array<{view: CrmRequest['view']; label: string; Icon: typeof PlusIcon}> = [
        {view: 'today', label: formatMessage({id: 'crm.today', defaultMessage: 'Today'}), Icon: CalendarOutlineIcon},
        {view: 'tasks', label: formatMessage({id: 'crm.tasks', defaultMessage: 'Tasks'}), Icon: CheckCircleOutlineIcon},
        {view: 'customers', label: formatMessage({id: 'crm.customers', defaultMessage: 'Customers'}), Icon: MessageTextOutlineIcon},
        {view: 'new-task', label: formatMessage({id: 'crm.new_task', defaultMessage: 'New task'}), Icon: PlusIcon},
    ];

    return (
        <nav
            className='crm-buttons'
            aria-label={formatMessage({id: 'crm.title', defaultMessage: 'CRM'})}
        >
            {buttons.map(({view, label, Icon}) => (
                <button
                    key={view}
                    type='button'
                    onClick={() => {
                        dispatch(closeLhs());
                        dispatch(openCrm({view}));
                    }}
                >
                    <Icon size={20}/>
                    <span>{label}</span>
                </button>
            ))}
        </nav>
    );
};

export default CrmButtons;
