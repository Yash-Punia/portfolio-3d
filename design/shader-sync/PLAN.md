# Live Godot scenes, fed by GitHub

Status: built, not yet deployed. Steps 1 to 5 are done; step 6 (tuning) is open. The prototype in
`prototype/` is what the live frame came from. Written 2027-01-01.

## Goal

1. A shader page shows the code on the left and the real Godot scene on the right, updating as you type.
2. A push to `shader-library-godot` shows up on the site. Nothing is copied by hand and the site is not redeployed.

## What the prototype showed

Hilltop scene, Godot 4.8 web export, in a sandboxed frame, desktop Chrome on the development laptop.

| Question | Result |
| --- | --- |
| Does the scene run unedited? | Yes. A runner hosts it and drives its `seek()`. Katana works too, glow included |
| Speed | About 120 fps with all 90,000 blades (katana about 230). Phones and weak GPUs: not measured |
| Time from edit to picture | About 0.3 s, of which 0.25 s is waiting for typing to stop |
| A mistake in the code | Godot names the right line. The last good version stays on screen |
| Download | Engine 7.7 MB, all scenes together 6.2 MB (Brotli) |
| Export time | 6 s locally |
| Looks the same? | Nearly. The tree's shaded side is darker under the Compatibility renderer |

Also tested: it runs under the site's own security policy, and a pack exported on its own loads into an
engine exported earlier. So a new scene needs a new pack, never a new engine.

Scenes that set their own shader values (the hilltop does, for its colours) hide the defaults in the
code. The runner reports those values, and the page writes them into the code it shows.

## Can the site just read GitHub?

Yes for everything except Godot scenes.

| Part | Read from GitHub directly? |
| --- | --- |
| Shader code, READMEs, pictures | Yes. Plain files |
| Scenes, scripts and art inside Godot | No. Godot needs them imported and packed into a `.pck` first, which takes the Godot editor |

So shader code needs no automation. Scenes need one small GitHub Action, which runs in the shader
repo by itself after a push.

## Design

    push ─► GitHub repo ─► webhook ─────────────► site reads code, text and pictures
                 └─► Action: pack scenes ─► release ─► webhook ─► site uses the new pack

**What appears.** A folder shows in the Lab only if it contains `lab.json`. Without this gate, every
push would publish unfinished work from a private repo. Title and description come from the folder's
README, and its web address is the folder's name with dashes.

    { "order": 30, "shader": "wind_meadow.gdshader", "scene": "hilltop_scene.tscn",
      "cover": "lab/cover.jpg" }

A 2D shader lists its `textures` (and `top`) instead of a `scene`, and keeps using the site's own light
renderer. Only shaders with a `scene` load Godot.

**What becomes public.** For a listed folder: its shader, pictures, **and the scene's scripts and art**,
which anyone can extract from a pack. For any other folder: nothing. So the Action deletes folders
without `lab.json` before packing, and the site serves only files that a current `lab.json` names, never
a path from the address.

**Reading.** The server asks GitHub for the newest commit, cached for 60 s. Everything else is read at
that exact commit and cached for good, because a commit never changes. So one page never mixes two
versions, and a quiet minute costs at most one request (the limit is 5,000 an hour).

**How fresh.** A push calls a webhook on the site, which marks its cached copy as old. The next visit
starts a new read, and the visit after that shows the new code. The old copy is kept until the read works,
so a GitHub failure never takes the site down. The same webhook
fires again when the Action publishes the packed scenes as a release. The once-a-minute check is the backup, as GitHub does not resend a failed call.

**Code and scene stay together.** Packs are named by commit. A shader with a `scene` is read at the
newest commit that has a pack, so its code is never ahead of its scene. 2D shaders use the newest commit.

**If GitHub is down.** The site keeps serving the last good copy. A deploy during an outage fails, and
the previous deploy stays up.

**Access.** The repo stays private. The site reads it with a fine-grained token limited to this repo,
Contents: read-only, held on the server only. It expires and has to be renewed.

**Godot.** The engine is fixed files in `public/godot/<version>/`. The Action must use the same Godot
version. The scene pack is streamed through the site, as the release is private.

**Safety.** The frame is sandboxed without `allow-same-origin`, so visitors' code cannot reach the site.
That also makes its own files count as another origin, so the engine and the pack need
`access-control-allow-origin: *`. It needs `wasm-unsafe-eval` on its own path only, as `/simulations` has
now. Messages are checked against the frame that sent them.

**Loading.** The cover shows first, and "Run it live" loads Godot. Phones start with fewer
blades.

**Sanity.** Shaders leave Sanity, so there is one source. Blog posts and everything else stay.

## Steps

1. **Shader repo:** `lab.json` in each of the four folders, plus the pictures made for the Lab. That repo
   never holds video, so the meadow clip stays out. Its `preview.png` files are three scenes wide, so they cannot be the covers.
   Done when the site's reader lists all four.
2. **Reader:** `lab/github.ts` turns a commit into the `Shader[]` the console already uses. Tests: a
   folder without `lab.json` is skipped; a broken `lab.json` skips that folder and keeps the rest; a
   missing README falls back to the folder's name.
3. **Switch over:** use the reader in `getContent`, add the webhook, serve pictures from the site, and move
   `backdrop()`, `shareImage()` and `textureFor()` off Sanity image addresses. Then remove the Sanity shader
   type, its query and the four drafts. Done when a pushed edit shows on a preview deployment without a
   redeploy, and an unlisted folder's file gives 404.
4. **Runner and Action:** add `web/` and the workflow to the shader repo. Done when a push produces a pack
   that holds only listed folders.
5. **Godot frame:** add it to the shader page, with sliders and errors using the Lab's own controls.
   Done when the meadow and the 3D sword slash run on a preview deployment.
6. **Tune:** match the tree's colours, measure on a real phone and on integrated graphics, and set the
   blade count from that.

Steps 1 to 3 give automatic updates without any Godot. Steps 4 to 6 add live 3D.

## Still to check

- Real phones: speed, memory and whether iOS Safari copes with the download. If not, phones keep the picture.
- That Vercel compresses the engine file and caches the streamed pack.
- An endless loop typed into a shader can hang the visitor's graphics. Stop has to remove the frame.

## Needs Yash

Agreed on 2027-01-01, apart from the token, which is still to be made:

- OK that shaders leave Sanity, and the four drafts are deleted.
- OK that the scripts and art of listed scenes become public.
- A GitHub token: this repo only, Contents read-only, added to Vercel as `GITHUB_SHADERS_TOKEN`.
- OK to push `lab.json`, `lab/`, `web/` and the workflow to the shader repo, and to add its webhook.
