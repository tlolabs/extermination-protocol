extends RefCounted

# The simulation owns time, positions, combat and rewards. No browser or scene
# nodes are needed to advance a mission, including a resumed boss encounter.
const Arena = preload("res://src/arena.gd")
const CATALOG = preload("res://catalog.json")
const SCALE := {"easy": 0.77, "normal": 1.0, "hard": 1.28}
const SPAWN := [Vector2(-0.85, 0.65), Vector2(0.85, -0.65)]
const PAD_RADIUS := 3.0
const HOLD_TIME := 3.0
const INTERACT_RADIUS := 2.65
const MAX_ENEMIES := 48
const AIM_TIME := 0.31
const FORMATION_RADIUS := 14.0

signal saved(data: Dictionary)
signal finished(data: Dictionary)
signal effect(id: String, start: Vector2, end: Vector2, size: float, tint: Color)
signal sound(id: String)

class Unit:
	var kind: String
	var pos: Vector2
	var hp: float
	var maximum: float
	var facing := Vector2(-1, -1).normalized()
	var moving := false
	var step := 0.0
	var attack := 0.0
	var aim_time := 0.0
	var hit := 0.0
	var path_time := 0.0
	var waypoint: Vector2
	var site := -1
	var number := 0
	var progress := 0.0
	var engaged := false

	func _init(type: String, point: Vector2, health: float) -> void:
		kind = type
		pos = point
		hp = health
		maximum = health

class Operator extends Unit:
	var inventory: Dictionary
	var index: int
	var cooldown := 0.0
	var cloak := 0.0
	var protection := 0.0
	var slot := 0
	var kills := 0
	var revives := 0
	var shots := 0
	var hits := 0
	var revive := 0.0
	var interacting := false

	func weapon() -> String:
		return inventory.loadout[slot] if slot >= 0 else "pistol"

	func equip(slot_number: int) -> void:
		if slot_number >= 0 and slot_number < inventory.loadout.size():
			slot = slot_number
		if weapon() != "pistol" and inventory.ammo[weapon()] <= 0:
			slot = inventory.loadout.find("pistol")

	func cycle() -> void:
		# The touch controls have a single switch button. An empty slot
		# must never prevent selecting a weapon further along the list.
		for i in inventory.loadout.size():
			var next: int = (slot + 1 + i) % inventory.loadout.size()
			var id: String = inventory.loadout[next]
			if id == "pistol" or inventory.ammo[id] > 0:
				slot = next
				return

var arena: Arena
var rng := RandomNumberGenerator.new()
var mission: Dictionary
var upgrades: Dictionary
var settings: Dictionary
var mission_seed: int
var solo: bool
var difficulty: float
var operators: Array[Operator] = []
var sites: Array[Unit] = []
var enemies: Array[Unit] = []
var completed: Array[int] = []
var supplies: Array[Dictionary] = []
var hazards: Array[Dictionary] = []
var sentry: Unit
var gunner: Operator
var sentry_time := 0.0
var boss: Unit
var phase_two := false
var sweep := Vector2.ZERO
var windup := 0.0
var special := 0.0
var phase := "objectives"
var score := 0
var elapsed := 0.0
var timer := 0.0
var reinforcement := 6.0
var message := ""
var message_time := 0.0
var active := false
var ended := false

func _init(config: Dictionary) -> void:
	mission = CATALOG.data.missions[config.missionId]
	arena = Arena.new(mission.objectiveKind)
	upgrades = config.upgrades
	settings = config.settings
	mission_seed = int(config.seed)
	rng.seed = mission_seed
	solo = config.players == 1
	difficulty = SCALE[config.difficulty]
	score = int(config.score)
	for i in 2:
		var heavy: bool = (not solo or config.soloRole == "heavy") == (i == 0)
		var maximum: float = (135 if heavy else 105) * (1.0 + upgrades.health * 0.1)
		var player := Operator.new("heavy" if heavy else "scout", SPAWN[i], maximum)
		player.index = i
		player.facing = Vector2(-0.22, 1).normalized() if i == 0 else Vector2(1, -0.18).normalized()
		player.inventory = config.inventories[i].duplicate(true)
		player.hp = clampf(config.health[i], 1.0, maximum)
		player.equip(0)
		operators.append(player)
	for index in config.sites:
		if config.completed.has(index):
			completed.append(int(index))
		else:
			var site := Unit.new(mission.objectiveKind, arena.site(int(index)), 320 * difficulty)
			site.site = int(index)
			site.number = sites.size() + completed.size() + 1
			sites.append(site)
	if sites.is_empty():
		_spawn_boss()
		return
	for location in sites:
		for i in roundi((5 if mission.objectiveKind == "nests" else 7) * difficulty):
			_spawn("shambler" if i < 2 else _random_enemy(), location.pos, 2.5, 6.0)
	for p in [Vector2(-7, 1.6), Vector2(-10, -1), Vector2(1, -9), Vector2(8, 2), Vector2(-1, 11)]:
		_add_enemy("shambler", p)
	_supply(Vector2(0.8, -5.1), "ammo")
	_supply(Vector2(-8, 2.6), "weapon")
	_radio(mission.objective, 3.5)

