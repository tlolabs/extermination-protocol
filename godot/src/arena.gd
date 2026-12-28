extends RefCounted

# Ground coordinates are (world X, world Z). The camera looks along (-1,-1,-1).
# Undo the shortened vertical axis before rotating input into the ground plane.
const ROOT_3 := 1.7320508075688772
const MAP = preload("res://arena.json")
const BODY_RADIUS := 0.43
var limit: float = MAP.data.limit
var blocks: Array
var lights: Array
var walls: Array[Rect2] = []
var cover: Array[Rect2] = []
var grid := AStarGrid2D.new()

static func ground(p: Vector2, height := 0.0) -> Vector3:
	return Vector3(p.x, height, p.y)

static func project(v: Vector2) -> Vector2:
	return Vector2(v.x - v.y, (v.x + v.y) / ROOT_3) / sqrt(2.0)

static func movement(v: Vector2) -> Vector2:
	return Vector2(v.x + ROOT_3 * v.y, ROOT_3 * v.y - v.x).normalized() * minf(v.length(), 1.0)

func _init(theme := "nests") -> void:
	blocks = MAP.data.blocks + MAP.data.layouts[theme]
	lights = MAP.data.lights + MAP.data.beacons[theme]
	for block in blocks:
		var size := Vector2(block[3], block[4])
		var rect := Rect2(Vector2(block[1], block[2]) - size * 0.5, size)
		walls.append(rect.grow(BODY_RADIUS))
		if block[0] != "crate":
			cover.append(rect)
	grid.region = Rect2i(-int(limit), -int(limit), int(limit * 2 + 1), int(limit * 2 + 1))
	grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	grid.update()
	for wall in walls:
		for x in range(ceili(wall.position.x), floori(wall.end.x) + 1):
			for z in range(ceili(wall.position.y), floori(wall.end.y) + 1):
				grid.set_point_solid(Vector2i(x, z))

func site(index: int) -> Vector2:
	var location: Array = MAP.data.sites[index]
	return Vector2(location[0], location[1])

func clear(pos: Vector2) -> bool:
	if maxf(absf(pos.x), absf(pos.y)) > limit:
		return false
	for wall in walls:
		if wall.has_point(pos):
			return false
	return true

func visible(a: Vector2, b: Vector2, walking := false) -> bool:
	# Separating axes for an axis-aligned rectangle and a segment are X,
	# Z and the segment's normal. Travel must use the exact same wall
	# clearance as slide(), or a free point near a wall can be marooned.
	var ray := Rect2(a, Vector2.ZERO).expand(b)
	if not walking: ray = ray.grow(0.001)
	var normal := (b - a).orthogonal()
	for wall in (walls if walking else cover):
		if ray.intersects(wall) and absf((wall.get_center() - a).dot(normal)) <= 0.5 * wall.size.dot(normal.abs()):
			return false
	return true

# Resolve each axis separately so running at an angle slides along cover.
func slide(pos: Vector2, delta: Vector2) -> Vector2:
	var target := (pos + delta).clampf(-limit, limit)
	for wall in walls:
		if wall.has_point(Vector2(target.x, pos.y)):
			target.x = pos.x
			break
	for wall in walls:
		if wall.has_point(target):
			target.y = pos.y
			break
	return target

func nearest_cell(p: Vector2) -> Vector2i:
	var cell := Vector2i(p.round())
	# Rounding near a corner can put a free grid cell on the opposite
	# side of the obstacle. The walk to the cell must also be clear.
	if not grid.is_point_solid(cell) and visible(p, Vector2(cell), true):
		return cell
	var best := cell
	var cost := INF
	for x in range(-1, 2):
		for y in range(-1, 2):
			var n := cell + Vector2i(x, y)
			var distance := p.distance_squared_to(Vector2(n))
			if grid.is_in_boundsv(n) and not grid.is_point_solid(n) and distance < cost and visible(p, Vector2(n), true):
				best = n
				cost = distance
	return best

# Only use the grid when a structure blocks a direct walk. Seek the furthest
# visible path point, rather than snapping the character to grid coordinates.
func waypoint(pos: Vector2, goal: Vector2) -> Vector2:
	if visible(pos, goal, true):
		return goal
	var path := grid.get_point_path(nearest_cell(pos), nearest_cell(goal))
	for i in range(path.size() - 1, -1, -1):
		if visible(pos, path[i], true):
			return path[i]
	return pos
