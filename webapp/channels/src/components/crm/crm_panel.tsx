// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {useIntl} from 'react-intl';
import {useSelector} from 'react-redux';
import tinycolor from 'tinycolor2';

import {getConfig} from 'mattermost-redux/selectors/entities/general';
import {getTheme} from 'mattermost-redux/selectors/entities/preferences';
import {getCurrentUser} from 'mattermost-redux/selectors/entities/users';

import LoadingSpinner from 'components/widgets/loading/loading_spinner';

import {onCrmRequest, takeCrmRequest} from './request';

import './crm.scss';

/**
 * The CRM's own page in a frame. It runs on the person's CRM sign-in, so nothing here holds CRM data
 * or rights. The two sides exchange only which screen to open.
 */
const CrmPanel = () => {
    const {formatMessage} = useIntl();
    const crmUrl = useSelector(getConfig).CrmURL ?? '';
    const username = useSelector(getCurrentUser)?.username ?? '';
    const dark = tinycolor(useSelector(getTheme).centerChannelBg).isDark();
    const frame = useRef<HTMLIFrameElement>(null);
    const ready = useRef(false);
    const [loaded, setLoaded] = useState(false);

    // Fixed when the panel opens. A theme change is sent instead, so it does not reload the page.
    const [src] = useState(() => `${crmUrl}/messenger/panel?${new URLSearchParams({as: username, theme: dark ? 'dark' : 'light'})}`);

    const send = useCallback(() => {
        if (ready.current) {
            frame.current?.contentWindow?.postMessage({type: 'andropay-crm:open', dark, ...takeCrmRequest()}, new URL(crmUrl).origin);
        }
    }, [crmUrl, dark]);

    useEffect(() => {
        const receive = (e: MessageEvent) => {
            if (e.source === frame.current?.contentWindow && e.origin === new URL(crmUrl).origin && e.data?.type === 'andropay-crm:ready') {
                ready.current = true;
                send();
            }
        };
        window.addEventListener('message', receive);
        const stop = onCrmRequest(send);
        send();
        return () => {
            window.removeEventListener('message', receive);
            stop();
        };
    }, [crmUrl, send]);

    return (
        <div className='crm-panel'>
            {!loaded && <LoadingSpinner/>}
            <iframe
                ref={frame}
                src={src}
                title={formatMessage({id: 'crm.title', defaultMessage: 'CRM'})}
                onLoad={() => setLoaded(true)}
            />
        </div>
    );
};

export default CrmPanel;
