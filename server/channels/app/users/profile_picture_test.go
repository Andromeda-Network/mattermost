// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

package users

import (
	"bytes"
	"image"
	"image/color"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestCreateProfileImage(t *testing.T) {
	b, err := createProfileImage("Corey Hulen", "eo1zkdr96pdj98pjmq8zy35wba", "nunito-bold.ttf")
	require.NoError(t, err)

	rdr := bytes.NewReader(b)
	img, _, err2 := image.Decode(rdr)
	require.NoError(t, err2)

	expected := peerColors[peerColorIndex("eo1zkdr96pdj98pjmq8zy35wba")]
	colorful := color.RGBA{expected.R, expected.G, expected.B, 255}

	require.Equal(t, colorful, img.At(1, 1), "Failed to create correct color")
}

func TestCreateProfileImagePersian(t *testing.T) {
	seen := map[string]bool{}
	for _, name := range []string{"سارا", "علی", "Sara", "crm12", ""} {
		b, err := createProfileImage(name, "eo1zkdr96pdj98pjmq8zy35wba", "nunito-bold.ttf")
		require.NoError(t, err, name)
		require.False(t, seen[string(b)], "%q drew the same picture as another name", name)
		seen[string(b)] = true
	}

	require.Equal(t, 'س', profileInitial(" سارا"))
	require.Equal(t, 'C', profileInitial("crm12"))
	// The same value the web app computes for this id.
	require.Equal(t, 97%7, peerColorIndex("a"))
}
