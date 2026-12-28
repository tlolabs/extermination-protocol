shader_type spatial;
render_mode unshaded, cull_disabled;

// Cold sky, warm sun and blue rim. Zero vertex alpha marks emissive paint.
uniform float veil = 0.0;
uniform vec3 overlay = vec3(0.0);
uniform vec3 sunlight = vec3(0.94, 0.61, 0.28);
uniform float wear = 0.0;
varying vec3 paint;
varying vec2 surface;
varying float weathering;

void vertex() {
	vec3 n = normalize(MODEL_NORMAL_MATRIX * NORMAL);
	float key = max(dot(n, normalize(vec3(0.84, 0.68, -0.55))), 0.0);
	float rim = max(dot(n, normalize(vec3(-0.64, 0.39, -0.73))), 0.0);
	float sky = max(n.y, 0.0);
	vec3 light = vec3(0.39, 0.52, 0.62) + sky * vec3(0.31, 0.39, 0.45)
		+ key * sunlight + rim * vec3(0.23, 0.40, 0.49);
	float height = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
	float occlusion = 0.67 + 0.33 * smoothstep(0.02, 1.12, height);
	vec3 tone = COLOR.rgb * light * occlusion + vec3(0.006, 0.018, 0.026);
	paint = mix(COLOR.rgb, tone, COLOR.a) + overlay;
	weathering = COLOR.a * wear;
	// Planar projection in model space keeps scuffs attached to moving parts.
	vec3 axis = abs(NORMAL);
	surface = axis.y > max(axis.x, axis.z) ? VERTEX.xz :
		(axis.x > axis.z ? VERTEX.zy : VERTEX.xy);
}

float noise_tile(vec2 cell) {
	vec3 v = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
	v += dot(v, v.yzx + 33.33);
	return fract((v.x + v.y) * v.z);
}

void fragment() {
	if (veil > 0.0 && fract(dot(floor(FRAGCOORD.xy), vec2(0.25, 0.5))) < veil) {
		discard;
	}
	ALBEDO = paint;
	if (weathering > 0.0) {
		float mottling = noise_tile(floor(surface * vec2(4.0, 7.0)));
		float grain = noise_tile(floor(surface * 23.0));
		float detail = clamp(1.45 - length(fwidth(surface)) * 12.0, 0.0, 1.0);
		ALBEDO *= 1.0 + weathering * (0.12 * (mottling - 0.7) + detail * 0.19 * (grain - 0.65));
	}
}
