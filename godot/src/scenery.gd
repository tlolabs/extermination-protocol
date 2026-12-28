extends Node3D

const Geometry = preload("res://src/geometry.gd")
const Arena = preload("res://src/arena.gd")
const GUN := Color("233138")
const DARK := Color("131e24")
const STEEL := Color("708389")
const CONCRETE := Color("646e70")
const RUST := Color("91503a")
const WOOD := Color("926b43")
const PAINT := Color("c2b694")
const AMBER := Color("ffb338")
const ICE := Color("64f4ef")
const POST := Color("3b4646")
const TARP := Color("4a5741")

var ink := Geometry.material()
var ghost := Geometry.material(0.75)
var meshes := {}
var tall: Array[MeshInstance3D] = []
var heights := PackedFloat32Array()
var footprints: Array[Rect2] = []
var beacons: Array[Vector3] = []
var farm: bool
var lab: bool
var rng := RandomNumberGenerator.new()

func setup(arena: Arena, theme: String) -> void:
	rng.seed = 728
	farm = theme == "nests"
	lab = theme == "reactors"
	Geometry.light(ink, theme, 0.74 if lab else 1.22)
	Geometry.light(ghost, theme, 0.0)
	var ground := PlaneMesh.new()
	ground.size = Vector2.ONE * arena.MAP.data.floorSize
	var base := StandardMaterial3D.new()
	base.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	base.albedo_texture = load("res://ground/" + theme + ".webp")
	base.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	ground.material = base
	Geometry.place(self, ground)
	for spec in arena.blocks:
		var size := Vector2(spec[3], spec[4])
		var pos := Vector2(spec[1], spec[2])
		var part := Geometry.place(self, _structure(spec[0], size), Arena.ground(pos))
		if spec[0] != "crate":
			tall.append(part)
			footprints.append(Rect2(pos - size / 2.0, size))
	for p in arena.lights:
		var pos := Vector3(p[0], 0, p[1])
		var light := Geometry.place(self, _structure("light", Vector2.ZERO), pos)
		beacons.append(pos + Vector3(0.0, 3.42, 0.125))
		tall.append(light)
		footprints.append(Rect2(Vector2(p[0], p[1]) - Vector2(0.56, 0.15), Vector2(1.12, 0.3)))
	_perimeter()
	_dressing()
	for surface in tall:
		var height := surface.mesh.get_aabb().end.y * surface.scale.y
		# Ignore roof vents and the lowest part of the boots.
		heights.append(height - (1.42 if height > 6.0 else 0.52))

func cutaway(subjects: Array) -> void:
	for i in tall.size():
		var block := tall[i]
		var fade := false
		var rect := footprints[i].grow(0.52)
		for p in subjects:
			# An orthographic sight line advances equally along all axes.
			# Intersect its XZ interval with the building's footprint.
			var a: Vector2 = rect.position - p.pos
			var b: Vector2 = rect.end - p.pos
			if maxf(0, maxf(a.x, a.y)) <= minf(heights[i], minf(b.x, b.y)):
				fade = true
				break
		var override: Material = ghost if fade else null
		if block.material_override != override: block.material_override = override

func _structure(id: String, size: Vector2) -> ArrayMesh:
	if meshes.has(id): return meshes[id]
	var g := Geometry.new()
	match id:
		"depot", "shed":
			if farm: _barn(g, size, id == "depot")
			else: _building(g, size, id == "depot")
		"tank": _tank(g)
		"truck": _truck(g)
		"crate": _crate(g, Vector3.ZERO)
		"stack": _stack(g)
		"light": _light(g)
		"pine": _pine(g)
		"barrier": _barrier(g)
	meshes[id] = g.finish(ink)
	return meshes[id]