func _radio(text: String, seconds := 2.2) -> void:
	message = text
	message_time = seconds

func _random_enemy() -> String:
	var roll := rng.randf()
	if roll < 0.36: return "shambler"
	if roll < 0.61: return "runner"
	if roll < 0.75: return "armored"
	if roll < 0.87: return "spitter"
	return "bloated"

func _add_enemy(kind: String, pos: Vector2) -> void:
	var enemy := Unit.new(kind, pos, CATALOG.data.enemies[kind].health * difficulty)
	enemy.facing = pos.direction_to(Vector2.ZERO)
	enemy.number = enemies.size()
	enemy.step = rng.randf() * TAU
	enemy.attack = rng.randf_range(0.5, 1.6)
	enemies.append(enemy)

func _spawn(kind: String, origin: Vector2, inner: float, outer: float) -> void:
	if enemies.size() >= MAX_ENEMIES: return
	for attempt in 30:
		var pos := origin + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(inner, outer)
		if arena.clear(pos) and pos.distance_to(operators[0].pos) > 5 and pos.distance_to(operators[1].pos) > 5:
			_add_enemy(kind, pos)
			return

func _wave(site: Unit) -> void:
	site.engaged = true
	for i in roundi((8 + completed.size() * 2) * difficulty):
		_spawn(_random_enemy(), site.pos, 6.5, 11.5)

func _spawn_boss() -> void:
	phase = "boss"
	var origin := operators[0].pos if operators[0].hp > 0 else operators[1].pos
	var pos := Vector2.ZERO
	for i in 32:
		var candidate := origin + Vector2.from_angle(i * 2.4) * 9.0
		if arena.clear(candidate) and arena.visible(origin, candidate, true):
			pos = candidate
			break
	boss = Unit.new("boss", pos, mission.boss.health * difficulty)
	boss.facing = pos.direction_to(origin)
	boss.attack = 2.0
	special = 3.2
	_radio(mission.boss.name + " inbound. Dodge the firing line.", 3.0)
	sound.emit("alarm")

func tick(dt: float, input: Array) -> void:
	if ended: return
	if not active:
		for index in (1 if solo else 2):
			var cmd: Dictionary = input[index]
			if cmd.x or cmd.y or cmd.fire or cmd.ability or cmd.use or cmd.slot >= 0 or cmd.get("cycle", false):
				active = true
		if not active: return
	elapsed += dt
	message_time -= dt
	for i in 2:
		_control(operators[i], operators[1 - i], input[i], dt)
	if sentry:
		sentry_time -= dt
		sentry.attack -= dt
		if sentry_time <= 0:
			sentry = null
		elif sentry.attack <= 0:
			_shoot(gunner, sentry)
	_update_enemies(dt)
	_objectives(dt)
	_update_hazards(dt)
	_collect()
	enemies = enemies.filter(func(unit): return unit.hp > 0)
	if operators[0].hp <= 0 and operators[1].hp <= 0:
		_finish(false)
	elif phase == "evac" and timer >= HOLD_TIME:
		_finish(true)

func _walk(unit: Unit, direction: Vector2, distance: float, partner: Operator = null) -> void:
	var next := arena.slide(unit.pos, direction * distance)
	if partner and partner.hp > 0:
		var gap := unit.pos.distance_to(partner.pos)
		if next.distance_to(partner.pos) > maxf(gap, FORMATION_RADIUS):
			# Resist only separation. Either operator can circle back along
			# cover, and a downed operator cannot pin the survivor in place.
			var edge := maxf(gap, FORMATION_RADIUS)
			var tethered := partner.pos + (next - partner.pos).limit_length(edge)
			next = tethered if arena.clear(tethered) else unit.pos
			if message_time <= 0: _radio("Stay close to your teammate", 1.5)
	unit.moving = next.distance_squared_to(unit.pos) > 0.000001
	if unit.moving:
		if unit.aim_time <= 0: unit.facing = (next - unit.pos).normalized()
		unit.step += unit.pos.distance_to(next) * (2.3 if unit == boss else 4.1)
	unit.pos = next

