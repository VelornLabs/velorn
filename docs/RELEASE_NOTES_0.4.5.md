# Velorn v0.4.5 — Own workflow fix, stop one shot, and more inputs for your own video workflow

A small release. It repairs something 0.4.4 got wrong for people who use their
own ComfyUI workflow in Director, and adds a few things asked for on GitHub and
Discord.

## Fixed: your own keyframe workflow

Two things in the 0.4.4 notes did not work as written. Sorry about that.

- **A picture input a shot does not use is switched off again.** In 0.4.4 it
  stayed on, so an old picture saved in your workflow could end up in a
  keyframe for a shot with no second person or no place. This worked before
  0.4.4 and works again now.
- **Your own keyframe workflow can make shots with nobody in them.** This was
  announced in 0.4.4 but did not take effect. If your workflow only takes its
  starting picture as an extra, it now makes those shots itself instead of
  handing them to Z-Image Turbo.

If you only use the built-in models, none of this affected you.

## Director

- **Your own video workflow can take the people and the place of a shot.**
  Until now it got the keyframe, the prompt and the piece of the song. Add
  Load Image nodes named `VELORN_REFERENCE_IMAGE_1`, `VELORN_REFERENCE_IMAGE_2`
  and `VELORN_PLACE_IMAGE` and Velorn fills them with the shot's cast pictures
  and place picture. That is what a model that works from reference pictures
  needs, such as MiniMax H3 reference-to-video. All three are optional, and a
  workflow without them runs exactly as before.
- **Stop one shot's video.** While a shot's video is waiting or being made, a
  small X sits on its card. It stops that one shot and the rest keep going.
  For a paid cloud model, or your own workflow, the X shows only while the
  shot is still waiting: once such a job has been sent, stopping it would not
  stop the charge and would only lose the result.
- **Read the whole prompt.** Hold the mouse over a shot's one-line description
  to see all of it, on keyframe cards and video cards.

## ComfyUI

- **LTX 2.3 text to video no longer needs `example.png`.** The workflow loaded
  a placeholder picture from ComfyUI's input folder, and ComfyUI refused the
  whole job when that file was missing. It now makes a blank picture itself.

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