func _barn(g: Geometry, size: Vector2, large: bool) -> void:
	var x := size.x / 2.0
	var z := size.y / 2.0
	var h := 3.37 if large else 2.48
	g.box(Vector3(0, h * 0.5, 0), Vector3(size.x, h, size.y), Color("683830"))
	g.box(Vector3(0, 0.16, 0), Vector3(size.x + 0.1, 0.32, size.y + 0.1), CONCRETE)
	for i in 24:
		var u := (i + 0.5) / 24.0 * size.x - x
		var top := h + 1.75 * (1.0 - absf(u / x))
		var tint := RUST.darkened(rng.randf() * 0.24)
		g.box(Vector3(u, top * 0.5, z), Vector3(size.x / 24.0 - 0.018, top, 0.08), tint)
	for i in 18:
		var v := (i + 0.5) / 18.0 * size.y - z
		g.box(Vector3(x, h * 0.5, v), Vector3(0.08, h, size.y / 18.0 - 0.02), RUST.darkened(rng.randf() * 0.3))
	g.box(Vector3(0, h - 0.1, z + 0.06), Vector3(size.x, 0.155, 0.13), PAINT)
	g.box(Vector3(0, h + 0.552, z + 0.085), Vector3(1.14, 0.79, 0.12), DARK)
	for side in [-1.0, 1.0]:
		var ridge := Vector3(0, h + 1.84, 0)
		var eave := Vector3((x + 0.36) * side, h - 0.022, 0)
		var angle := atan2(eave.y - ridge.y, eave.x) if side > 0 else atan2(ridge.y - eave.y, -eave.x)
		g.box((ridge + eave) * 0.5, Vector3(ridge.distance_to(eave), 0.16, size.y + 0.65), Color("36464d"), Basis(Vector3.BACK, angle))
		for i in 15:
			var offset := Vector3(0, 0.1, (i / 14.0 - 0.5) * (size.y + 0.55))
			g.beam(ridge + offset, eave + offset, 0.057, STEEL)
		var trim := Vector3(0, 0, z + 0.334)
		g.beam(ridge + trim, eave + trim, 0.169, PAINT)
		g.box(Vector3(side * x, h / 2, z), Vector3(0.17, h, 0.179), PAINT)
		g.box(Vector3(0.73 * side, 1.085, z + 0.11), Vector3(1.44, 2.17, 0.14), WOOD.darkened(0.3))
		g.box(Vector3(1.48 * side, 1.134, z + 0.19), Vector3(0.142, 2.27, 0.13), PAINT)
		g.beam(Vector3(1.44 * side, 0.09, z + 0.206), Vector3(0, 2.09, z + 0.206), 0.122, PAINT)
		g.beam(Vector3(1.44 * side, 2.09, z + 0.206), Vector3(0, 0.09, z + 0.206), 0.122, PAINT)
		g.box(Vector3(x + 0.071, h * 0.57, side * z * 0.57), Vector3(0.135, 0.84, 1.37), DARK)
		for j in 2:
			g.box(Vector3(x + 0.15, h * 0.56 + j * 0.31, side * z * 0.57), Vector3(0.11, 0.164, 1.49), WOOD, Basis(Vector3.RIGHT, 0.11 - j * 0.24))
	g.box(Vector3(0, 2.23, z + 0.18), Vector3(3.15, 0.143, 0.16), PAINT)
	g.box(Vector3(0, h + 1.922, 0), Vector3(0.244, 0.14, size.y + 0.69), STEEL)

