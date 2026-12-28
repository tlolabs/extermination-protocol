shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
void fragment() {
	float d = length(UV * 2.0 - 1.0);
	ALBEDO = vec3(0.006, 0.016, 0.024);
	ALPHA = (1.0 - smoothstep(0.32, 1.0, d)) * 0.78;
}
