# Velorn v0.4.6 — Use a ComfyUI on another computer, and a frozen ComfyUI tab fixed

A small release: one new thing that people have asked for since May, and one
fix.

## New: use a ComfyUI that runs on another computer

Until now Velorn only talked to a ComfyUI on the same computer. If your
graphics card sits in another machine at home or in the studio, you can now
point Velorn at it and work from a laptop.

- **Where to find it.** Settings > ComfyUI > "ComfyUI is on another computer".
  Switch it on, type the address of that computer (for example
  `192.168.1.50:8188`) and press "Save and test".
- **It is off by default.** While it is off, nothing about Velorn changes.
- **On the other computer,** start ComfyUI with `--listen --enable-cors-header`
  so it accepts connections from your network.
- **Models are not downloaded for you there.** Velorn cannot put files on
  another computer or start ComfyUI there. When something is missing, Velorn
  shows a list instead of a Download button: each file, the folder it belongs
  in and where to get it. Put them on that computer, restart ComfyUI there and
  press "Check again".
- **Use it on a network you trust.** A ComfyUI started this way has no
  password: anyone on the same network can use it. What Velorn sends to it is
  not protected on the way, and that includes your Comfy API key when a job
  uses a paid Comfy node.
- **Still only with a ComfyUI on this computer:** starting and stopping
  ComfyUI from Velorn, sharing your GPU, and remembering one of your own
  workflows as "runs on my computer".

This is new. It has been tried with Velorn on a Mac and ComfyUI on a Linux PC
on the same home network. If something does not work on your setup, please say
so in issue 28, where this was first asked for.

## Fixed

- **The ComfyUI tab no longer freezes.** On some computers the ComfyUI page
  inside Velorn stopped responding shortly after it loaded, while the rest of
  Velorn kept working. Velorn looks in that page for your Comfy login to show
  your credit balance, and one kind of leftover text in the page made that
  search run forever. Thanks to labyrinth2061 for finding the cause (issue 148).

## Under the hood

- The `ws` library is updated to 8.23.1, which closes a security warning in
  8.22.0.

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
