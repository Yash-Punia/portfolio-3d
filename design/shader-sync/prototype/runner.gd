# Shows one example scene in a web page and swaps its shader while it runs.
# The page sends {type, ...} messages; this answers with ready, ok, error and stats.
extends Node

# Catches shader errors, which Godot otherwise only prints.
class Catcher extends Logger:
	var found: Array = []
	func _log_error(_function: String, _file: String, line: int, code: String, rationale: String, _notify: bool, type: int, _traces: Array) -> void:
		if type == ERROR_TYPE_SHADER: found.append({line = line, text = rationale if rationale else code})

var catcher := Catcher.new()
var scene: Node
var targets: Array[ShaderMaterial] = []
var fields: Array[MultiMesh] = []
var preset := {} # values the scene gives the shader in place of its defaults
var now := 0.0
var playing := true
var since := 0.0
var on_message: JavaScriptObject


func _ready() -> void:
	OS.add_logger(catcher)
	if not OS.has_feature("web"): return
	on_message = JavaScriptBridge.create_callback(receive)
	JavaScriptBridge.get_interface("window").labReceive = on_message
	say({type = "ready"})


func say(message: Dictionary) -> void:
	JavaScriptBridge.get_interface("window").labSend(JSON.stringify(message))


func receive(args: Array) -> void:
	var m: Dictionary = JSON.parse_string(args[0])
	match m.type:
		"open": open(m.scene, m.shader)
		"code": swap(m.code)
		"play": playing = m.on
		"blades":
			for f in fields: f.visible_instance_count = int(f.instance_count * clampf(m.share, 0.0, 1.0))


# The scenes feed TIME from their own clock. Kept on one line, so errors name the right one.
func clocked(code: String) -> String:
	var kind := RegEx.create_from_string("shader_type\\s+\\w+\\s*;")
	return RegEx.create_from_string("\\bTIME\\b").sub(kind.sub(code, "$0 uniform float scene_time;"), "scene_time", true)


func open(path: String, shader_path: String) -> void:
	if scene: scene.queue_free()
	targets.clear()
	fields.clear()
	var started := Time.get_ticks_msec()
	if not ResourceLoader.exists(path):
		say({type = "failed", text = "This scene is not in the pack: " + path})
		return
	scene = (load(path) as PackedScene).instantiate()
	add_child(scene)
	get_viewport().msaa_3d = Viewport.MSAA_4X
	# Every material made from this shader's file, wherever the scene put it.
	var mark := FileAccess.get_file_as_string(shader_path).get_slice("void ", 1).strip_edges().replace("TIME", "scene_time")
	collect(scene, mark)
	preset = {}
	if targets.size() > 0: preset = presets(targets[0], FileAccess.get_file_as_string(shader_path))
	say({type = "opened", preset = preset, ms = Time.get_ticks_msec() - started, materials = targets.size(), blades = fields.map(func(f: MultiMesh) -> int: return f.instance_count)})


func collect(node: Node, mark: String) -> void:
	var m: Material = null
	if node is GeometryInstance3D: m = node.material_override
	elif node is CanvasItem: m = node.material
	if m is ShaderMaterial and mark in m.shader.code and m not in targets:
		targets.append(m)
		if node is MultiMeshInstance3D: fields.append(node.multimesh)
	for child in node.get_children(): collect(child, mark)


# As the shader language writes them, for the page to put in the code it shows.
func presets(m: ShaderMaterial, code: String) -> Dictionary:
	var found := {}
	for u in RegEx.create_from_string("(?m)^\\s*uniform\\s+(float|vec2|vec3|vec4)\\s+(\\w+)[^;=]*=").search_all(code):
		var v: Variant = m.get_shader_parameter(u.get_string(2))
		if v == null: continue
		if v is Color: v = Vector4(v.r, v.g, v.b, v.a) if u.get_string(1) == "vec4" else Vector3(v.r, v.g, v.b)
		var size := {"vec2": 2, "vec3": 3, "vec4": 4}.get(u.get_string(1), 0) as int
		var parts := PackedStringArray()
		for i in size: parts.append("%.3f" % v[i])
		found[u.get_string(2)] = "%s(%s)" % [u.get_string(1), ", ".join(parts)] if size else "%.3f" % v
	return found


# Tried on a spare shader first, so a mistake never blanks the scene.
func swap(code: String) -> void:
	catcher.found.clear()
	var spare := Shader.new()
	spare.code = clocked(code)
	var probe := ShaderMaterial.new()
	probe.shader = spare
	if catcher.found.is_empty():
		for t in targets:
			# The page has written the scene's values into the code, so the code decides from here on.
			for name: String in preset: t.set_shader_parameter(name, null)
			t.shader.code = spare.code
		say({type = "ok"})
	else:
		say({type = "error", line = catcher.found[0].line, text = catcher.found[0].text})


func _process(delta: float) -> void:
	if not scene: return
	if playing:
		now = fmod(now + delta, 8.0)
		scene.seek(now)
	since += delta
	if since > 1.0:
		since = 0.0
		say({type = "stats", fps = Engine.get_frames_per_second()})