func _seek(unit: Unit, goal: Vector2, dt: float) -> Vector2:
	unit.path_time -= dt
	if unit.path_time <= 0 or unit.pos.distance_to(unit.waypoint) < 0.3:
		unit.waypoint = arena.waypoint(unit.pos, goal)
		unit.path_time = 0.27
	return unit.pos.direction_to(unit.waypoint)

func _control(p: Operator, partner: Operator, cmd: Dictionary, dt: float) -> void:
	p.moving = false
	p.interacting = false
	p.attack -= dt
	p.aim_time = maxf(0, p.aim_time - dt)
	p.cooldown = maxf(0, p.cooldown - dt)
	p.hit -= dt
	p.protection -= dt
	p.cloak -= dt
	if p.hp <= 0: return
	var ai := solo and p.index == 1
	var move := Arena.movement(Vector2(cmd.x, cmd.y))
	var speed: float = (5.9 if p.kind == "scout" else 5.1) * (1.0 + upgrades.speed * 0.05)
	var distance := p.pos.distance_to(partner.pos)
	var wants_ability: bool = cmd.ability
	if ai:
		var follow := 1.0 if partner.hp <= 0 else 2.0
		var goal := partner.pos
		if phase == "evac" and partner.pos.length() < PAD_RADIUS: goal = Vector2.ZERO
		move = _seek(p, goal, dt) if p.pos.distance_to(goal) > follow else Vector2.ZERO
		speed = (7.9 if distance > 9 else 6.6) * (1.0 + upgrades.speed * 0.05)
		wants_ability = boss != null or partner.hp <= 0 or _nearby(p.pos, 6.0) >= 4
	else:
		if cmd.get("cycle", false):
			p.cycle()
		else:
			p.equip(int(cmd.slot))
	_walk(p, move, dt * speed, null if solo else partner)
	if partner.hp <= 0 and p.pos.distance_to(partner.pos) < 2.1 and (ai or cmd.use) and arena.visible(p.pos, partner.pos):
		partner.revive += dt / (1.8 - upgrades.revive * 0.3)
		if partner.revive >= 1.0:
			partner.hp = partner.maximum * 0.45
			partner.revive = 0
			partner.protection = 2.5
			p.revives += 1
			sound.emit("pickup")
			_radio("P%d back in the fight" % (partner.index + 1))
	else:
		partner.revive = 0
		p.interacting = cmd.use
	if wants_ability and p.cooldown <= 0:
		_ability(p)
	if ai and distance > 9 and partner.hp > 0:
		# Re-evaluate the pursuit route more frequently across intersections.
		p.path_time = minf(p.path_time, 0.1)
	if p.attack <= 0 and (cmd.fire or ai):
		_shoot(p, p, cmd.get("aim", null))

func _nearby(pos: Vector2, radius: float) -> int:
	var count := 0
	for enemy in enemies:
		if enemy.hp > 0 and enemy.pos.distance_squared_to(pos) < radius * radius:
			count += 1
	return count

func _ability(p: Operator) -> void:
	if p.kind == "scout":
		p.cloak = 4.8 + upgrades.camouflage * 0.6
		p.cooldown = 16.0
		_radio("Scout camouflage active")
	else:
		sentry = Unit.new("turret", arena.slide(p.pos, Vector2(0.62, 0.45)), 1)
		gunner = p
		sentry_time = 6.5 + upgrades.turret * 0.9
		p.cooldown = 18.5
		_radio("Heavy turret deployed")
	sound.emit("deploy")

func _choose(shooter: Unit, reach: float, aim: Variant) -> Unit:
	var best: Unit
	var rank := -INF
	var pool: Array[Unit] = enemies.duplicate()
	if mission.objectiveKind == "nests": pool.append_array(sites)
	if boss: pool.append(boss)
	for unit in pool:
		var dist := shooter.pos.distance_to(unit.pos)
		if unit.hp <= 0 or dist > reach: continue
		var priority := 0.0
		if unit == boss: priority = 10
		elif unit.site < 0: priority = CATALOG.data.enemies[unit.kind].threat
		var value := priority * 20.0 - dist
		if dist < 2.3 and unit.site < 0: value += 300
		if aim is Vector2 and unit.pos.distance_to(aim) <= 2.1:
			value = 1000.0 - unit.pos.distance_to(aim)
		if value > rank and arena.visible(shooter.pos, unit.pos):
			rank = value
			best = unit
	return best

