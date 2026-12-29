// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';

import type TextboxClass from 'components/textbox/textbox';

import {renderWithContext, screen, userEvent} from 'tests/react_testing_utils';
import {focusAndInsertText} from 'utils/exec_commands';

import CommandsButton from './commands_button';

jest.mock('utils/exec_commands', () => ({
    focusAndInsertText: jest.fn(),
}));

describe('CommandsButton', () => {
    test('should open the command list by typing a slash', async () => {
        const input = document.createElement('textarea');
        const textboxRef = {current: {getInputBox: () => input}} as unknown as React.RefObject<TextboxClass>;

        renderWithContext(<CommandsButton textboxRef={textboxRef}/>);
        await userEvent.click(screen.getByRole('button', {name: 'Commands'}));

        expect(focusAndInsertText).toHaveBeenCalledWith(input, '/');
    });
});
