extends RefCounted

const Geometry = preload("res://src/geometry.gd")
const INK := Color("111a21")
const GUN := Color("27353c")
const STEEL := Color("73838a")
const ORANGE := Color("ff6c24")
const ICE := Color("48ead9")
const GEAR := Color("5f674e")
const SKIN := Color("aea778")
const INFECTED := Color("b8d174")
const GRIP := Color("473e32")

var ink := Geometry.material()
var cache := {}
var theme: String

func _init(kind: String) -> void:
	theme = kind
	Geometry.light(ink, theme, 0.25)
	var cast := ShaderMaterial.new()
	cast.shader = preload("res://src/cast.gdshader")
	cast.set_shader_parameter("ground", load("res://ground/" + theme + ".webp"))
	cast.set_shader_parameter("extent", preload("res://arena.json").data.floorSize)
	ink.next_pass = cast

func mesh(key: String) -> ArrayMesh:
	if cache.has(key): return cache[key]
	var g := Geometry.new()
	match key:
		"heavy", "heavy-teal", "scout", "scout-gold":
			_operator(g, key.begins_with("heavy"), key in ["heavy", "scout-gold"])
		"heavy-leg", "scout-leg", "infected-leg", "boss-leg": _leg(g, key)
		"shambler", "armored", "bloated", "spitter", "runner": _infected(g, key)
		"shambler1", "shambler2", "shambler3": _infected(g, "shambler", key.right(1).to_int())
		"boss": _boss(g)
		"rotor": _barrels(g)
		"turret": _turret(g)
		"nests": _nest(g)
		"rescues": _rescue(g)
		"reactors": _reactor(g)
		"weapon", "medkit", "ammo": _supply(g, key)
		"helicopter": _helicopter(g)
		"blades": _blades(g)
		"stain": _stain(g)
		_: _weapon(g, key)
	cache[key] = g.finish(ink)
	return cache[key]

func _leg(g: Geometry, key: String) -> void:
	var pants := Color("505748") if key == "heavy-leg" else Color("384d54")
	if key == "infected-leg": pants = Color("544843")
	if key == "boss-leg": pants = Color("433b31")
	g.tube(Vector3.ZERO, Vector3(0, -0.39, -0.07), 0.154, pants, 0.122, 6)
	g.tube(Vector3(0, -0.37, -0.07), Vector3(0, -0.74, 0.02), 0.129, pants.darkened(0.13), 0.103, 6)
	g.box(Vector3(0, -0.755, -0.053), Vector3(0.235, 0.19, 0.36), INK)
	if key != "infected-leg":
		g.box(Vector3(0, -0.39, -0.153), Vector3(0.23, 0.23, 0.106), GUN)
		g.box(Vector3(0, -0.54, -0.021), Vector3(0.248, 0.063, 0.26), GRIP)