func _shoot(p: Operator, shooter: Unit, aim: Variant = null) -> void:
	var turret := shooter != p
	var id := "rifle" if turret else p.weapon()
	var weapon: Dictionary = CATALOG.data.weapons[id]
	var reach: float = weapon.range / 50.0 * settings.aimAssist
	var target := _choose(shooter, reach, aim)
	if not target:
		shooter.attack = 0.075
		return
	shooter.attack = (0.33 - upgrades.turret * 0.045) if turret else weapon.fireDelay / 1000.0
	if not turret and id != "pistol":
		p.inventory.ammo[id] -= 1
		p.equip(-1)
	var color := Color.hex((int(weapon.color) << 8) | 255)
	shooter.facing = shooter.pos.direction_to(target.pos)
	shooter.aim_time = AIM_TIME
	var damage: float = weapon.damage * (1.0 + upgrades.weapons[id] * 0.1)
	var pellets := int(weapon.get("pellets", 1))
	var hits := 0
	for i in pellets:
		var spread: float = weapon.get("spread", 0.0) * rng.randf_range(-0.5, 0.5)
		var dest := shooter.pos + (target.pos - shooter.pos).rotated(spread)
		effect.emit(id, shooter.pos, dest, 0.075 if id == "disintegrator" else 0.028, color)
		if absf(spread) < 0.12: hits += 1
	if not turret:
		p.shots += pellets
		p.hits += hits
	sound.emit(id)
	_damage(target, 9999.0 if id == "disintegrator" and target != boss else damage * hits, p)
	if id == "rocket":
		_blast(target.pos, 2.9, 100, p)
	elif weapon.has("pierce") or weapon.has("flame"):
		var remaining := int(weapon.get("pierce", 4)) - 1
		for enemy in enemies:
			if remaining <= 0: break
			if enemy == target or enemy.hp <= 0: continue
			var offset := enemy.pos - shooter.pos
			var width := 1.3 if id == "flamethrower" else 0.6
			if offset.dot(shooter.facing) <= 0 or absf(offset.cross(shooter.facing)) > width: continue
			if offset.length() <= reach and arena.visible(shooter.pos, enemy.pos):
				_damage(enemy, damage * 0.85, p)
				remaining -= 1

func _blast(pos: Vector2, radius: float, damage: float, p: Operator) -> void:
	effect.emit("blast", pos, pos, radius, Color("ff872e"))
	sound.emit("blast")
	for enemy in enemies:
		if enemy.hp > 0 and enemy.pos.distance_to(pos) < radius:
			_damage(enemy, damage, p)
	if mission.objectiveKind == "nests":
		for site in sites.duplicate():
			if site.pos.distance_to(pos) < radius:
				_damage(site, damage, p)

func _damage(unit: Unit, damage: float, p: Operator) -> void:
	if unit.hp <= 0: return
	unit.hp -= damage
	unit.hit = 0.09
	if unit.hp > 0: return
	if unit.site >= 0:
		_secure(unit)
		return
	p.kills += 1
	score += 1
	if unit == boss:
		boss = null
		hazards.clear()
		windup = 0
		phase = "evac"
		timer = 0
		reinforcement = 2.5
		_radio("Return to the helipad. Hold for extraction.", 4.5)
		effect.emit("blast", unit.pos, unit.pos, 4.5, Color("ff9035"))
		sound.emit("blast")
		return
	if settings.blood:
		effect.emit("splat", unit.pos, unit.pos, 0.58, Color("6d2523"))
	if unit.kind == "bloated": _blast(unit.pos, 2.65, 44.0, p)
	if rng.randf() < 0.16:
		_supply(unit.pos, "medkit" if rng.randf() < 0.45 else "ammo")

func _hurt(p: Operator, damage: float) -> void:
	if p.hp <= 0 or p.protection > 0: return
	p.hp = maxf(0.0, p.hp - damage * (1.0 - upgrades.armor * 0.05))
	p.hit = 0.2
	p.protection = 0.32
	sound.emit("hit")
	if p.hp <= 0:
		p.cloak = 0
		_radio("P%d down. Move close to revive." % (p.index + 1), 3.5)