func _building(g: Geometry, size: Vector2, large: bool) -> void:
	var levels := 1 if lab else (3 if large else 2)
	var h := levels * 2.68
	var x := size.x / 2.0
	var z := size.y / 2.0
	g.box(Vector3(0, h / 2.0, 0), Vector3(size.x, h, size.y), STEEL if lab else Color("615856"))
	g.box(Vector3(0, h, 0), Vector3(size.x + 0.15, 0.32, size.y + 0.15), GUN)
	for level in levels:
		var y := 1.46 + level * 2.68
		g.box(Vector3(0, y - 1.147, 0), Vector3(size.x + 0.14, 0.36, size.y + 0.14), GUN)
		for i in 4:
			var tint := DARK
			if rng.randf() > 0.69 or lab: tint = Geometry.lit(ICE.darkened(0.3) if lab else AMBER)
			var pos := Vector3((i / 3.0 - 0.5) * (size.x - 1.76), y, z + 0.025)
			g.box(pos, Vector3(1.07, 1.47, 0.13), DARK)
			g.box(pos + Vector3.BACK * 0.06, Vector3(0.83, 1.24, 0.04), tint)
			g.box(pos + Vector3.BACK * 0.1, Vector3(0.09, 1.32, 0.05), GUN)
			if not lab and (level * 4 + i) % 3 == 0:
				for j in 2:
					g.box(pos + Vector3(0, j * 0.53 - 0.28, 0.19), Vector3(1.31, 0.158, 0.096), WOOD, Basis(Vector3.BACK, 0.25 - 0.48 * j))
			g.box(Vector3(x + 0.06, y, (i / 3.0 - 0.5) * (size.y - 1.3)), Vector3(0.138, 1.44, 0.71), tint)
	for side in [-1, 1]:
		g.box(Vector3(x * side, h + 0.22, 0), Vector3(0.2, 0.32, size.y), CONCRETE)
		g.box(Vector3(0, h + 0.22, z * side), Vector3(size.x, 0.32, 0.2), CONCRETE)
		g.box(Vector3(1.3 * side, h + 0.47, 0), Vector3(1.65, 0.61, 2.09), STEEL)
		g.tube(Vector3(1.3 * side, h + 0.76, 0), Vector3(1.3 * side, h + 0.83, 0), 0.65, DARK, -1, 12)
		for i in 7:
			g.box(Vector3(1.3 * side - 0.6 + 0.2 * i, h + 0.866, 0), Vector3(0.06, 0.062, 1.41), POST)
	g.box(Vector3(0, 0.98, z + 0.145), Vector3(2.19, 1.97, 0.19), GUN)
	g.box(Vector3(0, 2.12, z + 0.33), Vector3(2.71, 0.24, 0.79), Geometry.lit(ICE if lab else Color("d34824")))
	if lab:
		for i in 5:
			g.box(Vector3(0.418 * i - 0.836, 0.443, z + 0.25), Vector3(0.153, 0.497, 0.032), AMBER, Basis(Vector3.BACK, -0.43))
		for side in [-1, 1]:
			g.box(Vector3(x + 0.161, 1.35, side * (z - 0.07)), Vector3(0.12, 2.55, 0.11), Geometry.lit(ICE))
	else:
		for u in [-0.54, 0.54]:
			g.box(Vector3(u, 1.195, z + 0.26), Vector3(0.91, 1.19, 0.145), DARK)
		for i in 5:
			g.box(Vector3(1.01 - 0.508 * i, 2.119, z + 0.739), Vector3(0.251, 0.241, 0.039), PAINT)
		g.beam(Vector3(x + 0.136, 0.03, z - 0.27), Vector3(x + 0.136, h + 0.13, z - 0.27), 0.183, STEEL)

func _tank(g: Geometry) -> void:
	var h := 4.87 if farm else 3.61
	g.tube(Vector3.ZERO, Vector3.UP * h, 1.36, Geometry.lit(Color("27868c")) if lab else STEEL, -1, 14)
	for i in 6:
		var y := h * i / 5.0
		g.tube(Vector3.UP * y, Vector3.UP * (y + 0.11), 1.413, GUN, -1, 14)
	g.tube(Vector3.UP * (h + 0.115), Vector3.UP * (h + 0.71), 1.4, RUST if farm else POST, 0.37, 14)
	g.tube(Vector3.UP * (h + 0.73), Vector3.UP * (h + 0.96), 0.37, DARK)
	for x in [-0.36, 0.36]:
		g.box(Vector3(x, h / 2, 1.43), Vector3(0.061, h, 0.075), DARK)
	for i in 13:
		g.box(Vector3(0, 0.18 + h * i / 13, 1.43), Vector3(0.72, 0.063, 0.075), GUN)
	if lab:
		for angle in 8:
			var normal := Vector3.RIGHT.rotated(Vector3.UP, angle * PI / 4)
			g.tube(normal * 1.32, normal * 1.32 + Vector3.UP * h, 0.135, GUN)
			g.tube(normal * 1.43 + Vector3.UP * 1.96, normal * 1.43 + Vector3.UP * 3.31, 0.052, Geometry.lit(ICE))
		g.tube(Vector3.UP * (h + 0.691), Vector3.UP * (h + 0.798), 0.58, Geometry.lit(ICE))

