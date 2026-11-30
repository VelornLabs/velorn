# Velorn v0.4.4 — Export fix for layered clips, and fixes from your reports

This release fixes an export bug and a group of problems reported on GitHub
and Discord. Thank you to everyone who wrote them up.

## Export shows the layers under a clip again

On a tall (9:16) timeline, a wide clip placed over a blurred, enlarged copy of
itself looked right in the preview, but the exported video had black above and
below the clip. The blurred layer was missing.

The cause: when the export started, Velorn lost track of the picture size of
each clip. Without it, a clip was taken to fill the whole frame, and everything
under it was skipped.

From this version on the export keeps the size, and a clip never hides the
layers under it unless it really covers the frame.

The same layout exported through an AI agent had a different fault: every clip
was enlarged to fill the frame. That is fixed too.

## Director

- **Step through your shots in the big preview.** With a keyframe or a video
  open big, press the left and right arrow keys, or the round arrows on the
  picture, to go to the previous or next shot. A small counter shows where you
  are.
- **Tall and square shots are shown whole.** In a 9:16 or 1:1 music video the
  shot tiles now have the shape of the picture instead of a cropped wide strip.
- **Your own keyframe workflow can make shots with nobody in them.** A custom
  keyframe workflow with a starting picture input used to hand every shot
  without a cast picture to Z-Image Turbo. If your workflow only takes that
  picture as an extra, it now makes those shots itself.
- A picture input that a shot does not use is now really switched off for that
  run, so an old picture saved in your workflow cannot leak into the result.

## ComfyUI

- **A slow start is no longer stopped.** Velorn used to stop ComfyUI when it
  took longer than two minutes to start, which broke first starts with many
  custom nodes or a slow disk. It now tells you the start is taking longer than
  usual and keeps waiting. You can still press Stop. The setting is now called
  "Slow start warning".
- **Models in subfolders are found.** A model kept in a subfolder of a ComfyUI
  models folder is now found on nodes that use ComfyUI's newer list format.
- **The two LongCat image workflows are removed.** They came from the old
  Generate tab and no longer worked on current ComfyUI.

## For AI agents (MCP)

- `add_adjustment_clip` can apply a LUT: pass `adjustments.lut` as
  `{ lutId, amount }`. The new read-only tool `list_luts` gives the ids of the
  LUTs in your library.
- Settings the tool cannot use are no longer dropped without a word. They come
  back as `warnings`, and the call still succeeds.
- `import_comfyui_workflow`: the preview now says when the ComfyUI page inside
  Velorn is not loaded yet and what to do about it, and applying waits longer
  for a page that is still loading.

## Downloads

- `Windows Installer`: standard Windows install for most users
- `Windows Portable`: no-install Windows build
- `Mac (Apple Silicon)`: for M1, M2, M3 and newer Macs
- `Mac (Intel)`: for older Intel-based Macs
- `Linux AppImage`: portable Linux build
- `Linux deb`: Debian/Ubuntu package

**On Windows:** you may see a blue box that says "Windows protected your PC". That is normal for a new version. The installer is signed (the box shows Jaime Aguirre as publisher), but Windows shows this for any file that not many people have downloaded yet. Click **More info** if you do not see a button, then **Run anyway**.

Ignore the auto-generated source-code archives unless you plan to build Velorn
from source.
