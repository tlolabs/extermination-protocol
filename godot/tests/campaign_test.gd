extends SceneTree

# Drive only the public mission inputs. Each squad must reach a real outcome
# with enemies, cooldowns, ammunition, checkpoints and AI enabled.
const Game = preload("res://src/encounter.gd")
const Plan = preload("res://src/deployment.gd")
const Arena = preload("res://src/arena.gd")
const ROUTES := [[0, 2, 5], [1, 3, 6], [4, 3, 2], [2, 5, 0], [6, 1, 2], [0, 6, 4]]
const MAX_TICKS := 60 * 150

var result := {}
var failures := 0
var victories := 0
var runs := 0

func _initialize() -> void:
	for mission in Game.CATALOG.data.missions:
		var extracted := {}
		for i in ROUTES.size():
			var config := Plan.exercise(mission)
			config.soloRole = "heavy" if i % 2 == 0 else "scout"
			config.sites = ROUTES[i]
			config.seed = 411 + i
			var game := Game.new(config)
			_play(game)
			runs += 1
			if result.is_empty():
				printerr("Stalled on ", mission, " route ", i, " in ", game.phase)
				failures += 1
			elif result.won:
				victories += 1
				extracted[config.soloRole] = true
				if game.completed.size() != 3 or game.timer < Game.HOLD_TIME:
					printerr("Incomplete extraction on ", mission, " route ", i)
					failures += 1
		if extracted.size() != 2:
			printerr("Expected a winning route with each specialist on ", mission)
			failures += 1
	print("Campaign playthroughs: %d runs, %d extractions, %d test failures" % [runs, victories, failures])
	quit(1 if failures else 0)

func _play(game: Game) -> void:
	result = {}
	game.finished.connect(func(outcome): result = outcome)
	var player := game.operators[0]
	var partner := game.operators[1]
	var cmd := [Plan.idle(), Plan.idle()]
	cmd[0].fire = true
	cmd[0].use = true
	for tick in MAX_TICKS:
		if tick % 6 == 0:
			var target := Vector2.ZERO
			if not game.sites.is_empty(): target = game.sites[0].pos
			elif game.boss: target = game.boss.pos
			if partner.hp <= 0: target = partner.pos
			var point := game.arena.waypoint(player.pos, target)
			var dir := Arena.project(point - player.pos).normalized()
			var distance := 7.0 if game.boss and partner.hp > 0 else 1.4
			if player.pos.distance_to(target) < distance and game.arena.visible(player.pos, target):
				dir = Vector2.ZERO
				if game.boss and (not game.hazards.is_empty() or game.windup > 0):
					dir = Arena.project((target - player.pos).normalized().orthogonal()).normalized()
			cmd[0].x = dir.x
			cmd[0].y = dir.y
			cmd[0].ability = game._nearby(player.pos, 5) > 2 or game.boss != null
			cmd[0].slot = 1 if player.inventory.ammo.rifle > 0 else 0
		game.tick(1.0 / 60.0, cmd)
		if game.ended: break