func _truck(g: Geometry) -> void:
	var body := TARP if farm else (Color("768f99") if lab else Color("b28f47"))
	g.box(Vector3(0, 0.72, 0), Vector3(2.19, 0.634, 5.09), GUN)
	g.box(Vector3(0, 1.09, 1.24), Vector3(2.29, 0.6, 2.56), body)
	g.box(Vector3(0, 1.68, 0.68), Vector3(2.18, 0.87, 1.55), DARK)
	g.box(Vector3(0, 2.13, 0.64), Vector3(2.29, 0.14, 1.75), body)
	g.box(Vector3(0, 1.63, -1.42), Vector3(2.33, 1.18, 2.36), body.darkened(0.19))
	g.box(Vector3(0, 1.11, 2.535), Vector3(1.29, 0.44, 0.146), DARK)
	g.box(Vector3(0, 0.576, 2.564), Vector3(2.465, 0.254, 0.174), STEEL)
	g.box(Vector3(0.04, 1.68, 1.461), Vector3(0.071, 0.878, 0.07), GUN)
	for i in 4:
		g.box(Vector3(0, 1.393, 1.743 + i * 0.104), Vector3(0.78, 0.031, 0.056), GUN)
	for i in 8:
		g.box(Vector3(-0.55 + i * 0.157, 1.1, 2.62), Vector3(0.057, 0.376, 0.062), STEEL)
	for i in 4:
		g.box(Vector3(0, 1.672, -0.32 - i * 0.727), Vector3(2.39, 1.16, 0.081), GUN)
	for side in [-1, 1]:
		g.box(Vector3(side * 1.225, 1.55, 1.237), Vector3(0.38, 0.072, 0.061), GUN)
		g.box(Vector3(side * 1.405, 1.65, 1.237), Vector3(0.187, 0.327, 0.129), DARK)
		g.box(Vector3(side * 1.17, 1.034, 0.737), Vector3(0.082, 0.421, 0.765), body.lightened(0.21))
		g.box(Vector3(side * 1.073, 1.67, 1.448), Vector3(0.103, 0.856, 0.12), body)
		g.box(Vector3(side * 1.094, 1.681, 0.076), Vector3(0.089, 0.833, 0.289), body)
		g.box(Vector3(side * 0.883, 1.139, 2.571), Vector3(0.337, 0.237, 0.106), Geometry.lit(Color("ffe0a3")))
		for z in [-1.68, 1.65]:
			var center := Vector3(side * 1.0, 0.495, z)
			g.tube(center, center + Vector3.RIGHT * 0.31 * side, 0.516, DARK, -1, 10)
			g.tube(center, center + Vector3.RIGHT * 0.34 * side, 0.282, STEEL, -1, 8)
			g.tube(center, center + Vector3.RIGHT * 0.36 * side, 0.14, GUN)
	if not farm:
		g.box(Vector3(0, 2.275, 0.66), Vector3(1.49, 0.19, 0.357), Geometry.lit(Color("e84a2c")))

func _crate(g: Geometry, p: Vector3) -> void:
	g.box(p + Vector3(0, 0.497, 0), Vector3(1.73, 0.965, 1.375), WOOD if farm else STEEL)
	for x in [-0.62, 0.62]:
		g.box(p + Vector3(x, 0.506, 0), Vector3(0.12, 1.027, 1.421), GUN)
	for z in [-0.57, 0.57]:
		g.box(p + Vector3(0, 0.504, z), Vector3(1.787, 1.021, 0.081), GUN)
	g.box(p + Vector3(0, 0.76, 0.7), Vector3(0.78, 0.184, 0.037), PAINT)

func _stack(g: Geometry) -> void:
	if farm:
		for offset in [Vector3(-0.93, 0.86, 0), Vector3(0.93, 0.86, 0), Vector3(0, 2.28, 0)]:
			g.tube(offset - Vector3.BACK, offset + Vector3.BACK, 0.877, Color("b0864a"), -1, 12)
			g.tube(offset, offset + Vector3.BACK * 1.02, 0.654, Color("906639"), -1, 12)
			for z in [-0.72, 0.72]:
				g.tube(offset + Vector3.BACK * z, offset + Vector3.BACK * (z + 0.09), 0.909, GRASS, -1, 12)
	else:
		g.box(Vector3(0, 1.135, 0), Vector3(3.96, 2.27, 2.14), GUN)
		for i in 14:
			g.box(Vector3(-1.81 + 0.28 * i, 1.141, 0), Vector3(0.226, 2.35, 2.21), STEEL if lab else RUST)
		for y in [0.08, 2.24]:
			g.box(Vector3(0, y, 0), Vector3(4.05, 0.18, 2.24), GUN)
		for z in [-0.8, -0.22, 0.22, 0.8]:
			g.box(Vector3(2.02, 1.12, z), Vector3(0.096, 2.05, 0.08), STEEL)

const GRASS := Color("656b43")

func _light(g: Geometry) -> void:
	g.tube(Vector3.ZERO, Vector3.UP * 0.41, 0.313, POST)
	g.tube(Vector3.ZERO, Vector3.UP * 3.463, 0.123, GUN, 0.085)
	g.box(Vector3(0, 3.414, 0), Vector3(1.16, 0.552, 0.233), GUN)
	for i in 4:
		g.box(Vector3(-0.39 + 0.26 * i, 3.414, 0.134), Vector3(0.21, 0.385, 0.146), Geometry.lit(ICE if lab else Color("ffe494")))
	g.box(Vector3(0, 0.79, 0), Vector3(0.249, 0.24, 0.249), AMBER)

