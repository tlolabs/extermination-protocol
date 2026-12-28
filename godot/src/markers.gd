extends Node2D

const Game = preload("res://src/encounter.gd")
const Arena = preload("res://src/arena.gd")
const GOLD := Color("ffbe59")
const MINT := Color("54f4d8")
const ALERT := Color("ff5a3a")
const DARK := Color("07161b")
var game: Game
var camera: Camera3D
var lamps: Array[Vector3]
var glow := GradientTexture2D.new()
var bursts: Array[Dictionary] = []
var clock := 0.0
var scale_px := 1.0
var pixel_ratio := 1.0
var meter := 48.0

func setup(simulation: Game, cam: Camera3D, beacons: Array[Vector3]) -> void:
	game = simulation
	camera = cam
	lamps = beacons
	glow.width = 96
	glow.height = 96
	glow.fill = GradientTexture2D.FILL_RADIAL
	glow.fill_from = Vector2(0.5, 0.5)
	glow.fill_to = Vector2(1, 0.5)
	var gradient := Gradient.new()
	gradient.colors = PackedColorArray([Color.WHITE, Color(Color.WHITE, 0.34), Color(Color.WHITE, 0.0)])
	gradient.offsets = PackedFloat32Array([0.0, 0.31, 1.0])
	glow.gradient = gradient

func burst(id: String, start: Vector2, end: Vector2, size: float, tint: Color) -> void:
	var time := 0.095
	if id == "blast": time = 0.42
	if id in ["sweep", "disintegrator", "acid"]: time = 0.21
	bursts.append({"id": id, "start": start, "end": end, "width": size,
		"color": tint, "time": time, "remaining": time})

func advance(dt: float) -> void:
	clock += dt
	for i in range(bursts.size() - 1, -1, -1):
		bursts[i].remaining -= dt
		if bursts[i].remaining <= 0: bursts.remove_at(i)
	queue_redraw()

func _point(pos: Vector2, height := 0.0) -> Vector2:
	return camera.unproject_position(Arena.ground(pos, height))

func _light(pos: Vector2, size: float, tint: Color) -> void:
	draw_texture_rect(glow, Rect2(pos - Vector2.ONE * size, Vector2.ONE * size * 2.0), false, tint)

func _solid(points: PackedVector2Array, tint: Color) -> void:
	var colors := PackedColorArray()
	colors.resize(points.size())
	colors.fill(tint)
	draw_polygon(points, colors)

func _ring(pos: Vector2, radius: float, tint: Color, opacity := 0.0, width := 0.042) -> void:
	if radius < 0.01: return
	draw_set_transform(_point(pos, 0.04), 0, Vector2(1, 1 / Arena.ROOT_3))
	if opacity > 0:
		var points := PackedVector2Array()
		for i in 32: points.append(Vector2.from_angle(i * TAU / 32) * meter * radius)
		_solid(points, Color(tint, opacity))
	if width > 0: draw_arc(Vector2.ZERO, meter * radius, 0, TAU, 56, tint, maxf(1.3, width * meter), true)
	draw_set_transform(Vector2.ZERO)

func _bar(pos: Vector2, fraction: float, color: Color, length := 41.0) -> void:
	var size := Vector2(length, 4.5) * scale_px
	var rect := Rect2(pos - size * 0.5, size)
	draw_rect(rect.grow(1.5 * scale_px), DARK)
	draw_rect(Rect2(rect.position, Vector2(size.x * clampf(fraction, 0, 1), size.y)), color)

func _diamond(at: Vector2, color: Color, label: String) -> void:
	var s := 16 * scale_px
	var points := PackedVector2Array([at + Vector2.UP * s, at + Vector2.RIGHT * s,
		at + Vector2.DOWN * s, at + Vector2.LEFT * s])
	_solid(points, DARK)
	points.append(points[0])
	draw_polyline(points, color, scale_px * 2.0, true)
	draw_string(ThemeDB.fallback_font, at + Vector2(-s, 5 * scale_px), label, HORIZONTAL_ALIGNMENT_CENTER, 2*s, int(14 * scale_px), color)

