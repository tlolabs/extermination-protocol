extends SceneTree

const Game = preload("res://src/encounter.gd")
const Field = preload("res://src/arena.gd")
const Deployment = preload("res://src/deployment.gd")
const DT := 1.0 / 60.0
var failures := 0
var checks := 0

func verify(ok: bool, description: String) -> void:
	checks += 1
	if not ok:
		printerr("FAILED: ", description)
		failures += 1

func _initialize() -> void:
	var arena := Field.new()
	for direction in [Vector2.RIGHT, Vector2.UP, Vector2.LEFT, Vector2.DOWN, Vector2(1, 1).normalized()]:
		var travel := Field.movement(direction)
		verify(travel.is_normalized(), "movement speed independent of direction")
		verify(Field.project(travel).normalized().is_equal_approx(direction), "input matches screen direction")
	verify(is_equal_approx(Field.project(Vector2.RIGHT).angle(), PI / 6.0), "30-degree isometric ground edge")
	verify(not arena.visible(Vector2(-11, -12), Vector2(-11, 0)), "solid building blocks fire")
	verify(arena.visible(Vector2(-2, -8.5), Vector2(-2, -5)), "low crate permits fire")
	verify(not arena.visible(Vector2(-2, -8.5), Vector2(-2, -5), true), "crate blocks travel")
	for kind in Field.MAP.data.layouts:
		_routes(Field.new(kind))
	_controls()
	_loadouts()
	_coop()
	_combat()
	for key in Game.CATALOG.data.missions:
		_campaign(key)
	print("Mission tests: %d checks, %d failures" % [checks, failures])
	quit(1 if failures else 0)

func _routes(arena: Field) -> void:
	for i in 7:
		var destination := arena.site(i)
		verify(arena.clear(destination), "clear objective")
		verify(_arrives(arena, Vector2.ZERO, destination), "path to objective " + str(i))
		verify(_arrives(arena, destination, Vector2.ZERO), "path to extraction from " + str(i))
	# Real playthroughs found two stranded positions. One rounded diagonally
	# through a crate, the other stood under a millimetre outside a truck.
	for corner in [Vector2(6.352763, -3.402831), Vector2(-5.344273, 1.230724)]:
		if arena.clear(corner):
			verify(_arrives(arena, corner, Vector2.ZERO), "escape cover at " + str(corner))
	for wall in arena.walls:
		for angle in 4:
			var normal := Vector2.from_angle(angle * PI / 2).round()
			var edge := wall.get_center() + normal * (wall.size / 2 + Vector2.ONE * 0.0004)
			if arena.clear(edge):
				var cell := arena.nearest_cell(edge)
				verify(not arena.grid.is_point_solid(cell) and arena.visible(edge, Vector2(cell), true),
					"reachable cell beside obstacle at " + str(edge))

func _arrives(arena: Field, pos: Vector2, goal: Vector2) -> bool:
	for n in 450:
		var point := arena.waypoint(pos, goal)
		pos = arena.slide(pos, pos.direction_to(point) * 0.15)
		if not arena.clear(pos): return false
		if pos.distance_to(goal) < 0.3: return true
	return false

func _controls() -> void:
	var config := Deployment.exercise()
	config.players = 2
	var game := Game.new(config)
	var cmd := [Deployment.idle(), Deployment.idle()]
	game.tick(DT, cmd)
	verify(game.elapsed == 0, "safe deployment")
	cmd[0].x = 1
	cmd[1].y = -1
	cmd[0].ability = true
	cmd[1].ability = true
	cmd[0].slot = 1
	cmd[0].fire = true
	game.tick(DT, cmd)
	verify(game.sentry != null and game.operators[1].cloak > 0, "independent abilities")
	verify(game.operators[0].weapon() == "rifle", "slot selection")
	verify(game.operators[0].inventory.ammo.rifle == 179, "shot consumes ammunition")
	for i in 36: game.tick(DT, cmd)
	verify(Field.project(game.operators[0].pos - Game.SPAWN[0]).x > 2, "P1 runs right")
	verify(Field.project(game.operators[1].pos - Game.SPAWN[1]).y < -1, "P2 runs up")
	game.enemies.clear()
	game.operators[0].hp = 0
	game.operators[1].pos = game.operators[0].pos
	cmd = [Deployment.idle(), Deployment.idle()]
	cmd[1].use = true
	for i in 120: game.tick(DT, cmd)
	verify(game.operators[0].hp > 0 and game.operators[1].revives == 1, "hold to revive")
	game.operators[0].hp = 0
	game.operators[1].hp = 0
	game.tick(DT, cmd)
	verify(game.ended, "squad down ends game")

func _loadouts() -> void:
	var config := Deployment.exercise()
	config.soloRole = "scout"
	config.upgrades.health = 2
	config.inventories[0].loadout = ["pistol", "rifle", "sniper"]
	config.inventories[0].ammo.rifle = 0
	var game := Game.new(config)
	var player := game.operators[0]
	verify(player.kind == "scout" and game.operators[1].kind == "heavy", "solo roles swap")
	verify(is_equal_approx(player.maximum, 126), "health upgrades")
	var cmd := [Deployment.idle(), Deployment.idle()]
	cmd[0].cycle = true
	game.tick(DT, cmd)
	verify(player.weapon() == "sniper", "touch switch skips an empty rifle")
	cmd[0].cycle = false
	cmd[0].fire = true
	player.inventory.ammo.sniper = 1
	game.tick(DT, cmd)
	verify(player.weapon() == "pistol" and player.inventory.ammo.sniper == 0, "last round falls back to pistol")
	player.inventory.loadout = ["rifle", "sniper"]
	player.equip(0)
	verify(player.weapon() == "pistol", "fallback works with no pistol slot")
	game._resupply()
	player.cycle()
	verify(player.weapon() == "rifle", "recovered ammo restores a dry loadout")

