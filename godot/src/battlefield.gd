extends Node3D

const Arena = preload("res://src/arena.gd")
const Game = preload("res://src/encounter.gd")
const Geometry = preload("res://src/geometry.gd")
const Models = preload("res://src/models.gd")
const Scenery = preload("res://src/scenery.gd")
const Actor = preload("res://src/actor.gd")
const Markers = preload("res://src/markers.gd")

var camera := Camera3D.new()
var scenery := Scenery.new()
var model: Models
var markers := Markers.new()
var game: Game
var actors := {}
var fallen: Array[Actor] = []
var stains: Array[MeshInstance3D] = []
var supplies: Array[MeshInstance3D] = []
var helicopter: MeshInstance3D
var rotor: MeshInstance3D
var focus := Vector3(0, 0.8, 0)
var shadow := PlaneMesh.new()
var flash := Geometry.material(0.0, Vector3(0.54, 0.26, 0.14))
var stealth := Geometry.material(0.5, Vector3(0.01, 0.24, 0.27))
var shake := 0.0
var clock := 0.0

func setup(simulation: Game) -> void:
	game = simulation
	model = Models.new(game.mission.objectiveKind)
	flash.next_pass = model.ink.next_pass
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://src/contact.gdshader")
	shadow.size = Vector2.ONE
	shadow.material = mat
	add_child(scenery)
	scenery.setup(game.arena, model.theme)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.keep_aspect = Camera3D.KEEP_HEIGHT
	camera.far = 155
	add_child(camera)
	camera.current = true
	add_child(markers)
	markers.setup(game, camera, scenery.beacons)
	game.effect.connect(_effect)
	update_view(0.0, true)

func _effect(id: String, a: Vector2, b: Vector2, size: float, color: Color) -> void:
	if id == "splat":
		# Depth-test against actors and scenery, just like the ground.
		var patch := Geometry.place(self, model.mesh("stain"), Arena.ground(b, 0.017))
		patch.rotation.y = clock * 11.7
		patch.set_meta("end", clock + 8.5)
		stains.append(patch)
		return
	markers.burst(id, a, b, size, color)
	if id in ["sweep", "blast"]:
		shake = 0.125

func update_view(dt: float, instant := false) -> void:
	clock += dt
	_update_camera(dt, instant)
	var subjects: Array = [game.operators[0], game.operators[1]]
	if game.boss: subjects.append(game.boss)
	for site in game.sites:
		if site.pos.distance_squared_to(Vector2(focus.x, focus.z)) < 121.0: subjects.append(site)
	scenery.cutaway(subjects)
	for actor in actors.values(): actor.marked = false
	for p in game.operators: _sync(p, dt)
	for unit in game.enemies: _sync(unit, dt)
	for site in game.sites: _sync(site, dt)
	if game.boss: _sync(game.boss, dt)
	if game.sentry: _sync(game.sentry, dt)
	for unit in actors.keys():
		if not actors[unit].marked:
			if unit.hp <= 0 and unit.site == -1 and unit.kind != "boss":
				var actor: Actor = actors[unit]
				fallen.append(actor)
				actor.torso.material_override = null
				for leg in actor.legs: leg.material_override = null
			else:
				actors[unit].queue_free()
			actors.erase(unit)
	for i in range(fallen.size() - 1, -1, -1):
		if fallen[i].fall(dt):
			fallen[i].queue_free()
			fallen.remove_at(i)
	while not stains.is_empty() and (not game.settings.blood or stains.front().get_meta("end") <= clock):
		stains.pop_front().queue_free()
	_loot()
	if game.phase == "evac": _extraction(dt)
	markers.advance(dt)

func _sync(unit: Game.Unit, dt: float) -> void:
	if not actors.has(unit):
		var node := Actor.new()
		add_child(node)
		node.setup(unit, model, shadow)
		actors[unit] = node
	var actor: Actor = actors[unit]
	actor.marked = true
	actor.animate(unit, game, dt, flash, stealth)

func _loot() -> void:
	while supplies.size() > game.supplies.size():
		supplies.pop_back().queue_free()
	for i in game.supplies.size():
		var item: Dictionary = game.supplies[i]
		if i >= supplies.size(): supplies.append(Geometry.place(self, model.mesh(item.kind)))
		var crate := supplies[i]
		if crate.mesh != model.mesh(item.kind): crate.mesh = model.mesh(item.kind)
		crate.position = Arena.ground(item.pos, 0.45 + 0.11 * sin(clock * 2.6 + i))
		crate.rotation.y = clock * 0.78

func _extraction(dt: float) -> void:
	if not helicopter:
		helicopter = Geometry.place(self, model.mesh("helicopter"), Vector3(-9, 9, -17))
		helicopter.rotation.y = -2.77
		rotor = Geometry.place(helicopter, model.mesh("blades"), Vector3.UP * 1.94)
	rotor.rotation.y += dt * 19.2
	# Hover behind the pad, leaving the squad and remaining hostiles in view.
	helicopter.position = helicopter.position.lerp(Vector3(-2.4, 2.15, -3.5), 1 - exp(-1.1 * dt))

func _update_camera(dt: float, instant: bool) -> void:
	var a := game.operators[0].pos
	var b := game.operators[1].pos
	# Never zoom out across the entire map if the survivor needs to
	# fight through a crowd before circling back for a revive.
	if game.operators[0].hp <= 0:
		a = b + (a - b).limit_length(7.0)
	elif game.operators[1].hp <= 0 or game.solo:
		b = a + (b - a).limit_length(7.0)
	var center := (a + b) * 0.5
	var gap := Arena.project(a - b).abs()
	if game.solo and game.operators[0].hp > 0:
		center = a.lerp(b, 0.26)
	var window := get_viewport().get_visible_rect().size
	var aspect := window.x / maxf(1.0, window.y)
	var zoom: float = game.settings.get("cameraZoom", 1.0)
	var height := maxf(16.0, minf(25.0, 12.3 / aspect)) / zoom
	height = maxf(height, maxf((gap.x + 5) / aspect, gap.y + 7.0))
	var weight := 1.0 if instant else 1.0 - exp(-9.0 * dt)
	camera.size = lerpf(camera.size, height, weight)
	focus = focus.lerp(Arena.ground(center, 0.78), weight)
	shake = maxf(shake - dt * 0.69, 0.0)
	var offset := Vector3(sin(clock * 89.0), cos(clock * 66.0), 0) * (shake if game.settings.screenShake else 0.0)
	var target := focus + offset
	# Equal X, Y and Z offsets give exactly 45° yaw and 35.264° elevation.
	camera.look_at_from_position(target + Vector3.ONE * 42.0, target, Vector3.UP)

func aim_point(normalized: Vector2) -> Vector2:
	var pixel := normalized * get_viewport().get_visible_rect().size
	var from := camera.project_ray_origin(pixel)
	var point: Vector3 = Plane(Vector3.UP, 1.0).intersects_ray(from, camera.project_ray_normal(pixel))
	return Vector2(point.x, point.z)
