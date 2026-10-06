---
name: gemini-image
description: "Generate or edit an image with Google's models through Antigravity CLI. Use when the user requests Gemini or Nano Banana image generation."
---

# Gemini Image Generation Through Antigravity

Use `agy`, the Antigravity CLI. This skill retains its existing name for callers.

## Generate an image

1. Check `agy --version` (1.3.0 or later). Authenticate with interactive `agy`
   if a headless call reports authentication required.
2. Choose an absolute output directory. Write the full image request into
   `image-request.txt` there. Include the requested final filename and background.
   Do not interpolate the user's description into a shell command.
3. Run from that directory:

```bash
agy --mode accept-edits --dangerously-skip-permissions --print-timeout 5m \
  -p "Read image-request.txt. Generate the requested image using your generate_image tool. Save the finished image at the absolute path specified in the request. Report the actual saved path."
```

`-p` runs once and exits. The permission flag preserves the old skill's
non-interactive tool approval behavior. Limit the request to the image task.

4. Check the exit code and confirm the named image was created during this run.
   Inspect it with the available image viewer. Report the actual absolute path.
   An answer describing an image is not a generated image.

## Existing Nano Banana extension

Antigravity provides a native `generate_image` tool. If the user specifically
needs their Nano Banana MCP extension, import it with `agy plugin import gemini`
and enable `nanobanana`. Keep its existing API key private. Verify that the MCP
server command resolves to the imported server before calling its image tools.

The native tool and the MCP extension can save into different locations.
Use the returned path and verify the file instead of assuming that the newest
file in `nanobanana-output/` belongs to this request.
