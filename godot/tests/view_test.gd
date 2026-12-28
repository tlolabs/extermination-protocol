extends SceneTree

# Exercise the real camera, projection, rig and effects without a display.
const Game = preload("res://src/encounter.gd")
const Arena = preload("res://src/arena.gd")
const Deployment = preload("res://src/deployment.gd")
const Battlefield = preload("res://src/battlefield.gd")

var checks := 0
var failures := 0

func verify(ok: bool, label: String) -> void:
	checks += 1
	if not ok:
		failures += 1
		printerr("FAILED: ", label)

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var viewport := SubViewport.new()
	root.add_child(viewport)
	var options := Deployment.exercise()
	options.players = 2
	var game := Game.new(options)
	var field := Battlefield.new()
	viewport.add_child(field)
	field.setup(game)
	var cam := field.camera
	var a := game.operators[0]
	var b := game.operators[1]
	a.pos = Vector2(-5.28, 4.21)
	b.pos = -a.pos
	for resolution in [Vector2i(1280, 720), Vector2i(390, 844), Vector2i(844, 390)]:
		viewport.size = resolution
		await process_frame
		for zoom in [0.8, 1.0, 1.35]:
			game.settings.cameraZoom = zoom
			field.update_view(0.0, true)
			var axis := cam.global_basis.z
			verify(cam.projection == Camera3D.PROJECTION_ORTHOGONAL, "orthographic projection")
			verify(axis.distance_to(Vector3.ONE.normalized()) < 0.0001, "equal camera axes")
			var center := cam.unproject_position(Vector3.ZERO)
			var x := cam.unproject_position(Vector3.RIGHT) - center
			var z := cam.unproject_position(Vector3.BACK) - center
			var up := cam.unproject_position(Vector3.UP) - center
			verify(absf(x.angle() - PI / 6.0) < 0.0001, "ground runs at 30 degrees")
			verify(absf(x.length() - z.length()) < 0.001 and absf(x.length() - up.length()) < 0.001,
				"equal projected X, Y and Z lengths")
			for p in game.operators:
				var pixel := cam.unproject_position(Arena.ground(p.pos, 1.0))
				verify(viewport.get_visible_rect().has_point(pixel), "both operators framed")
				verify(p.pos.distance_to(field.aim_point(pixel / Vector2(resolution))) < 0.002, "mouse to world round trip")
	var enemy := game.enemies[0]
	game._damage(enemy, 9999, a)
	game.enemies.erase(enemy)
	field.update_view(0.016)
	verify(field.stains.size() == 1 and field.fallen.size() == 1, "3D elimination effects")
	game.settings.blood = false
	for i in 60: field.update_view(0.016)
	verify(field.stains.is_empty() and field.fallen.is_empty(), "visual effects expire")
	game._spawn_boss()
	field.update_view(0.016)
	verify(field.actors.has(game.boss), "boss and minigun rig instantiated")
	game._damage(game.boss, 99999, a)
	field.update_view(0.016)
	verify(field.rotor and field.helicopter, "extraction helicopter instantiated")
	viewport.queue_free()
	await process_frame
	print("Camera and scene tests: %d checks, %d failures" % [checks, failures])
	quit(1 if failures else 0)
