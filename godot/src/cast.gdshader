shader_type spatial;
render_mode unshaded, cull_disabled;

// A second pass projects moving silhouettes onto the flat floor. Re-sampling
// the baked floor keeps overlapping triangles from stacking translucent black.
uniform sampler2D ground : source_color, filter_linear_mipmap_anisotropic;
uniform float extent;

void vertex() {
	vec3 world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	world.xz += vec2(-0.86, 0.56) * world.y;
	world.y = 0.008;
	UV = world.xz / extent + vec2(0.5);
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(world, 1.0);
}

void fragment() {
	ALBEDO = texture(ground, UV).rgb * vec3(0.46, 0.55, 0.62);
}
