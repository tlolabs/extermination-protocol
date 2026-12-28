extends SceneTree

func _initialize() -> void:
	var output := FileAccess.open(OS.get_cmdline_user_args()[0], FileAccess.WRITE)
	output.store_line(Engine.get_license_text())
	for name in Engine.get_license_info():
		output.store_line("\n" + name + "\n" + Engine.get_license_info()[name])
	for library in Engine.get_copyright_info():
		output.store_line(library.name + "  " + str(library.parts))
	output.close()
	quit()
