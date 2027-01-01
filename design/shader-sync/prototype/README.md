# Run the prototype

1. In a copy of `shader-library-godot`, put `runner.gd`, `runner.tscn` and `shell.html` in `web/`, and
   `export_presets.cfg` at the root. Point its two template paths at Godot 4.8's web templates.
2. In `project.godot`, set `run/main_scene="res://web/runner.tscn"` and add
   `renderer/rendering_method.web="gl_compatibility"` under `[rendering]`.
3. Make a `site` folder next to the copy, with `index.html`, an empty `scene` folder and
   `wind_meadow.gdshader` saved as `meadow.gdshader`.
4. `godot --headless --path . --export-release Web ../site/scene/index.html`
5. `node serve.cjs <site folder> 3200`, then open http://localhost:3200. The browser must be visible.

`serve.cjs` sends the same security policy as the site's `/simulations` path.