func _operator(g: Geometry, heavy: bool, lead: bool) -> void:
	var cloth := Color("737b5c") if heavy else Color("46717c")
	var patch := Geometry.lit(ORANGE if lead else ICE)
	var plate := Color("454f42") if heavy else Color("283f4b")
	var width := 0.67 if heavy else 0.54
	# Flak jacket, belt, pouches and radio pack.
	g.tube(Vector3(0, -0.06, 0), Vector3(0, 0.59, -0.065), 0.28, cloth, width * 0.57)
	g.box(Vector3(0, 0.335, -0.06), Vector3(width, 0.53, 0.48), plate)
	g.box(Vector3(0, 0.05, 0), Vector3(width + 0.025, 0.13, 0.51), INK)
	for i in 3:
		g.box(Vector3(-0.18 + i * 0.18, 0.235, -0.33), Vector3(0.152, 0.24, 0.13), GEAR)
	g.box(Vector3(0, 0.36, 0.29), Vector3(width * 0.83, 0.67, 0.305), INK)
	g.box(Vector3(0, 0.4, 0.35), Vector3(width * 0.74, 0.51, 0.31), cloth)
	g.box(Vector3(0, 0.46, 0.514), Vector3(0.33, 0.092, 0.04), patch)
	g.beam(Vector3(0.21, 0.6, 0.3), Vector3(0.26, 1.035, 0.37), 0.026, INK)
	for side in [-1, 1]:
		var x: float = side * width * 0.59
		g.box(Vector3(x, 0.1, 0.05), Vector3(0.14, 0.2, 0.28), cloth)
		var shoulder := Vector3(x, 0.54, -0.055)
		var elbow := Vector3(x * 0.94, 0.25, -0.475 if side == -1 else -0.33)
		var hand := Vector3(0.135, 0.45, -0.545 if side == 1 else -0.806)
		g.tube(shoulder, elbow, 0.153, cloth, 0.119, 6)
		g.tube(elbow, hand, 0.127, cloth, 0.086, 6)
		g.tube(elbow.lerp(hand, 0.2), elbow.lerp(hand, 0.66), 0.128, plate, 0.124, 6)
		g.box(hand, Vector3(0.18, 0.18, 0.18), INK)
		g.box(shoulder, Vector3(0.265, 0.246, 0.32), plate)
		g.box(shoulder + Vector3(0, 0.045, 0), Vector3(0.278, 0.09, 0.329), patch)
	# Helmet brim, face wrap, visor, radio ear cups and head lamp.
	g.tube(Vector3(0, 0.606, -0.124), Vector3(0, 1.058, -0.124), 0.17, INK, 0.268)
	g.box(Vector3(0, 0.866, -0.348), Vector3(0.37, 0.125, 0.117), patch)
	g.tube(Vector3(0, 0.951, -0.13), Vector3(0, 1.087, -0.13), 0.325, cloth, 0.285, 10)
	g.tube(Vector3(0, 1.085, -0.13), Vector3(0, 1.17, -0.13), 0.281, cloth, 0.18, 10)
	g.box(Vector3(0, 0.991, -0.42), Vector3(0.18, 0.177, 0.122), INK)
	g.box(Vector3(0, 0.994, -0.489), Vector3(0.102, 0.072, 0.036), patch)
	g.box(Vector3(0, 1.105, -0.105), Vector3(0.077, 0.139, 0.464), plate)
	for side in [-1, 1]:
		g.box(Vector3(side * 0.257, 0.872, -0.09), Vector3(0.113, 0.226, 0.217), GUN)
	if not heavy:
		g.tube(Vector3(0, 0.94, 0.104), Vector3(0, 0.73, 0.54), 0.125, GRIP, 0.04)

func _weapon(g: Geometry, id: String) -> void:
	var length := 1.0
	var tint := STEEL
	match id:
		"pistol": length = 0.659
		"sniper": length = 1.61
		"shotgun": length = 1.18; tint = Color("a9703c")
		"rocket": length = 1.16; tint = GEAR
		"disintegrator": length = 1.34; tint = Geometry.lit(ICE)
		"flamethrower": tint = ORANGE
		"minigun": length = 1.29
	g.box(Vector3(0, 0, -0.23), Vector3(0.17, 0.217, 0.61), INK)
	g.box(Vector3(0, -0.15, -0.28), Vector3(0.119, 0.29, 0.166), GUN)
	g.tube(Vector3(0, 0, -0.36), Vector3(0, 0, -length), 0.074 if id != "rocket" else 0.176, tint)
	g.tube(Vector3(0, 0, -length), Vector3(0, 0, -length-0.127), 0.094, INK)
	g.box(Vector3(0, 0.116, -0.24), Vector3(0.113, 0.059, 0.43), STEEL)
	if id in ["rifle", "sniper", "shotgun"]:
		g.box(Vector3(0, 0, -0.648), Vector3(0.149, 0.144, 0.39), GUN)
		g.box(Vector3(0, 0.084, -0.776), Vector3(0.059, 0.124, 0.061), INK)
	if id == "minigun":
		for i in 8:
			var start := Vector3(cos(i * PI / 4) * 0.101, sin(i * PI / 4) * 0.101, -0.47)
			g.tube(start, start + Vector3.FORWARD * 0.974, 0.038, STEEL, 0.038, 5)
		g.tube(Vector3(0, 0, -1.08), Vector3(0, 0, -1.229), 0.157, INK)
	if id == "sniper":
		g.tube(Vector3(0, 0.188, -0.04), Vector3(0, 0.188, -0.45), 0.094, INK)