func _coop() -> void:
	var config := Deployment.exercise()
	config.players = 2
	var game := Game.new(config)
	var a := game.operators[0]
	var b := game.operators[1]
	a.pos = Vector2(-7, 0)
	b.pos = Vector2(7, 0)
	game._walk(a, Vector2.LEFT, 0.1, b)
	verify(a.pos.distance_to(b.pos) <= Game.FORMATION_RADIUS, "no runaway co-op zoom")
	game._walk(a, Vector2.DOWN, 0.1, b)
	verify(a.pos.y > 0, "co-op tether allows circling")
	b.hp = 0
	game._walk(a, Vector2.LEFT, 0.1, b)
	verify(a.pos.distance_to(b.pos) > Game.FORMATION_RADIUS, "survivor can leave formation")

func _combat() -> void:
	var game := Game.new(Deployment.exercise())
	var p := game.operators[0]
	p.pos = Vector2.ZERO
	game.enemies.clear()
	game._add_enemy("armored", Vector2(-9, -7))
	game._add_enemy("shambler", Vector2(0, 5))
	game._add_enemy("runner", Vector2(7, 0))
	var target := game._choose(p, 14.0, null)
	verify(target == game.enemies[2], "visible threat beats a blocked enemy")
	verify(game._choose(p, 14.0, Vector2(0, 5)) == game.enemies[1], "pointer prioritizes a selected enemy")
	verify(game._choose(p, 4.5, null) == null, "short range never fires beyond reach")
	game._spawn_boss()
	verify(game._choose(p, 14.0, null) == game.boss, "boss priority")
	game.enemies[1].pos = Vector2(0, 1.6)
	verify(game._choose(p, 14.0, null) == game.enemies[1], "immediate melee threat can override boss")
	game._damage(game.boss, 10000, p)
	game.operators[1].pos = Vector2.ZERO
	for i in 89: game._objectives(DT)
	verify(game.timer > 1.4, "extraction timer is running")
	p.pos = Vector2(5, 0)
	game._objectives(DT)
	verify(game.timer == 0, "leaving the pad resets the extraction hold")
	for id in Game.CATALOG.data.weapons:
		game = Game.new(Deployment.exercise())
		game.enemies.clear()
		game._add_enemy("armored", Vector2(1.0, 0))
		game._add_enemy("shambler", Vector2(1.7, 0))
		p = game.operators[0]
		p.pos = Vector2.ZERO
		p.inventory.loadout = [id]
		p.inventory.ammo[id] = 4
		game._shoot(p, p)
		verify(game.enemies[0].hp < game.enemies[0].maximum and p.hits > 0, id + " damages target")
		verify(p.inventory.ammo[id] == (4 if id == "pistol" else 3), id + " ammo cost")
		if id in ["rocket", "flamethrower", "disintegrator", "minigun", "sniper"]:
			verify(game.enemies[1].hp < game.enemies[1].maximum, id + " secondary effect")

func _campaign(id: String) -> void:
	var config := Deployment.exercise(id)
	var game := Game.new(JSON.parse_string(JSON.stringify(config)))
	for enemy in game.enemies: verify(game.arena.clear(enemy.pos), "clear spawn for " + enemy.kind)
	var cmd := [Deployment.idle(), Deployment.idle()]
	var saves: Array = []
	var results: Array = []
	game.saved.connect(func(data): saves.append(data))
	game.finished.connect(func(data): results.append(data))
	cmd[0].use = true
	cmd[0].fire = true
	for site in game.sites.duplicate():
		game.operators[0].pos = site.pos + Vector2(1.2, 0)
		game.operators[1].pos = site.pos - Vector2(1.2, 0)
		for i in 300:
			game.enemies.clear()
			game.tick(DT, cmd)
			if not game.sites.has(site): break
	verify(saves.size() == 3, id + " saves each objective")
	if saves.size() != 3: return
	verify(saves[0].completedSites.size() == 1, "old checkpoint remains independent")
	config.completed = saves[1].completedSites
	var resumed := Game.new(config)
	verify(resumed.sites.size() == 1 and resumed.sites[0].site == 5, "resume exact sites")
	config.completed = saves[2].completedSites
	var encounter := Game.new(config)
	verify(encounter.boss != null, "full checkpoint restores boss")
	for i in 150: game.tick(DT, cmd)
	verify(game.boss != null, "boss arrived")
	if not game.boss: return
	game.boss.hp = game.boss.maximum * 0.45
	cmd[0].fire = false
	for i in 140: game.tick(DT, cmd)
	verify(game.phase_two and game.windup > 0, "boss telegraphs fire")
	verify(not game.hazards.is_empty() or id == "broken-convoy", "phase two pattern")
	game._damage(game.boss, 9999, game.operators[0])
	verify(game.phase == "evac" and not game.ended, "boss death starts evacuation")
	verify(game.hazards.is_empty() and game.windup == 0, "pending boss attacks cancelled")
	for p in game.operators: p.pos = Vector2.ZERO
	for i in 200: game.tick(DT, cmd)
	verify(results.size() == 1 and results[0].won and results[0].missionId == id, "extraction ends once")