func _extent(pixel: Vector2, screen: Vector2) -> float:
	var safe := screen * (Vector2(0.36, 0.244) if screen.x < screen.y else Vector2(0.415, 0.295))
	var diff := pixel - screen * 0.5
	return maxf(absf(diff.x) / safe.x, absf(diff.y) / safe.y)

func _waypoint(pixel: Vector2, color: Color, label: String, screen: Vector2) -> void:
	var extent := _extent(pixel, screen)
	if extent <= 1: return
	var diff := pixel - screen * 0.5
	var indicator := screen * 0.5 + diff / extent
	_diamond(indicator, color, label)
	var aim := diff.normalized()
	var tip := indicator + aim * 26 * scale_px
	var base := tip - aim * 7.5 * scale_px
	var perpendicular := aim.orthogonal() * 5.7 * scale_px
	_solid(PackedVector2Array([base + perpendicular, tip, base - perpendicular]), color)

func _draw() -> void:
	if not game: return
	var screen := get_viewport_rect().size
	meter = screen.y / camera.size
	scale_px = clampf(minf(screen.x, screen.y) / 820.0, 0.85 * pixel_ratio, 2.0) * game.settings.uiScale
	var pulse := 0.5 + 0.5 * sin(clock * 4.1)
	var lamp_color := Color("7deaff") if game.mission.objectiveKind == "reactors" else Color("ffb544")
	for lamp in lamps:
		var at := camera.unproject_position(lamp)
		_light(at, meter * 1.88, Color(lamp_color, 0.21 + pulse * 0.04))
		_light(at, meter * 0.74, Color(lamp_color, 0.33))
	for h in game.hazards:
		_ring(h.pos, h.radius, h.color, 0.06 + pulse * 0.11 if h.warning > 0 else 0.36)
		if h.warning > 0:
			_ring(h.pos, h.radius * h.warning, h.color, 0.06, 0.025)
	if game.windup > 0:
		var a := _point(game.boss.pos, 0.18)
		var b := _point(game.sweep, 0.18)
		draw_line(a, b, Color(ALERT, 0.22 + pulse * 0.15), meter * 1.42, true)
		draw_dashed_line(a, b, ALERT, 2.5 * scale_px, 14 * scale_px)
	for item in game.supplies:
		var color := MINT if item.kind == "ammo" else (Color.WHITE if item.kind == "medkit" else GOLD)
		_ring(item.pos, 0.6, color, 0.0, 0.026)
		_light(_point(item.pos, 0.35), meter * 0.87, Color(color, 0.25))
	var closest: Game.Unit
	var guide := game.operators[0] if game.operators[0].hp > 0 else game.operators[1]
	var distance := INF
	var nearest_badge := Vector2.ZERO
	var offset := Vector2(0, 25 + pulse * 3) * scale_px
	for site in game.sites:
		var badge := _point(site.pos, 2.8)
		var d := site.pos.distance_to(guide.pos)
		if d < distance:
			closest = site
			distance = d
			nearest_badge = badge - offset
		var nest := site.kind == "nests"
		var color := GOLD if game.settings.colorSafe else MINT
		_ring(site.pos, 1.9 if nest else Game.INTERACT_RADIUS, color, 0.0 if nest else 0.08, 0.044)
		_light(_point(site.pos, 1.26), meter * 2.12, Color(MINT if nest else color, 0.14 + pulse * 0.13))
		if _extent(badge - offset, screen) <= 1:
			_bar(badge, site.hp / site.maximum if nest else site.progress, color, 58.0)
			_diamond(badge - offset, color, str(site.number))
	if closest:
		_waypoint(nearest_badge, GOLD, str(closest.number), screen)
	elif game.boss:
		_waypoint(_point(game.boss.pos, 1.4), ALERT, "!", screen)
	elif game.phase == "evac":
		_ring(Vector2.ZERO, Game.PAD_RADIUS, MINT, 0.09 + 0.1 * pulse, 0.09)
		_waypoint(_point(Vector2.ZERO), MINT, "H", screen)
	for enemy in game.enemies:
		if enemy.hp < enemy.maximum and enemy.hp > 0:
			_bar(_point(enemy.pos, 2.18), enemy.hp / enemy.maximum, ALERT, 26)
	for p in game.operators:
		var color := GOLD if p.index == 0 else MINT
		if p.hp <= 0: color = ALERT
		_ring(p.pos, 0.77, DARK, 0.0, 0.107)
		_ring(p.pos, 0.77, color, 0.0, 0.064)
		var head := _point(p.pos, 2.47)
		if p.hp <= 0:
			var rescue := head - Vector2.DOWN * 21 * scale_px
			if _extent(rescue, screen) <= 1:
				_diamond(rescue, color, "+")
				_bar(head, p.revive, MINT)
			else:
				_waypoint(rescue, color, "+", screen)
		else:
			var w := 8 * scale_px
			var sign_points := PackedVector2Array([head, head + Vector2(-w,-w), head + Vector2(w,-w)])
			_solid(sign_points, color)
			sign_points.append(head)
			draw_polyline(sign_points, DARK, 1.2 * scale_px, true)
			if p.hit > 0: _bar(head - Vector2.DOWN * 14 * scale_px, p.hp / p.maximum, color)
	for fx in bursts:
		_draw_fx(fx)
	if not OS.has_feature("web"):
		var line := "%s   /   %s   %d/3     %d kills      %s" % [game.mission.name, game.phase, game.completed.size(), game.score, game.operators[0].weapon()]
		draw_string(ThemeDB.fallback_font, Vector2(16, 26), line, HORIZONTAL_ALIGNMENT_LEFT, -1, 17)
		if game.message_time > 0: draw_string(ThemeDB.fallback_font, Vector2(16, 52), game.message)

