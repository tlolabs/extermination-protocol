extends Node3D

const Arena = preload("res://src/arena.gd")
const Game = preload("res://src/encounter.gd")
const Geometry = preload("res://src/geometry.gd")
const Models = preload("res://src/models.gd")

var rig := Node3D.new()
var torso: MeshInstance3D
var legs: Array[MeshInstance3D] = []
var equipment: MeshInstance3D
var weapon := ""
var model: Models
var walking := false
var marked := false
var scale_factor := 1.0
var fall_time := 0.0

func setup(unit: Game.Unit, library: Models, shadow: Mesh) -> void:
	model = library
	add_child(rig)
	walking = unit.site < 0 and unit.kind != "turret"
	scale_factor = {"boss": 2.21, "runner": 0.86, "armored": 1.14, "bloated": 1.18, "heavy": 1.09}.get(unit.kind, 1.0)
	var body_key := unit.kind
	if unit.kind == "shambler" and unit.number % 4:
		body_key += str(unit.number % 4)
		scale_factor += sin(unit.step) * 0.079
	if unit is Game.Operator:
		if unit.kind == "scout" and unit.index == 0: body_key = "scout-gold"
		if unit.kind == "heavy" and unit.index == 1: body_key = "heavy-teal"
	rig.scale = Vector3.ONE * scale_factor
	var footprint := 1.0 if walking else (2.6 if unit.site >= 0 else 0.83)
	var shade := Geometry.place(self, shadow, Vector3(-0.16, 0.032, 0.12))
	shade.scale = Vector3(1.85, 1, 1.47) * footprint * scale_factor
	torso = Geometry.place(rig, model.mesh(body_key))
	if walking:
		torso.position.y = 0.85
		var key := unit.kind if unit is Game.Operator or unit.kind == "boss" else "infected"
		for side in [-1, 1]:
			legs.append(Geometry.place(rig, model.mesh(key + "-leg"), Vector3(0.164 * side, 0.843, 0)))
		if unit.kind == "boss":
			equipment = Geometry.place(torso, model.mesh("rotor"), Vector3(0.35, 0.24, -1.115))
		elif unit is Game.Operator:
			equipment = Geometry.place(torso, model.mesh(unit.weapon()), Vector3(0.182, 0.494, -0.386))
			weapon = unit.weapon()
	rig.rotation.y = atan2(-unit.facing.x, -unit.facing.y) if unit.site < 0 else 0.0

func animate(unit: Game.Unit, game: Game, dt: float, flash: Material, stealth: Material) -> void:
	position = Arena.ground(unit.pos)
	if unit.site >= 0:
		if unit.kind == "nests": torso.scale.y = 1.0 + sin(game.elapsed * 3.0) * 0.055
		return
	var crouching := unit.hp <= 0
	var veil: Material = flash if unit.hit > 0 and game.settings.flashes else null
	if unit is Game.Operator:
		if unit.weapon() != weapon:
			weapon = unit.weapon()
			equipment.mesh = model.mesh(weapon)
		if unit.cloak > 0: veil = stealth
		var recoil := clampf((unit.aim_time - Game.AIM_TIME + 0.104) / 0.104, 0, 1)
		equipment.rotation.x = recoil * 0.113
		equipment.position.z = -0.386 + recoil * 0.091
	elif unit.kind == "boss" and game.windup > 0:
		equipment.rotation.z += dt * 14
	if torso.material_override != veil:
		torso.material_override = veil
		for leg in legs: leg.material_override = veil
		if equipment: equipment.material_override = veil
	var turn := 1.0 - exp(-25 * dt)
	rig.rotation.y = lerp_angle(rig.rotation.y, atan2(-unit.facing.x, -unit.facing.y), turn)
	if not walking: return
	rig.rotation.x = lerpf(rig.rotation.x, -1.38 if crouching else 0.0, turn)
	rig.position.y = 0.245 if crouching else 0.0
	var stride := sin(unit.step) * 0.61 if unit.moving else 0.0
	legs[0].rotation.x = lerpf(legs[0].rotation.x, stride, turn)
	legs[1].rotation.x = -legs[0].rotation.x
	torso.position.y = 0.846 + absf(stride) * 0.107 + sin(game.elapsed * 2.4 + unit.step) * 0.019
	torso.rotation.z = stride * 0.08
	var lean := -0.115 if unit.moving else 0.0
	if unit is Game.Operator:
		# Keep the weapon level as the feet strafe under the torso.
		if unit.aim_time > 0: lean = 0.0
	elif unit.kind != "boss":
		var lunge := clampf((unit.attack - 0.64) * 3.25, 0.0, 1.0) if not unit.moving else 0.0
		lean -= 0.055 + 0.072 * sin(unit.step) + 0.38 * lunge
		torso.rotation.z += sin(unit.step + game.elapsed * 2.1) * 0.086
	torso.rotation.x = lerpf(torso.rotation.x, lean, turn)

func fall(dt: float) -> bool:
	# Brief recoil followed by a gravity-driven tumble and a small bounce.
	fall_time += dt
	var t := minf(1.0, fall_time / 0.38)
	rig.rotation.x = (PI * 0.5) * (0.23 * t + 0.77 * t * t)
	rig.position.y = scale_factor * 0.246 * t
	if t >= 1.0 and fall_time < 0.48:
		rig.position.y += 0.07 * sin((fall_time - 0.38) * 31)
	torso.rotation.x = lerpf(torso.rotation.x, 0.0, minf(1.0, dt * 8))
	if fall_time > 0.56:
		rig.position.y -= (fall_time - 0.56) * 3.9 * scale_factor
	return fall_time >= 0.85