func _infected(g: Geometry, kind: String, variant := 0) -> void:
	var cloth: Color = {"shambler": Color("8d7961"), "runner": Color("ba442f"),
		"spitter": Color("477555"), "armored": Color("414956"), "bloated": Color("ab6f46")}[kind]
	if variant > 0: cloth = [Color("516662"), Color("774437"), Color("928975")][variant - 1]
	var skin := Color("91a46d") if kind != "spitter" else Color("9ddc53")
	var bulk := 0.46 if kind in ["armored", "bloated"] else 0.316
	g.tube(Vector3(0, 0.0, 0), Vector3(0, 0.52, -0.146), bulk * 0.8, cloth, bulk, 7)
	g.tube(Vector3(0, -0.054, 0), Vector3(0, 0.057, 0), bulk * 0.84, GRIP, bulk * 0.86, 7)
	# Ripped collar, contrasting seams and irregular patches of dark hair.
	g.tube(Vector3(0, 0.456, -0.15), Vector3(0, 0.558, -0.185), bulk * 1.05, cloth.darkened(0.27), bulk * 0.93, 7)
	g.beam(Vector3(-0.09, 0.447, -0.413), Vector3(0.103, 0.071,-0.296), 0.067, cloth.darkened(0.52))
	g.tube(Vector3(0, 0.47, -0.24), Vector3(0, 0.91, -0.33), 0.17, skin, 0.263, 7)
	g.tube(Vector3(0, 0.91, -0.33), Vector3(0, 0.96, -0.33), 0.263, skin, 0.118, 7)
	if variant in [1, 2] or kind == "runner":
		g.tube(Vector3(0, 0.895, -0.313), Vector3(0.054, 1.037, -0.283), 0.264, GRIP, 0.146, 7)
		g.tube(Vector3(0.02, 0.9, -0.16), Vector3(0.08, 0.602, -0.055), 0.132, GRIP, 0.086, 5)
	if variant == 3:
		g.tube(Vector3(0, 0.872, -0.32), Vector3(0, 1.059, -0.32), 0.297, Color("ee992b"), 0.197, 7)
		g.box(Vector3(0, 0.884, -0.496), Vector3(0.54, 0.061, 0.264), Color("d8922a"))
	g.box(Vector3(0, 0.682, -0.536), Vector3(0.155, 0.129, 0.084), Color("512425"))
	for side in [-1, 1]:
		g.box(Vector3(0.114 * side, 0.812, -0.535), Vector3(0.121, 0.078, 0.09), Geometry.lit(Color("ff5a38")))
		var shoulder := Vector3(bulk * side, 0.456, -0.142)
		var lift := sin(variant * 2.7 + side * 2.1)
		var elbow := Vector3((bulk + 0.06) * side, 0.326 + lift * 0.18, -0.478)
		var hand := Vector3(bulk * side, 0.483 + lift * 0.275, -0.863)
		g.tube(shoulder, elbow, 0.129, cloth, 0.106, 5)
		g.tube(elbow, hand, 0.097, skin, 0.07, 5)
		g.box(hand, Vector3(0.152, 0.155, 0.18), skin)
		for i in 3:
			var knuckle := hand + Vector3((i - 1) * 0.054, 0.034, -0.068)
			g.beam(knuckle, knuckle + Vector3(0, -0.041, -0.128 + i * 0.012), 0.042, skin)
	if kind == "armored":
		g.box(Vector3(0, 0.27, -0.061), Vector3(0.87, 0.56, 0.65), GUN)
		g.tube(Vector3(0, 0.86, -0.33), Vector3(0, 1.095, -0.33), 0.325, STEEL, 0.206)
		g.box(Vector3(0, 0.348, -0.393), Vector3(0.57, 0.08, 0.032), Color("d4c078"))
	if kind == "bloated" or kind == "spitter":
		for i in 4:
			var p := Vector3(0.17 * (-1 if i % 2 else 1), 0.12 + i * 0.124, 0.152)
			g.tube(p, p + Vector3(0, 0.174, 0), 0.195, Geometry.lit(INFECTED if kind == "spitter" else ORANGE), 0.117, 6)