func _draw_fx(fx: Dictionary) -> void:
	var alpha: float = fx.remaining / fx.time
	var color := Color(fx.color, alpha)
	var at := _point(fx.end, 1.1)
	if fx.id == "blast":
		if game.settings.flashes: _light(at, meter * fx.width, Color(color, alpha * 0.73))
		_ring(fx.end, fx.width * (1 - alpha), color, 0.11 * alpha, 0.11)
		for i in 12:
			var dir := Vector2.from_angle(i * TAU / 12 + fx.end.x)
			var tip: Vector2 = at + dir * (1.0 - alpha) * meter * fx.width
			draw_line(tip, tip - dir * meter * 0.27, color, scale_px * 2, true)
		return
	var sweeping: bool = fx.id == "sweep"
	var origin := _point(fx.start, 2.43 if sweeping else 1.42)
	origin = origin.move_toward(at, meter * (2.1 if sweeping else 0.99))
	var width := maxf(scale_px * 1.3, meter * fx.width)
	draw_line(origin, at, Color(color, 0.16 * alpha), width * 3.3, true)
	draw_line(origin, at, color, width, true)
	if fx.id == "flamethrower":
		for i in 7:
			var center := origin.lerp(at, i / 7.0 + (1 - alpha) / 7.0)
			_light(center, meter * (0.34 + 0.09 * i), Color("ff7022", alpha * 0.84))
	if game.settings.flashes:
		_light(origin, meter * 0.66, color)
		_light(at, meter * 0.34, color)
		for i in 4:
			var dir := Vector2.from_angle(i * PI * 0.5 + fx.end.x)
			var tip := at + dir * (1.0 - alpha) * meter * 0.49
			draw_line(tip, tip + dir * meter * 0.14, color, scale_px * 1.8, true)
