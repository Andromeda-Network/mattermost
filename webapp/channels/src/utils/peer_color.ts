// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

const PEER_COLOR_COUNT = 7;

/**
 * A stable index into the --peer-N colours for a user or channel, so the same
 * person keeps one name colour everywhere, as in Telegram.
 */
export function getPeerColorIndex(id: string): number {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
        hash = ((hash * 31) + id.charCodeAt(i)) % 1000003;
    }
    return hash % PEER_COLOR_COUNT;
}

/**
 * The first letter or digit of a name, whole code points only, for a lettered avatar.
 */
export function getPeerInitial(name: string): string {
    const match = name.match(/[\p{L}\p{N}]/u);
    return match ? match[0].toUpperCase() : '#';
}
