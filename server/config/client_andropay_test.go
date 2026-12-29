// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

package config

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/mattermost/mattermost/server/public/model"
)

func TestUnlicensedGitLabSignIn(t *testing.T) {
	cfg := &model.Config{}
	cfg.SetDefaults()

	assert.NotContains(t, GenerateLimitedClientConfig(cfg, "", nil), "EnableSignUpWithGitLab")

	cfg.GitLabSettings.Enable = model.NewPointer(true)
	cfg.GitLabSettings.ButtonText = model.NewPointer("CRM")
	props := GenerateLimitedClientConfig(cfg, "", nil)
	assert.Equal(t, "true", props["EnableSignUpWithGitLab"])
	assert.Equal(t, "CRM", props["GitLabButtonText"])
}
