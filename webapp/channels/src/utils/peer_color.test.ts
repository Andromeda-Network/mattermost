// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import {getPeerColorIndex, getPeerInitial} from './peer_color';

describe('utils/peer_color', () => {
    test('gives one id the same colour every time, inside the palette', () => {
        for (const id of ['', 'a', '7xwmqpscziyqpjwz6akkdykpew', 'پشتیبانی']) {
            const index = getPeerColorIndex(id);
            expect(index).toBe(getPeerColorIndex(id));
            expect(index).toBeGreaterThanOrEqual(0);
            expect(index).toBeLessThan(7);
        }
    });

    test('takes the first letter, skipping emoji and punctuation', () => {
        expect(getPeerInitial('support')).toBe('S');
        expect(getPeerInitial('پشتیبانی')).toBe('پ');
        expect(getPeerInitial('🚀 - launch')).toBe('L');
        expect(getPeerInitial('🚀')).toBe('#');
    });
});