func _boss(g: Geometry) -> void:
	var accent: Color = {"nests": ICE, "rescues": ORANGE, "reactors": Color("66e8ff")}[theme]
	var glow := Geometry.lit(accent)
	_infected(g, "armored")
	g.box(Vector3(0, 0.507, 0.257), Vector3(0.98, 0.82, 0.51), INK)
	for side in [-1, 1]:
		var x: float = 0.5 * side
		g.box(Vector3(x, 0.54, -0.07), Vector3(0.392, 0.41, 0.59), STEEL)
		g.box(Vector3(x, 0.507, -0.07), Vector3(0.41, 0.09, 0.601), glow)
		g.tube(Vector3(x * 0.65, 0.2, 0.45), Vector3(x * 0.65, 1.0, 0.45), 0.15, GUN)
		g.tube(Vector3(x * 0.65, 0.53, 0.45), Vector3(x * 0.65, 0.87, 0.45), 0.162, glow)
		g.box(Vector3(x, 0.28, -0.51), Vector3(0.32, 0.35, 0.4), Color("646454"))
		match theme:
			"nests":
				# Bony spines arch over the Harvester's chemical tanks.
				for i in 3:
					var root := Vector3(x * (0.5 + i * 0.296), 0.75, 0.19)
					var tip := root + Vector3(x * 0.602, 0.569 - i * 0.12, 0.17)
					g.tube(root, tip, 0.113, Color("aec287"), 0.007, 6)
					g.tube(root, root.lerp(tip, 0.346), 0.127, glow, 0.091, 6)
			"rescues":
				g.box(Vector3(x, 0.73, -0.02), Vector3(0.57, 0.24, 0.81), GUN)
				for i in 3:
					g.box(Vector3(x * 1.596, 0.746, -0.252 + i * 0.274), Vector3(0.062, 0.23, 0.103), glow, Basis(Vector3.RIGHT, -0.44))
			"reactors":
				g.tube(Vector3(x * 0.64, 0.903, 0.48), Vector3(x * 0.75, 1.472, 0.48), 0.127, GUN)
				g.tube(Vector3(x * 0.68, 1.08, 0.48), Vector3(x * 0.731, 1.37, 0.48), 0.135, glow)
				g.box(Vector3(x, 0.675, -0.092), Vector3(0.49, 0.25, 0.72), Color("c4dedb"))
	g.box(Vector3(0, 0.807, -0.565), Vector3(0.432, 0.098, 0.099), glow)
	g.box(Vector3(0.35, 0.24, -0.795), Vector3(0.52, 0.51, 0.67), INK)
	g.tube(Vector3(0.35, 0.24, -0.95), Vector3(0.35, 0.24, -1.14), 0.343, Color("956332"))

func _barrels(g: Geometry) -> void:
	for i in 8:
		var center := Vector3(cos(i * PI / 4), sin(i * PI / 4), 0) * 0.195
		g.tube(center, center + Vector3(0, 0, -0.975), 0.071, STEEL, 0.07, 6)
		g.tube(center + Vector3(0, 0, -0.97), center + Vector3(0, 0, -0.99), 0.045, INK, 0.047, 6)
	for z in [-0.25, -0.76]:
		g.tube(Vector3(0, 0, z), Vector3(0, 0, z - 0.12), 0.28, GUN, 0.28, 12)

func _turret(g: Geometry) -> void:
	for i in 3:
		var a := TAU / 3.0 * i
		g.beam(Vector3(0, 0.71, 0), Vector3(cos(a), 0, sin(a)) * 0.62, 0.128, GUN)
	g.box(Vector3(0, 0.932, 0), Vector3(0.7, 0.456, 0.61), GEAR)
	g.box(Vector3(0, 1.181, 0), Vector3(0.36, 0.113, 0.228), Geometry.lit(ORANGE))
	g.tube(Vector3(0, 0.94, 0), Vector3(0, 0.94, -1.19), 0.11, INK)

func _nest(g: Geometry) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 43
	g.tube(Vector3.ZERO, Vector3(0, 1.22, 0), 1.34, Color("343b38"), 0.82, 11)
	g.tube(Vector3(0, 0.72, 0), Vector3(0, 2.22, 0), 0.64, Geometry.lit(ICE), 0.35, 7)
	for i in 19:
		var a := i * TAU / 19
		var dir := Vector3(cos(a), 0, sin(a))
		var root := dir * 1.12 + Vector3.UP * 0.27
		var peak := dir * rng.randf_range(0.54, 1.09) + Vector3.UP * rng.randf_range(1.15, 2.19)
		g.tube(root, dir * rng.randf_range(1.6, 2.35), 0.25, Color("534444"), 0.03, 5)
		g.tube(root, peak, 0.29, Color("32474a"), 0.073, 5)
		g.tube(peak, peak + dir * 0.28 + Vector3.UP * 0.26, 0.094, Color("c6d8a9"), 0.0, 6)
		var pod := root.lerp(peak, rng.randf())
		g.tube(pod, pod + Vector3.UP * 0.23, 0.19, Geometry.lit(ICE.darkened(rng.randf() * 0.4)), 0.11, 6)