func _target(unit: Unit) -> Operator:
	var closest: Operator
	var distance := INF
	for p in operators:
		if p.hp <= 0 or p.cloak > 0: continue
		var d := p.pos.distance_squared_to(unit.pos)
		if d < distance:
			distance = d
			closest = p
	return closest

func _update_enemies(dt: float) -> void:
	for enemy in enemies:
		if enemy.hp <= 0: continue
		enemy.moving = false
		enemy.hit -= dt
		enemy.attack -= dt
		var p := _target(enemy)
		if not p: continue
		var spec: Dictionary = CATALOG.data.enemies[enemy.kind]
		var distance := enemy.pos.distance_to(p.pos)
		var melee: float = 0.68 + spec.radius / 48.0
		var ranged := enemy.kind == "spitter" and distance < 7.5 and arena.visible(enemy.pos, p.pos)
		if ranged or (distance <= melee and arena.visible(enemy.pos, p.pos)):
			enemy.facing = enemy.pos.direction_to(p.pos)
			if enemy.attack <= 0:
				enemy.attack = 2.45 if ranged else 0.95
				if ranged:
					_zone(p.pos, 1.25, spec.damage, 0.7, 0.85, Color("89f56b"))
					effect.emit("acid", enemy.pos, p.pos, 0.04, Color("92e767"))
				else:
					_hurt(p, spec.damage)
			continue
		var dir := _seek(enemy, p.pos, dt)
		# Local separation keeps packs from collapsing into one overlapping sprite.
		for other in enemies:
			if other == enemy: continue
			var delta := enemy.pos - other.pos
			if delta.length_squared() < 0.7:
				dir += delta.normalized() * (1.0 - delta.length()) * 1.5
		_walk(enemy, dir.limit_length(), spec.speed / 34.0 * difficulty * dt)

func _secure(site: Unit) -> void:
	if not site.engaged: _wave(site)
	sites.erase(site)
	completed.append(site.site)
	effect.emit("blast", site.pos, site.pos, 2.35, Color("45fcd5"))
	sound.emit("secure")
	_supply(site.pos, "weapon" if completed.size() == 2 else "medkit")
	_radio("Checkpoint secured   %d / 3" % completed.size())
	saved.emit({
		"missionId": mission.id, "seed": mission_seed, "completedSites": completed.duplicate(),
		"completedObjectives": completed.size(), "teamPoints": score,
		"health": [maxf(operators[0].hp, 1), maxf(operators[1].hp, 1)], "inventories": _inventories()
	})
	if sites.is_empty():
		phase = "incoming"
		timer = 2.2

func _objectives(dt: float) -> void:
	reinforcement -= dt
	if phase == "boss":
		_update_boss(dt)
	elif phase == "incoming":
		timer -= dt
		if timer <= 0: _spawn_boss()
	elif phase == "evac":
		var inside := true
		for p in operators:
			if p.hp > 0 and p.pos.length() > PAD_RADIUS: inside = false
		timer = minf(HOLD_TIME, timer + dt) if inside else 0.0
		if reinforcement <= 0:
			_spawn("runner", Vector2.ZERO, 9.0, 14.0)
			reinforcement = 1.1
	elif phase == "objectives":
		if reinforcement <= 0:
			_spawn(_random_enemy(), sites[rng.randi_range(0, sites.size() - 1)].pos, 3.0, 6.0)
			reinforcement = 5.2
		if mission.objectiveKind == "nests": return
		for site in sites.duplicate():
			var holding := false
			for p in operators:
				if p.hp <= 0 or p.pos.distance_to(site.pos) > INTERACT_RADIUS: continue
				if not site.engaged: _wave(site)
				if site.kind == "rescues" or p.interacting:
					holding = true
			if site.kind == "reactors" and _nearby(site.pos, 3.5) > 0: holding = false
			site.progress = clampf(site.progress + dt * (0.26 if holding else -0.045), 0, 1)
			if site.progress >= 1: _secure(site)

