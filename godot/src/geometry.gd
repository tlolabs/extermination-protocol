extends RefCounted

# Batch the facets of each prop, body part or scenery patch into a single draw.
# All dimensions are metres, with +Y up. Details can be built along any axis.
const PAINT = preload("res://src/field.gdshader")
var points := PackedVector3Array()
var normals := PackedVector3Array()
var colors := PackedColorArray()
var indices := PackedInt32Array()

static func lit(tint: Color) -> Color:
	return Color(tint, 0.0)

static func material(veil := 0.0, overlay := Vector3.ZERO) -> ShaderMaterial:
	var ink := ShaderMaterial.new()
	ink.shader = PAINT
	ink.set_shader_parameter("veil", veil)
	ink.set_shader_parameter("overlay", overlay)
	return ink

static func light(ink: ShaderMaterial, theme: String, wear: float) -> void:
	ink.set_shader_parameter("wear", wear)
	if theme == "reactors":
		ink.set_shader_parameter("sunlight", Vector3(0.52, 0.76, 0.88))
	elif theme == "rescues":
		ink.set_shader_parameter("sunlight", Vector3(0.83, 0.43, 0.21))

func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, tint: Color, out: Vector3) -> void:
	var i := points.size()
	var n := (b - a).cross(d - a).normalized()
	if n.dot(out) < 0: n = -n
	for p in [a, b, c, d]:
		points.append(p)
		normals.append(n)
		colors.append(tint)
	indices.append_array(PackedInt32Array([i, i + 1, i + 2, i, i + 2, i + 3]))

func box(p: Vector3, size: Vector3, tint: Color, basis := Basis.IDENTITY) -> void:
	var u := basis.x * size.x * 0.5
	var v := basis.y * size.y * 0.5
	var w := basis.z * size.z * 0.5
	for side in [-1.0, 1.0]:
		var a: Vector3 = p + u * side
		var b: Vector3 = p + v * side
		var c: Vector3 = p + w * side
		quad(a - v - w, a + v - w, a + v + w, a - v + w, tint, u * side)
		quad(b - u - w, b + u - w, b + u + w, b - u + w, tint, v * side)
		quad(c - u - v, c + u - v, c + u + v, c - u + v, tint, w * side)

func beam(a: Vector3, b: Vector3, width: float, tint: Color, thickness := 0.0) -> void:
	var axis := (b - a).normalized()
	var up := Vector3.RIGHT if absf(axis.y) > 0.99 else Vector3.UP
	var size := Vector3(width, width if thickness == 0.0 else thickness, a.distance_to(b))
	box((a + b) * 0.5, size, tint, Basis.looking_at(axis, up))

# A tapered, flat-shaded cylinder between arbitrary endpoints.
func tube(a: Vector3, b: Vector3, radius: float, tint: Color, end_radius := -1.0, sides := 8) -> void:
	var dir := (b - a).normalized()
	var u := dir.cross(Vector3.RIGHT if absf(dir.x) < 0.9 else Vector3.UP).normalized()
	var v := dir.cross(u)
	if end_radius < 0: end_radius = radius
	var x := u
	for i in sides:
		var t := (i + 1) * TAU / sides
		var y := u * cos(t) + v * sin(t)
		var ax := a + x * radius
		var ay := a + y * radius
		var bx := b + x * end_radius
		var by := b + y * end_radius
		quad(ax, ay, by, bx, tint, x + y)
		_cap(a, ax, ay, tint, -dir)
		if end_radius > 0: _cap(b, bx, by, tint, dir)
		x = y

func _cap(a: Vector3, b: Vector3, c: Vector3, tint: Color, n: Vector3) -> void:
	var i := points.size()
	for p in [a, b, c]:
		points.append(p)
		normals.append(n)
		colors.append(tint)
	indices.append_array(PackedInt32Array([i, i + 1, i + 2]))

func finish(ink: Material) -> ArrayMesh:
	var data := []
	data.resize(Mesh.ARRAY_MAX)
	data[Mesh.ARRAY_VERTEX] = points
	data[Mesh.ARRAY_NORMAL] = normals
	data[Mesh.ARRAY_COLOR] = colors
	data[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, data)
	mesh.surface_set_material(0, ink)
	return mesh

static func place(parent: Node3D, mesh: Mesh, pos := Vector3.ZERO) -> MeshInstance3D:
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.position = pos
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(part)
	return part
