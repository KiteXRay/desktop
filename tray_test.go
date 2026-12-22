package main

import (
	"path/filepath"
	"reflect"
	"testing"
	"time"
	"unsafe"

	"github.com/KiteXRay/desktop/internal/connlist"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"
)

var trayModeLabels = map[string]string{
	"tunnel": "Tunnel",
	"proxy":  "Proxy",
	"bridge": "Bridge",
}

// newTestTray builds a controller around a tray that is never run. Without a
// platform implementation the tray only stores its menu, so no GUI is needed.
func newTestTray(t *testing.T) (*App, *TrayController) {
	t.Helper()
	saveFile := NewSaveFileWithPath(filepath.Join(t.TempDir(), "connections.json"))
	app := &App{
		items:      connlist.New(),
		saveFile:   saveFile,
		stopTicker: make(chan struct{}),
		tunnelMode: saveFile.GetTunnelMode(),
	}
	tc := &TrayController{app: app, tray: &application.SystemTray{}}
	app.onTrayUpdate = tc.updateMenu
	tc.updateMenu()
	return app, tc
}

// unexportedField reads a field that Wails does not expose. It fails the test
// if a Wails upgrade renames the field or changes its type.
func unexportedField[T any](t *testing.T, ptr any, name string) T {
	t.Helper()
	field := reflect.ValueOf(ptr).Elem().FieldByName(name)
	require.True(t, field.IsValid(), "%T has no field %q", ptr, name)
	value, ok := reflect.NewAt(field.Type(), unsafe.Pointer(field.UnsafeAddr())).Elem().Interface().(T)
	require.True(t, ok, "%T.%s has unexpected type %s", ptr, name, field.Type())
	return value
}

// modeMenu returns the "Mode" submenu currently set on the tray. The menu is
// rebuilt on every update, so items must be looked up again after a change.
func modeMenu(t *testing.T, tc *TrayController) *application.Menu {
	t.Helper()
	tc.mu.Lock()
	defer tc.mu.Unlock()
	menu := unexportedField[*application.Menu](t, tc.tray, "menu")
	require.NotNil(t, menu, "tray should have a menu")
	parent := menu.ItemAt(0)
	require.NotNil(t, parent)
	require.Equal(t, "Mode", parent.Label())
	require.True(t, parent.IsSubmenu())
	return parent.GetSubmenu()
}

func assertActiveMode(t *testing.T, tc *TrayController, active string) {
	t.Helper()
	menu := modeMenu(t, tc)
	for i, mode := range []string{"tunnel", "proxy", "bridge"} {
		item := menu.ItemAt(i)
		require.NotNil(t, item, "missing item for %s", mode)
		bullet := "○ "
		if mode == active {
			bullet = "● "
		}
		assert.Equal(t, bullet+trayModeLabels[mode], item.Label())
		assert.True(t, item.IsCheckbox())
		assert.Equal(t, mode == active, item.Checked(), "checked state of %s", mode)
	}
	assert.Nil(t, menu.ItemAt(3), "Mode should have exactly 3 items")
}

// waitForMode waits for a switch that runs in a goroutine to reach the menu.
func waitForMode(t *testing.T, app *App, tc *TrayController, mode string) {
	t.Helper()
	require.Eventually(t, func() bool {
		tc.mu.Lock()
		defer tc.mu.Unlock()
		menu := unexportedField[*application.Menu](t, tc.tray, "menu")
		return app.GetTunnelMode() == mode && menu.FindByLabel("● "+trayModeLabels[mode]) != nil
	}, time.Second, 10*time.Millisecond)
}

func TestTrayModeMenu_InitialState(t *testing.T) {
	app, tc := newTestTray(t)

	assert.Equal(t, "tunnel", app.GetTunnelMode())
	assertActiveMode(t, tc, "tunnel")
}

func TestTrayModeMenu_SwitchMode(t *testing.T) {
	app, tc := newTestTray(t)

	for _, mode := range []string{"proxy", "bridge", "tunnel"} {
		// SetTunnelMode refreshes the tray through onTrayUpdate.
		require.NoError(t, app.SetTunnelMode(mode))
		assert.Equal(t, mode, app.GetTunnelMode())
		assertActiveMode(t, tc, mode)
	}
}

func TestTrayModeMenu_SwitchModeViaTrayController(t *testing.T) {
	app, tc := newTestTray(t)

	tc.switchMode("proxy")

	waitForMode(t, app, tc, "proxy")
	assertActiveMode(t, tc, "proxy")
}

func TestTrayModeMenu_ClickTrigger(t *testing.T) {
	// Each item must switch to its own mode, not to the last one in the loop.
	for i, mode := range []string{"tunnel", "proxy", "bridge"} {
		t.Run(mode, func(t *testing.T) {
			app, tc := newTestTray(t)
			if mode == "tunnel" {
				require.NoError(t, app.SetTunnelMode("proxy"))
			}

			item := modeMenu(t, tc).ItemAt(i)
			require.NotNil(t, item)
			click := unexportedField[func(*application.Context)](t, item, "callback")
			require.NotNil(t, click, "item should have a click handler")
			click(nil)

			waitForMode(t, app, tc, mode)
			assertActiveMode(t, tc, mode)
		})
	}
}