func _update_boss(dt: float) -> void:
	boss.hit -= dt
	boss.attack -= dt
	boss.moving = false
	if not phase_two and boss.hp <= boss.maximum * mission.boss.phaseTwoAt:
		phase_two = true
		special = 0.6
		_radio("Phase two   /   " + mission.boss.phaseTwoName)
		sound.emit("alarm")
	if windup > 0:
		windup -= dt
		if windup <= 0:
			for p in operators:
				var contact := Geometry2D.get_closest_point_to_segment(p.pos, boss.pos, sweep)
				if p.pos.distance_to(contact) < 0.95 and arena.visible(boss.pos, p.pos):
					_hurt(p, 32 * difficulty)
			effect.emit("sweep", boss.pos, sweep, 0.18, Color("ffbb4a"))
			sound.emit("minigun")
			boss.attack = 1.65 if phase_two else 2.4
		return
	var target := _target(boss)
	if not target: return
	var sight := arena.visible(boss.pos, target.pos)
	if not sight or boss.pos.distance_to(target.pos) > 6.2:
		_walk(boss, _seek(boss, target.pos, dt), mission.boss.speed / 19.0 * dt)
	if sight and boss.attack <= 0:
		boss.facing = boss.pos.direction_to(target.pos)
		if boss.facing.is_zero_approx(): boss.facing = Vector2.RIGHT
		sweep = boss.pos + boss.facing * 18
		windup = 0.95
		sound.emit("windup")
	if not phase_two: return
	special -= dt
	if special > 0: return
	special = 3.4
	for p in operators:
		if p.hp <= 0: continue
		match mission.objectiveKind:
			"nests":
				_zone(p.pos, 1.9, 9, 0.8, 5.2, Color("47f1ac"))
			"rescues":
				_zone(p.pos, 2.5, 21, 1.1, 1.4, Color("ff702f"))
			"reactors":
				_zone(p.pos, 1.8, 14, 0.85, 3.5, Color("66e7ff"))
				_zone(p.pos + p.facing * 3.7, 1.8, 14, 0.85, 3.5, Color("66e7ff"))
	if mission.objectiveKind == "reactors":
		_spawn("runner", boss.pos, 2, 5)
		_spawn("armored", boss.pos, 2, 5)

func _zone(pos: Vector2, radius: float, damage: float, delay: float, duration: float, tint: Color) -> void:
	hazards.append({"pos": pos, "radius": radius, "damage": damage, "tick": delay,
		"left": duration, "color": tint, "warning": delay})

func _update_hazards(dt: float) -> void:
	for i in range(hazards.size() - 1, -1, -1):
		var h: Dictionary = hazards[i]
		h.left -= dt
		h.tick -= dt
		h.warning -= dt
		if h.left <= 0:
			hazards.remove_at(i)
		elif h.tick <= 0:
			h.tick = 0.75
			for p in operators:
				if p.pos.distance_to(h.pos) < h.radius: _hurt(p, h.damage)

func _supply(pos: Vector2, kind: String) -> void:
	supplies.append({"pos": pos, "kind": kind})

func _collect() -> void:
	for i in range(supplies.size() - 1, -1, -1):
		var item: Dictionary = supplies[i]
		for p in operators:
			if p.hp <= 0 or p.pos.distance_to(item.pos) > 1.35: continue
			if item.kind == "medkit":
				if p.hp >= p.maximum: continue
				p.hp = minf(p.maximum, p.hp + 46)
				_radio("Field dressing applied", 1.3)
			elif item.kind == "weapon":
				_unlock()
			else:
				_resupply()
			sound.emit("pickup")
			supplies.remove_at(i)
			break

func _resupply() -> void:
	for p in operators:
		for id in p.inventory.unlocked:
			if id not in ["pistol", "disintegrator"]:
				p.inventory.ammo[id] += ceili(CATALOG.data.weapons[id].magazine * 0.85)
	_radio("Squad ammunition recovered", 1.3)

func _unlock() -> void:
	for id in ["shotgun", "sniper", "flamethrower", "rocket"]:
		if operators[0].inventory.unlocked.has(id) and operators[1].inventory.unlocked.has(id): continue
		for p in operators:
			if p.inventory.unlocked.has(id): continue
			p.inventory.unlocked.append(id)
			p.inventory.ammo[id] += CATALOG.data.weapons[id].magazine
			if p.inventory.loadout.size() < 4: p.inventory.loadout.append(id)
		_radio(CATALOG.data.weapons[id].name + " recovered")
		return
	_resupply()

func _inventories() -> Array:
	return [operators[0].inventory.duplicate(true), operators[1].inventory.duplicate(true)]

func _finish(won: bool) -> void:
	ended = true
	var result := {"won": won, "missionId": mission.id, "score": score, "inventories": _inventories(),
		"kills": [], "revives": [], "accuracy": [], "elapsed": floori(elapsed)}
	for p in operators:
		result.kills.append(p.kills)
		result.revives.append(p.revives)
		result.accuracy.append(roundi(100.0 * p.hits / p.shots) if p.shots else 0)
	finished.emit(result)
