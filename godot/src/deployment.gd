extends RefCounted

# F5 in the editor boots a standalone field exercise. The web host provides
# this same data shape from its saved campaign and seeded site selection.
const CATALOG = preload("res://catalog.json")

static func exercise(mission := "dead-harvest") -> Dictionary:
	var ammo := {}
	var mastery := {}
	for key in CATALOG.data.weapons:
		ammo[key] = CATALOG.data.weapons[key].reserve
		mastery[key] = 0
	var gear := {"unlocked": ["pistol", "rifle"], "loadout": ["pistol", "rifle"], "ammo": ammo}
	return {
		"missionId": mission, "seed": 215392, "players": 1, "soloRole": "heavy", "difficulty": "normal",
		"sites": [0, 2, 5], "completed": [], "score": 0, "health": [200, 200], "inventories": [gear, gear.duplicate(true)],
		"upgrades": {"health": 0, "speed": 0, "armor": 0, "revive": 0, "turret": 0, "camouflage": 0, "weapons": mastery},
		"settings": {"aimAssist": 1, "screenShake": true, "flashes": true, "blood": true, "colorSafe": true, "subtitles": true, "uiScale": 1}
	}

static func idle() -> Dictionary:
	return {"x": 0.0, "y": 0.0, "fire": false, "ability": false, "use": false, "slot": -1}

static func native_input() -> Array:
	var cmd := idle()
	cmd.x = int(Input.is_key_pressed(KEY_D)) - int(Input.is_key_pressed(KEY_A))
	cmd.y = int(Input.is_key_pressed(KEY_S)) - int(Input.is_key_pressed(KEY_W))
	cmd.fire = Input.is_key_pressed(KEY_SPACE) or Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)
	cmd.ability = Input.is_key_pressed(KEY_Q)
	cmd.use = Input.is_key_pressed(KEY_E)
	for i in 4:
		if Input.is_key_pressed(KEY_1 + i): cmd.slot = i
	return [cmd, idle()]