func _pine(g: Geometry) -> void:
	g.tube(Vector3.ZERO, Vector3.UP * 4.6, 0.24, Color("443a2e"), 0.084)
	for i in 4:
		g.tube(Vector3.UP * (0.91 + i * 0.911), Vector3.UP * (3.86 + 0.92 * i), 1.93 - i * 0.304, Color("163b35").lightened(i * 0.021), 0.036, 7)

func _barrier(g: Geometry) -> void:
	g.box(Vector3(0, 0.21, 0), Vector3(3.26, 0.42, 0.75), CONCRETE)
	g.box(Vector3(0, 0.76, 0), Vector3(3.23, 0.83, 0.39), GUN)
	for i in 7:
		g.box(Vector3(-1.31 + i * 0.434, 0.807, 0), Vector3(0.18, 0.76, 0.404), AMBER, Basis(Vector3.BACK, -0.405))

func _perimeter() -> void:
	for side in 4:
		var turn := side * PI / 2
		for i in 15:
			var pos := Vector3((i - 7) * 3.42, 0, -25.53).rotated(Vector3.UP, turn)
			var wall := Geometry.place(self, _structure("barrier", Vector2.ZERO), pos)
			wall.rotation.y = turn
			var back := Vector3((i - 7) * 4.2, 0, rng.randf_range(-34, -28)).rotated(Vector3.UP, turn)
			if farm:
				var pine := Geometry.place(self, _structure("pine", Vector2.ZERO), back)
				pine.scale = Vector3.ONE * rng.randf_range(0.7, 1.55)
				tall.append(pine)
				footprints.append(Rect2(Vector2(back.x, back.z) - Vector2.ONE * 2.4, Vector2.ONE * 4.8))
			elif i % 2 == 0:
				var skyline := Geometry.place(self, _structure("shed", Vector2(6.6, 4.6)), back)
				skyline.scale.y = 1.15 if lab else rng.randf_range(0.8, 2.45)
				tall.append(skyline)
				footprints.append(Rect2(Vector2(back.x, back.z) - Vector2(3.3, 2.3), Vector2(6.6, 4.6)))

func _dressing() -> void:
	var g := Geometry.new()
	# Broken fencing and cable runs are confined to the verges.
	for angle in [0, PI / 2, PI, 3 * PI / 2]:
		for x in [-21.0, -13.0, 10.0, 17.0]:
			var a := Vector3(x, 0, -3.35).rotated(Vector3.UP, angle)
			var dir := Vector3.RIGHT.rotated(Vector3.UP, angle)
			for j in 3:
				var p := a + dir * j * 1.56
				g.box(p + Vector3.UP * 0.42, Vector3(0.14, 0.89, 0.14), WOOD if farm else STEEL)
			for y in [0.27, 0.64]:
				var start: Vector3 = a + Vector3.UP * y
				g.beam(start, start + dir * 3.18 + Vector3.UP * rng.randf_range(-0.29, 0.07), 0.095, WOOD if farm else GUN)
	for i in (920 if farm else 206):
		var x := rng.randf_range(-26, 26)
		var z := rng.randf_range(-26, 26)
		if minf(absf(x), absf(z)) < 3.16: continue
		var base := Vector3(x, 0, z)
		if farm:
			var size := rng.randf_range(0.1, 0.46)
			for blade in 3:
				var end := base + Vector3(rng.randf_range(-0.26, 0.26), size, rng.randf_range(-0.28, 0.28))
				g.quad(base - Vector3.RIGHT * 0.1, base + Vector3.RIGHT * 0.1, end, end, GRASS.lightened(rng.randf() * 0.16), Vector3.UP)
		else:
			g.box(base, Vector3(rng.randf_range(0.09, 0.43), 0.17, 0.222), POST, Basis(Vector3.UP, rng.randf() * TAU))
	for i in 65:
		var pos := Vector3(rng.randf_range(-22, 22), 0.018, rng.randf_range(-22, 22))
		g.box(pos, Vector3(0.194, 0.026, 0.26), PAINT.darkened(rng.randf() * 0.4), Basis(Vector3.UP, rng.randf() * PI))
	Geometry.place(self, g.finish(ink))
