extends Node3D

const Game = preload("res://src/encounter.gd")
const Field = preload("res://src/battlefield.gd")
const Arena = preload("res://src/arena.gd")
const Deployment = preload("res://src/deployment.gd")

var game: Game
var field: Field
var bridge: JavaScriptObject
var suspended := false
var hud_timer := 0.0

func _ready() -> void:
	if OS.has_feature("web"):
		bridge = JavaScriptBridge.get_interface("field")
	var config: Dictionary = JSON.parse_string(bridge.config()) if bridge else Deployment.exercise()
	game = Game.new(config)
	field = Field.new()
	add_child(field)
	field.setup(game)
	game.saved.connect(func(data): _send("checkpoint", data))
	game.finished.connect(func(data): _send("result", data))
	if bridge:
		get_viewport().size_changed.connect(_display_scale)
		_display_scale()
		game.sound.connect(func(id): bridge.sound(id))
		_send("ready", _hud())

func _display_scale() -> void:
	field.markers.pixel_ratio = bridge.pixelRatio

func _unhandled_key_input(event: InputEvent) -> void:
	if bridge or not event.is_pressed() or event.is_echo(): return
	if event.keycode == KEY_ESCAPE: suspended = not suspended
	if event.keycode == KEY_R: get_tree().reload_current_scene()

func _physics_process(delta: float) -> void:
	if game.ended: return
	var controls: Array
	if bridge:
		var frame: Dictionary = JSON.parse_string(bridge.read())
		if frame.has("settings"): game.settings = frame.settings
		suspended = frame.paused
		if suspended: return
		controls = frame.input
		if frame.has("aim"):
			controls[0].aim = field.aim_point(Vector2(frame.aim[0], frame.aim[1]))
	else:
		if suspended: return
		controls = Deployment.native_input()
	game.tick(delta, controls)
	hud_timer -= delta
	if bridge and not game.ended and hud_timer <= 0:
		hud_timer = 0.1
		_send("hud", _hud())

func _process(delta: float) -> void:
	if not suspended and not game.ended: field.update_view(minf(delta, 0.06))

func _send(kind: String, data: Dictionary) -> void:
	if bridge: bridge.send(kind, JSON.stringify(data))

func _pin(pos: Vector2) -> Array:
	var pixel := Arena.project(pos) * 1.34
	return [snappedf(50 + pixel.x, 0.1), snappedf(30 + pixel.y, 0.1)]

func _hud() -> Dictionary:
	var squad := []
	var pins := []
	var foes := []
	var prompt := ""
	var interacting := 0
	for p in game.operators:
		var weapon := p.weapon()
		squad.append({"role": p.kind, "hp": ceili(p.hp), "max": ceili(p.maximum), "weapon": weapon,
			"ammo": p.inventory.ammo[weapon], "slot": p.slot, "loadout": p.inventory.loadout,
			"ability": ceili(p.cooldown), "pos": _pin(p.pos), "revive": p.revive})
		if p.hp <= 0: prompt = "revive"
	for site in game.sites:
		pins.append(_pin(site.pos))
		if site.kind == "nests" or prompt == "revive": continue
		for p in game.operators:
			if game.solo and p.index == 1 and site.kind == "reactors": continue
			if p.pos.distance_to(site.pos) <= Game.INTERACT_RADIUS:
				prompt = "hold" if site.kind == "rescues" else ("clear" if game._nearby(site.pos, 3.5) else "use")
				interacting = p.index
				break
	for unit in game.enemies: foes.append(_pin(unit.pos))
	if game.boss: pins.append(_pin(game.boss.pos))
	if game.phase == "evac": pins.append(_pin(Vector2.ZERO))
	return {
		"active": game.active, "elapsed": floori(game.elapsed), "phase": game.phase,
		"score": game.score, "completed": game.completed.size(), "squad": squad,
		"objectives": pins, "enemies": foes, "prompt": prompt, "operator": interacting,
		"radio": game.message if game.settings.subtitles and game.message_time > 0 else "",
		"boss": game.boss.hp / game.boss.maximum if game.boss else 0.0,
		"phaseTwo": game.phase_two, "warning": game.windup > 0,
		"extract": game.timer / Game.HOLD_TIME if game.phase == "evac" else 0.0
	}
