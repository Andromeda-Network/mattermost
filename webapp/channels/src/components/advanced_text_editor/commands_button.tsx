// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {memo, useCallback} from 'react';
import {useIntl} from 'react-intl';

import WithTooltip from 'components/with_tooltip';

import {focusAndInsertText} from 'utils/exec_commands';

import type TextboxClass from 'components/textbox/textbox';

import {IconContainer} from './formatting_bar/formatting_icon';

type Props = {
    textboxRef: React.RefObject<TextboxClass>;
};

/** Types the slash that opens the command list, so nobody has to know about it. */
const CommandsButton = ({textboxRef}: Props) => {
    const {formatMessage} = useIntl();
    const label = formatMessage({id: 'suggestion.commands', defaultMessage: 'Commands'});

    const handleClick = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        const input = textboxRef.current?.getInputBox();
        if (input) {
            focusAndInsertText(input, '/');
        }
    }, [textboxRef]);

    // Losing focus closes the list again, right after the slash opened it.
    const keepFocus = useCallback((e: React.MouseEvent) => e.preventDefault(), []);

    return (
        <WithTooltip title={label}>
            <IconContainer
                type='button'
                id='commandsButton'
                onMouseDown={keepFocus}
                onClick={handleClick}
                aria-label={label}
            >
                <span
                    className='commands-button__slash'
                    aria-hidden='true'
                >
                    {'/'}
                </span>
            </IconContainer>
        </WithTooltip>
    );
};

export default memo(CommandsButton);