func _rescue(g: Geometry) -> void:
	for i in 3:
		var p := Vector3(i * 0.67 - 0.65, 0, -0.44 if i == 0 else 0)
		g.tube(p, p + Vector3.UP * 0.93, 0.263, [GEAR, ORANGE, STEEL][i], 0.296)
		g.tube(p + Vector3.UP * 0.91, p + Vector3.UP * 1.32, 0.188, Color("bf936a"), 0.232)
		g.tube(p + Vector3.UP * 1.29, p + Vector3.UP * 1.45, 0.247, GRIP, 0.118)
	for i in 2:
		g.box(Vector3(0, 0.18 + i * 0.338, 0.69), Vector3(2.55, 0.327, 0.47), GEAR)
	g.beam(Vector3(-1.02, 0.04, 0), Vector3(-1.02, 2.54, 0), 0.077, INK)
	g.box(Vector3(-0.67, 2.25, 0), Vector3(0.71, 0.46, 0.052), Geometry.lit(ORANGE))

func _reactor(g: Geometry) -> void:
	for spec in [[0, 0.3, 1.32, GUN], [0.3, 0.71, 0.946, STEEL], [0.71, 1.98, 0.783, Geometry.lit(ICE)], [1.98, 2.27, 0.93, GUN], [2.27, 2.43, 0.67, STEEL]]:
		g.tube(Vector3.UP * spec[0], Vector3.UP * spec[1], spec[2], spec[3], -1, 12)
	for i in 6:
		var p := Vector3(cos(i * PI / 3), 0, sin(i * PI / 3)) * 0.79
		g.box(p + Vector3.UP * 1.2, Vector3(0.17, 1.96, 0.17), GUN)
	g.box(Vector3(0, 0.68, 1.08), Vector3(0.83, 1.15, 0.4), INK)
	g.box(Vector3(0, 1.22, 1.08), Vector3(0.68, 0.09, 0.34), Geometry.lit(ORANGE))

func _supply(g: Geometry, kind: String) -> void:
	var color: Color = {"ammo": ICE, "weapon": ORANGE, "medkit": Color("faf8e6")}[kind]
	g.box(Vector3.ZERO, Vector3(0.77, 0.415, 0.55), Color("a93128") if kind == "medkit" else GUN)
	g.box(Vector3(0, 0.121, 0), Vector3(0.801, 0.056, 0.576), Geometry.lit(color))
	if kind == "medkit":
		g.box(Vector3(0, 0.227, 0), Vector3(0.41, 0.047, 0.14), color)
		g.box(Vector3(0, 0.227, 0), Vector3(0.14, 0.047, 0.41), color)
	else:
		for x in [-0.19, 0, 0.19]:
			g.box(Vector3(x, 0.23, 0), Vector3(0.106, 0.056, 0.338), Geometry.lit(color))

func _helicopter(g: Geometry) -> void:
	g.tube(Vector3(0, 0, -2.37), Vector3(0, 0, 2.15), 1.04, GEAR, 1.16, 10)
	g.tube(Vector3(0, 0, -2.37), Vector3(0, -0.31, -3.36), 1.04, GUN, 0.54)
	g.tube(Vector3(0, 0, 1.86), Vector3(0, 0.92, 6.51), 0.784, GEAR, 0.191)
	g.beam(Vector3(0, 0.9, 6.39), Vector3(0, 2.4, 6.9), 0.24, GEAR, 0.78)
	g.box(Vector3(0, 1.17, 0), Vector3(1.42, 0.51, 2.9), GUN)
	g.tube(Vector3(0, 1.3, 0), Vector3(0, 1.88, 0), 0.167, INK)
	for s in [-1, 1]:
		g.box(Vector3(s * 1.05, 0.25, -0.43), Vector3(0.16, 0.54, 2.43), INK)
		g.box(Vector3(s * 1.16, -1.144, -0.285), Vector3(0.126, 0.126, 4.33), INK)
		g.box(Vector3(s * 1.18, 0, 0.86), Vector3(0.2, 0.26, 0.32), Geometry.lit(ORANGE))
		for z in [-1.51, 0.83]:
			g.beam(Vector3(s * 0.7, -0.41, z), Vector3(s * 1.16, -1.14, z), 0.12, INK)

func _blades(g: Geometry) -> void:
	for a in [0, PI * 0.5]:
		g.box(Vector3.ZERO, Vector3(12.54, 0.061, 0.29), INK, Basis(Vector3.UP, a))

func _stain(g: Geometry) -> void:
	var tint := Geometry.lit(Color("511f21"))
	for i in 13:
		var theta := i * 2.4
		var p := Vector3(cos(theta), 0, sin(theta)) * (0.24 if i < 7 else 0.69)
		var size := 0.271 + 0.094 * sin(i * 1.6) if i < 7 else 0.08
		var right := Vector3.RIGHT * size
		var back := Vector3.BACK * size * 0.783
		g.quad(p + back, p + right, p - back, p - right, tint, Vector3.UP)
