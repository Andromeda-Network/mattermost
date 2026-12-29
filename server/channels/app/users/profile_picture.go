// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

package users

import (
	"bytes"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"io"
	"os"
	"path"
	"path/filepath"
	"unicode"

	"github.com/golang/freetype"
	"github.com/golang/freetype/truetype"

	"github.com/mattermost/mattermost/server/public/model"
	"github.com/mattermost/mattermost/server/v8/channels/utils/fileutils"
	"github.com/mattermost/mattermost/server/v8/platform/shared/filestore"
	xfont "golang.org/x/image/font"
	"golang.org/x/image/math/fixed"
)

const (
	imageProfilePixelDimension = 128
)

func (us *UserService) GetProfileImage(user *model.User) ([]byte, bool, error) {
	if *us.config().FileSettings.DriverName == "" {
		img, err := us.GetDefaultProfileImage(user)
		if err != nil {
			return nil, false, err
		}
		return img, false, nil
	}

	path := path.Join("users", user.Id, "profile.png")
	data, err := us.ReadFile(path)
	if err != nil {
		img, appErr := us.GetDefaultProfileImage(user)
		if appErr != nil {
			return nil, false, appErr
		}

		if user.LastPictureUpdate == 0 {
			if _, err := us.writeFile(bytes.NewReader(img), path); err != nil {
				return nil, false, err
			}
		}
		return img, true, nil
	}

	return data, false, nil
}

func (us *UserService) FileBackend() (filestore.FileBackend, error) {
	license := us.license()
	insecure := us.config().ServiceSettings.EnableInsecureOutgoingConnections
	backend, err := filestore.NewFileBackend(filestore.NewFileBackendSettingsFromConfig(&us.config().FileSettings, license != nil && *license.Features.Compliance, insecure != nil && *insecure))
	if err != nil {
		return nil, err
	}
	return backend, nil
}

func (us *UserService) ReadFile(path string) ([]byte, error) {
	backend, err := us.FileBackend()
	if err != nil {
		return nil, err
	}
	result, nErr := backend.ReadFile(path)
	if nErr != nil {
		return nil, nErr
	}
	return result, nil
}

func (us *UserService) writeFile(fr io.Reader, path string) (int64, error) {
	backend, err := us.FileBackend()
	if err != nil {
		return 0, err
	}

	result, nErr := backend.WriteFile(fr, path)
	if nErr != nil {
		return result, nErr
	}
	return result, nil
}

func (us *UserService) GetDefaultProfileImage(user *model.User) ([]byte, error) {
	if user.IsBot {
		return botDefaultImage, nil
	}

	name := user.FirstName
	if name == "" {
		name = user.Username
	}

	return createProfileImage(name, user.Id, *us.config().FileSettings.InitialFont)
}

// peerColors and peerColorIndex match --peer-N and getPeerColorIndex in the web app, so a
// person's lettered avatar has the colour of their name.
var peerColors = []color.NRGBA{
	{204, 80, 73, 255},
	{214, 119, 34, 255},
	{149, 92, 219, 255},
	{64, 169, 32, 255},
	{48, 158, 186, 255},
	{54, 138, 209, 255},
	{199, 80, 139, 255},
}

const persianInitialFont = "Vazirmatn-Bold.ttf"

func peerColorIndex(id string) int {
	hash := 0
	for _, char := range []byte(id) {
		hash = (hash*31 + int(char)) % 1000003
	}
	return hash % len(peerColors)
}

// profileInitial is the first letter or digit of a name, or '#' when it has none.
func profileInitial(name string) rune {
	for _, char := range name {
		if unicode.IsLetter(char) || unicode.IsDigit(char) {
			return unicode.ToUpper(char)
		}
	}
	return '#'
}

func createProfileImage(name string, userID string, initialFont string) ([]byte, error) {
	initial := profileInitial(name)

	font, err := getFont(initialFont)
	if err != nil {
		return nil, DefaultFontError
	}
	if font.Index(initial) == 0 {
		// The configured font has no such letter; this one covers Persian and Arabic.
		if font, err = getFont(persianInitialFont); err != nil {
			return nil, DefaultFontError
		}
	}

	color := peerColors[peerColorIndex(userID)]

	dstImg := image.NewRGBA(image.Rect(0, 0, imageProfilePixelDimension, imageProfilePixelDimension))

	draw.Draw(dstImg, dstImg.Bounds(), &image.Uniform{color}, image.Point{}, draw.Src)

	size := float64(imageProfilePixelDimension / 2)

	opts := truetype.Options{}
	opts.Size = size
	face := truetype.NewFace(font, &opts)

	d := &xfont.Drawer{
		Dst:  dstImg,
		Src:  image.White,
		Face: face,
	}

	bounds, _, ok := face.GlyphBounds(initial)

	if !ok {
		return nil, GlyphError
	}

	// Centred on the drawn shape: Persian letters reach below the baseline.
	x := (fixed.I(imageProfilePixelDimension) - bounds.Min.X - bounds.Max.X) / 2
	y := (fixed.I(imageProfilePixelDimension) - bounds.Min.Y - bounds.Max.Y) / 2

	d.Dot = fixed.Point26_6{
		X: x,
		Y: y,
	}
	d.DrawString(string(initial))

	buf := new(bytes.Buffer)

	enc := png.Encoder{
		CompressionLevel: png.BestCompression,
	}
	if imgErr := enc.Encode(buf, dstImg); imgErr != nil {
		return nil, ImageEncodingError
	}

	return buf.Bytes(), nil
}

func getFont(initialFont string) (*truetype.Font, error) {
	// Some people have the old default font still set, so just treat that as if they're using the new default
	if initialFont == "luximbi.ttf" {
		initialFont = "nunito-bold.ttf"
	}

	fontDir, _ := fileutils.FindDir("fonts")
	fontBytes, err := os.ReadFile(filepath.Join(fontDir, initialFont))
	if err != nil {
		return nil, err
	}

	return freetype.ParseFont(fontBytes)
}
