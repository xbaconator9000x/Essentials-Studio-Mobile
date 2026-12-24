#!/usr/bin/env python3
"""Fail-closed Android emulator native UI smoke; no app data or private assets.

Runs on a free GitHub Actions x86_64 AVD against an actual Tauri Android APK.
Tests installation, first launch, accessibility, SAF picker, and portrait/
landscape relayout. This is not a physical ARM64 test or import/export gate.
"""
from __future__ import annotations

import hashlib
import importlib.util
import struct
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

EVIDENCE = Path(os.environ.get("ANDROID_EMULATOR_EVIDENCE", "android-emulator-evidence"))
EVIDENCE.mkdir(parents=True, exist_ok=True)
APK = Path(sys.argv[1]) if len(sys.argv) > 1 else None


def adb(*args: str, timeout: int = 45, check: bool = True) -> subprocess.CompletedProcess[bytes]:
    response = subprocess.run(["adb", *args], capture_output=True, timeout=timeout)
    if check and response.returncode:
        raise RuntimeError(f"adb {args!r}: {response.returncode}: "
                           f"{response.stderr.decode(errors='replace')[-800:]}")
    return response


def screenshot(name: str) -> tuple[int, int]:
    data = adb("exec-out", "screencap", "-p", timeout=50).stdout
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise AssertionError(f"Android screenshot {name} was not a valid PNG")
    width, height = struct.unpack(">II", data[16:24])
    (EVIDENCE / f"{name}.png").write_bytes(data)
    return width, height


def ui_nodes(name: str) -> list[dict[str, str]]:
    remote = "/data/local/tmp/essentials-ci-hierarchy.xml"
    result = adb("shell", "uiautomator", "dump", remote, timeout=55, check=False)
    if result.returncode:
        raise RuntimeError(f"UIAutomator dump failed: {result.stderr.decode(errors='replace')[-600:]}")
    xml = adb("exec-out", "cat", remote, timeout=30).stdout
    start = xml.find(b"<?xml")
    if start < 0:
        raise RuntimeError("UIAutomator produced no XML document")
    xml = xml[start:]
    (EVIDENCE / f"{name}.xml").write_bytes(xml)
    root = ET.fromstring(xml)
    return [entry.attrib for entry in root.iter("node")]


def label(node: dict[str, str]) -> str:
    return " ".join((node.get("text", ""), node.get("content-desc", ""))).strip()


def locate(nodes: list[dict[str, str]], needle: str) -> tuple[int, int] | None:
    for item in nodes:
        if needle.casefold() not in label(item).casefold():
            continue
        found = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", item.get("bounds", ""))
        if found:
            x1, y1, x2, y2 = map(int, found.groups())
            if x2 > x1 and y2 > y1 and item.get("enabled") != "false":
                return ((x1 + x2) // 2, (y1 + y2) // 2)
    return None


def wait_ui(needle: str, name: str, timeout: int = 100) -> list[dict[str, str]]:
    deadline = time.monotonic() + timeout
    last_message = ""
    attempt = 0
    while time.monotonic() < deadline:
        attempt += 1
        try:
            nodes = ui_nodes(f"{name}-{attempt}")
            if locate(nodes, needle):
                return nodes
            last_message = str([label(n) for n in nodes if label(n)][-20:])
        except (RuntimeError, ET.ParseError) as error:
            last_message = str(error)
        time.sleep(3)
    raise AssertionError(f"Could not reach UI '{needle}' ({name}): {last_message}")


def action(nodes: list[dict[str, str]], name: str) -> tuple[int, int] | None:
    """Find an enabled, visible Android accessibility *button*, not a heading."""
    for item in nodes:
        if not item.get("class", "").endswith("Button"):
            continue
        if name.casefold() in label(item).casefold() and item.get("clickable") != "false":
            coords = locate([item], name)
            if coords:
                return coords
    return None


def toggle_points(nodes: list[dict[str, str]], fallback: tuple[int, int]) -> list[tuple[int, int]]:
    """Candidate tap points inside a button: centre, lower-middle, lower-right."""
    for node in nodes:
        found = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if found:
            left, top, right, bottom = map(int, found.groups())
            height = bottom - top
            return [
                ((left + right) // 2, top + height // 2),
                ((left + right) // 2, top + int(height * 0.75)),
                (right - (right - left) // 4, top + int(height * 0.75)),
            ]
    return [fallback]


def tap(coords: tuple[int, int], hold_ms: int = 0) -> None:
    if hold_ms:
        # A zero-length `input tap` can be too brief for the WebView to count as
        # a click; a short held press at the same point is a real touch.
        adb("shell", "input", "swipe", str(coords[0]), str(coords[1]),
            str(coords[0]), str(coords[1]), str(hold_ms))
        return
    adb("shell", "input", "tap", str(coords[0]), str(coords[1]))


def tap_button(nodes: list[dict[str, str]], name: str) -> None:
    coords = action(nodes, name)
    if not coords:
        raise AssertionError(f"Missing accessible Android button {name!r}: "
                             f"{[label(n) for n in nodes if label(n)][-18:]!r}")
    tap(coords)


def assert_visible_controls(nodes: list[dict[str, str]], names: tuple[str, ...],
                            size: tuple[int, int]) -> None:
    """Fail when mobile buttons are off-screen after actual rotation."""
    width, height = size
    for name in names:
        point = action(nodes, name)
        if point is None:
            raise AssertionError(f"{name!r} not a visible touch button in {width}x{height}")
        if not (0 < point[0] < width and 0 < point[1] < height):
            raise AssertionError(f"{name!r} is outside {width}x{height}: {point}")


def rotate(landscape: bool, name: str, expected_ui: str) -> tuple[list[dict[str, str]], tuple[int, int]]:
    """Verify both native framebuffer orientation and fresh WebView controls."""
    adb("shell", "settings", "put", "system", "accelerometer_rotation", "0")
    adb("shell", "settings", "put", "system", "user_rotation", "1" if landscape else "0")
    deadline = time.monotonic() + 40
    size = (0, 0)
    while time.monotonic() < deadline:
        size = screenshot(name)
        if (size[0] > size[1]) == landscape:
            nodes = wait_ui(expected_ui, name, timeout=25)
            return nodes, size
        time.sleep(2)
    raise AssertionError(f"Native Android rotation did not settle for {name}: {size}")


def current_focus() -> str:
    return adb("shell", "dumpsys", "window", timeout=45).stdout.decode(errors="replace")


def focused_anr_owner(window_dump: str) -> str | None:
    """Read the foreground ANR dialog's process, never search the whole dump.

    The same dumpsys includes the editor's ResumedActivity even when a
    completely unrelated system launcher ANR is covering its window.
    """
    match = re.search(r"mFocusedWindow=[^\n]*Application Not Responding:\s*([\w.]+)",
                      window_dump)
    return match.group(1) if match else None


def recover_pixel_launcher_anr() -> bool:
    """Tap Wait ONLY for the Android system Pixel Launcher, never our app."""
    try:
        nodes = ui_nodes("system-launcher-anr")
        title = " ".join(label(n) for n in nodes).casefold()
        if not any(phrase in title for phrase in (
            "pixel launcher isn't responding",
            "pixel launcher isn’t responding",
            "com.google.android.apps.nexuslauncher isn't responding",
            "com.google.android.apps.nexuslauncher isn’t responding",
        )):
            return False
        wait_control = next((n for n in nodes if label(n).strip().casefold() == "wait"
                             and locate([n], "Wait")), None)
        if wait_control is None:
            return False
        tap(locate([wait_control], "Wait"))
        print("Recovered unrelated Pixel Launcher ANR via its explicit Wait action.", flush=True)
        time.sleep(6)
        return True
    except (RuntimeError, ET.ParseError, subprocess.TimeoutExpired) as error:
        print(f"Could not recover Pixel Launcher ANR: {error}", flush=True)
        return False


def launch(package: str) -> None:
    output = adb("shell", "monkey", "-p", package, "-c",
                 "android.intent.category.LAUNCHER", "1", timeout=60).stdout
    (EVIDENCE / "launch-command.txt").write_bytes(output)
    print("Android monkey launcher:", output.decode(errors="replace")[-500:], flush=True)
    deadline = time.monotonic() + 110
    recovered = False
    while time.monotonic() < deadline:
        pid = adb("shell", "pidof", package, check=False).stdout.decode().strip()
        if pid:
            focus = current_focus()
            (EVIDENCE / "window-after-launch.txt").write_text(focus, encoding="utf-8")
            owner = focused_anr_owner(focus)
            if owner == package:
                raise AssertionError("Emulator reported a genuine Essentials Studio application ANR")
            if owner == "com.google.android.apps.nexuslauncher" and not recovered:
                recovered = recover_pixel_launcher_anr()
                if recovered:
                    continue
            if owner and owner != package:
                # An unrelated Android process can ANR under first-boot load,
                # but is not proof of editor failure or successful editor UI.
                print(f"Unrelated Android ANR: {owner}; awaiting app accessibility.", flush=True)
                time.sleep(3)
                continue
            print(f"Editor process started: PID={pid}; checking actual WebView UI.", flush=True)
            return
        time.sleep(2)
    raise AssertionError("Editor did not reach a usable Android foreground after launch")



def owned_labels(nodes: list[dict[str, str]], package: str) -> list[str]:
    """Use only visible app-owned accessibility text, never unrelated Android UI."""
    return [label(node) for node in nodes if node.get("package") == package and label(node)]


def imported_project_tree_ready(nodes: list[dict[str, str]], package: str) -> bool:
    """Require real app-owned imported project identity and map, not a toast."""
    labels = owned_labels(nodes, package)
    return (any("Synthetic RMXP" in item for item in labels)
            and any("Synthetic Map" in item for item in labels))


def has_unsaved_map(nodes: list[dict[str, str]], package: str) -> bool:
    return any(re.search(r"\b[1-9]\d* unsaved\b", text, re.IGNORECASE)
               for text in owned_labels(nodes, package))


def map_canvas_tap_points(
    nodes: list[dict[str, str]], package: str, physical_density: int,
) -> list[tuple[int, int]]:
    """Tap actual source tiles, not arbitrary fractions of the entire canvas.

    The rights-cleared synthetic map is only 2x2 tiles; its entire rendered
    surface occupies the upper-left ~176x176 physical pixels on the API35
    Pixel AVD, despite a 1080x1411 physical-pixel canvas. Prior taps all
    landed outside the map. Derive the tile centres using the live Android
    density, XP's 32 CSS-pixel tile geometry, and the UI's map dimensions.
    Never hardcode an emulator resolution or claim a tap hit a real tile
    without the app's subsequent dirty-state confirmation.
    """
    if not isinstance(physical_density, int) or not 120 <= physical_density <= 1000:
        raise AssertionError(f"Invalid Android screen density: {physical_density!r}")
    bounds: list[tuple[int, int, int, int]] = []
    for node in nodes:
        if (node.get("package") != package or node.get("enabled") == "false"
                or "Map tile editing canvas" not in label(node)):
            continue
        match = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]",
                             node.get("bounds", ""))
        if match:
            x1, y1, x2, y2 = map(int, match.groups())
            if x2 - x1 >= 96 and y2 - y1 >= 96:
                bounds.append((x1, y1, x2, y2))
    if len(bounds) != 1:
        raise AssertionError(f"Expected one accessible app-owned map canvas; found {bounds!r}")

    dimensions = []
    for text in owned_labels(nodes, package):
        match = re.search(r"Map\s*\[\d+\]\s*(\d+)x(\d+)", text)
        if match:
            dimensions.append(tuple(map(int, match.groups())))
    if len(dimensions) != 1 or not (1 <= dimensions[0][0] <= 999
                                    and 1 <= dimensions[0][1] <= 999):
        raise AssertionError(f"Could not identify one map size in app-owned UI: {dimensions!r}")

    width, height = dimensions[0]
    x1, y1, x2, y2 = bounds[0]
    tile_px = 32.0 * physical_density / 160.0  # CSS dp to actual screen pixels
    # Start with the lower right tile to avoid the player/start marker often
    # covering (0,0), then sample other genuine map cells if needed.
    locations = [(width-1, height-1), (width-1, 0), (0, height-1), (0, 0)]
    points: list[tuple[int, int]] = []
    for tile_x, tile_y in dict.fromkeys(locations):
        px = x1 + round((tile_x + 0.5) * tile_px)
        py = y1 + round((tile_y + 0.5) * tile_px)
        if x1 < px < x2 and y1 < py < y2:
            points.append((px, py))
    if not points:
        raise AssertionError("No visible RMXP tile centre fits in the native canvas")
    return points


def device_screen_density() -> int:
    output = adb("shell", "wm", "density", timeout=25).stdout.decode(errors="replace")
    match = re.findall(r"(?:Physical|Override) density:\s*(\d+)", output)
    if not match:
        raise AssertionError(f"Android did not report display density: {output[:120]!r}")
    return int(match[-1])



def private_imported_map_path(find_output: str) -> str:
    """Accept only a single app-private imported synthetic RMXP map file."""
    paths = [item.strip() for item in find_output.splitlines() if item.strip()]
    matches = []
    for value in paths:
        components = Path(value).parts
        if not value.startswith("./") or len(components) < 4:
            continue
        if components[-2:] != ("Data", "Map001.rxdata"):
            continue
        for index, component in enumerate(components[:-1]):
            if (component == "projects" and index + 1 < len(components)
                    and components[index + 1].startswith("import-")):
                matches.append(value)
                break
    if len(paths) != 1 or len(matches) != 1:
        raise AssertionError(
            f"Expected one app-private imported Map001.rxdata, found {len(paths)} path(s)"
        )
    return matches[0]


def private_imported_map_sha256(package: str) -> str:
    """Independent native Flash/data persistence witness through debug run-as.

    Reads only the rights-cleared Map001.rxdata from the running synthetic
    project, not the app UI or the original ZIP. Never uploads its bytes.
    """
    listing = adb("shell", "run-as", package, "find", ".", "-type", "f",
                  "-name", "Map001.rxdata", timeout=40).stdout.decode(errors="replace")
    path = private_imported_map_path(listing)
    payload = adb("exec-out", "run-as", package, "cat", path, timeout=40).stdout
    if not payload or len(payload) > 4 * 1024 * 1024:
        raise AssertionError("Imported Map001.rxdata readback was empty or oversized")
    return hashlib.sha256(payload).hexdigest()



def clickable_imported_map(nodes: list[dict[str, str]], package: str,
                           name: str) -> tuple[int, int]:
    """Resolve exactly one actionable app-owned map entry, never static labels."""
    candidates = [node for node in nodes
                  if node.get("package") == package
                  and name in label(node)
                  and node.get("clickable") == "true"
                  # Each entry also holds a button that opens its menu.
                  and not label(node).startswith("Map actions for")
                  and locate([node], name)]
    if len(candidates) != 1:
        matches = [(n.get("class"), n.get("clickable"), label(n))
                   for n in nodes if name in label(n)]
        raise AssertionError(f"Expected one clickable imported map tree entry, found "
                             f"{len(candidates)}; matching nodes={matches!r}")
    point = locate(candidates, name)
    assert point is not None
    return point


def open_map_tools(name: str, timeout: int = 35) -> list[dict[str, str]]:
    """Expand canvas-first contextual tools through actual Android accessibility.

    Each command closes the disclosure; tests must reopen it before the next
    command instead of assuming a permanently expanded desktop toolbar.
    """
    nodes = ui_nodes(name + "-initial")
    if action(nodes, "Enable map editing") or action(nodes, "Switch map to view mode"):
        return nodes
    deadline = time.monotonic() + timeout
    attempts = 0
    attempt_log: list[dict[str, object]] = []
    last_labels: list[str] = []
    while time.monotonic() < deadline:
        # Android WebView accessibility can publish the previous frame after
        # navigation or disclosure. Re-read the *current* hierarchy rather than
        # tapping a coordinate captured before the map workspace settled.
        current = ui_nodes(name + "-disclosure")
        if action(current, "Enable map editing") or action(current, "Switch map to view mode"):
            return current
        # A leftover operation banner (for example "Project ZIP import cancelled")
        # sits over the top of the map toolbar and can take the touch meant for
        # the disclosure toggle. Dismiss it first, and log that it was present.
        dismiss = action(current, "Dismiss operation message")
        if dismiss:
            attempt_log.append({"dismissed_operation_banner": dismiss})
            tap(dismiss)
            time.sleep(1)
            continue
        last_labels = [label(node) for node in current if label(node)]
        toggle = action(current, "Show map tools")
        if toggle and attempts < 3:
            toggle_nodes = [n for n in current if "Show map tools" in label(n)]
            attempt_log.append({
                "tap": toggle,
                "bounds": [n.get("bounds") for n in toggle_nodes],
                "enabled": [n.get("enabled") for n in toggle_nodes],
                "clickable": [n.get("clickable") for n in toggle_nodes],
                "selected": [n.get("selected") for n in toggle_nodes],
                "class": [n.get("class") for n in toggle_nodes],
                "already_editable": bool(action(current, "Switch map to view mode")),
                "paint_workflow_visible": any("Mobile paint workflow" in label(n) for n in current),
            })
            # Earlier runs tapped only the centre (y=50) and never opened the
            # group. Vary the point inside the button across attempts, away from
            # the top edge where the status bar can take the touch, and log it.
            points = toggle_points(toggle_nodes, toggle)
            point = points[attempts % len(points)]
            attempt_log[-1]["tap_point"] = point
            tap(point, hold_ms=120)
            attempts += 1
            # Read the toolbar state shortly after the tap, so a group that opens
            # and closes again is distinguishable from one that never opens.
            time.sleep(0.5)
            quick = ui_nodes(name + f"-after-tap-{attempts}")
            attempt_log[-1]["state_0_5s"] = [label(n) for n in quick if label(n).startswith("Toolbar state")]
            time.sleep(1.5)
            continue
        if action(current, "Hide map tools"):
            # The disclosure is already open: do not toggle it shut.
            time.sleep(2)
            continue
        time.sleep(2)
    raise AssertionError(
        f"Map contextual tools did not expand to an accessible editing state "
        f"after {attempts} disclosure attempts; attempts={attempt_log!r}; "
        f"visible labels={last_labels!r}")

def native_map_edit_and_save(package: str) -> dict[str, object]:
    """Paint one actual synthetic map tile through Android touch then Save All.

    This checks UI mutation and Save All acknowledgement, NOT yet the bytes in
    a SAF-exported ZIP. The receipt explicitly keeps export/reimport unverified.
    """
    original = open_map_tools("native-edit-before", timeout=30)
    if has_unsaved_map(original, package):
        raise AssertionError("Synthetic map was already dirty before native edit")
    before_map_sha256 = private_imported_map_sha256(package)
    tap_button(original, "Enable map editing")
    enabled = open_map_tools("native-edit-enabled", timeout=30)
    tap_button(enabled, "Open tile palette")
    # The palette keeps its arrow controls collapsed by default on phones.
    palette = wait_ui("Tile ID and arrow controls", "native-edit-tile-palette", timeout=35)
    if not action(palette, "Tile right"):
        tap_button(palette, "Tile ID and arrow controls")
    palette = wait_ui("Tile right", "native-edit-tile-picker", timeout=35)
    # Select a regular source tile different from the default; no hand-written
    # map mutation or private file edit bypasses the app's actual React UI.
    tap_button(palette, "Tile right")
    palette = wait_ui("Tile down", "native-edit-tile-selected", timeout=25)
    tap_button(palette, "Tile down")
    current = open_map_tools("native-edit-close-palette", timeout=25)
    tap_button(current, "Hide tile palette")
    canvas = wait_ui("Map tile editing canvas", "native-edit-canvas", timeout=35)
    density = device_screen_density()
    points = map_canvas_tap_points(canvas, package, density)
    (EVIDENCE / "native-map-tap-targets.json").write_text(
        json.dumps({"density": density, "tile_center_points": points}, indent=2) + "\n")
    screenshot("native-map-before-edit")

    painted = False
    for index, point in enumerate(points):
        tap(point)
        for attempt in range(4):
            current = ui_nodes(f"native-edit-after-tap-{index}-{attempt}")
            if has_unsaved_map(current, package):
                painted = True
                break
            time.sleep(1)
        if painted:
            break
    if not painted:
        screenshot("native-map-no-edit")
        raise AssertionError("Touching the actual map canvas did not mark the project dirty")
    screenshot("native-map-dirty")
    current = ui_nodes("native-map-before-save")
    if not has_unsaved_map(current, package):
        raise AssertionError("Dirty marker disappeared before Save All")
    tap_button(current, "Save all changes")

    saved = False
    for attempt in range(20):
        nodes = ui_nodes(f"native-map-save-result-{attempt}")
        texts = owned_labels(nodes, package)
        if any("Save all failed" in value for value in texts):
            raise AssertionError(f"Native Save All failed: {texts[-12:]!r}")
        if (not has_unsaved_map(nodes, package)
                and any("All registered editor changes were saved" in value
                        for value in texts)):
            saved = True
            break
        time.sleep(2)
    if not saved:
        screenshot("native-map-save-unconfirmed")
        raise AssertionError("Save All lacked a verified changed-project success receipt")
    screenshot("native-map-saved")
    after_map_sha256 = private_imported_map_sha256(package)
    (EVIDENCE / "native-map-private-file-hashes.json").write_text(
        json.dumps({"before": before_map_sha256, "after": after_map_sha256},
                   indent=2) + "\n", encoding="utf-8"
    )
    if before_map_sha256 == after_map_sha256:
        raise AssertionError("Save All reported success but private Map001.rxdata bytes did not change")

    # Reopen via the real mobile map tree; never assume a status badge alone
    # establishes that the editor remained reachable after save.
    current = open_map_tools("native-map-before-reopen", timeout=35)
    tap_button(current, "Choose another map")
    project_nodes = wait_ui("Synthetic Map", "native-map-reopen-list", timeout=40)
    position = locate(project_nodes, "Synthetic Map")
    if not position:
        raise AssertionError("Saved synthetic map was absent from the map list")
    tap(position)
    reopened = wait_ui("Map tile editing canvas", "native-map-reopened", timeout=35)
    if has_unsaved_map(reopened, package):
        raise AssertionError("Reopened map is unexpectedly dirty")
    screenshot("native-map-reopened")
    reopened_map_sha256 = private_imported_map_sha256(package)
    if reopened_map_sha256 != after_map_sha256:
        raise AssertionError("Map001.rxdata changed after reopening the saved map")
    return {
        "map_before_sha256": before_map_sha256,
        "map_after_sha256": after_map_sha256,
        "verified": [
            "real Android touch enabled map editing",
            "real Android UI selected a different tileset tile",
            "touching source map canvas produced an unsaved editor mutation",
            "Save All acknowledged an actual pending edit and cleared dirty state",
            "saved map reopened through Android mobile navigation",
            "independent app-private Map001.rxdata hash changed after native Save All",
            "saved Map001.rxdata hash remained stable on map reopen",
        ],
        "not_verified": [
            "semantic Marshal tile-value comparison with the original ZIP",
            "native SAF ZIP export and reimport",
        ],
    }


def synthetic_project_ui(package: str, source: Path) -> dict[str, object]:
    """Exercise actual Android ZIP selection and editor workspace in BOTH modes."""
    expected_sha = "60c78b3171a0b4fc1dc96260cd8d8240374dc214dd282779f8ff49ade2c000bb"
    if not source.is_file():
        raise AssertionError("Rights-cleared project fixture was not produced by CI")
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    if digest != expected_sha:
        raise AssertionError(f"Synthetic project ZIP SHA mismatch: {digest}")
    remote = "/sdcard/Download/EssentialsSynthetic.zip"
    adb("push", str(source), remote, timeout=90)
    actual_sha = adb("shell", "sha256sum", remote).stdout.decode().split()[0]
    if actual_sha != digest:
        raise AssertionError("Android ZIP transfer modified synthetic fixture bytes")
    # ADB-created files may require media indexing before appearing in Recents.
    adb("shell", "am", "broadcast", "-a", "android.intent.action.MEDIA_SCANNER_SCAN_FILE",
        "-d", f"file://{remote}", timeout=20, check=False)

    nodes = wait_ui("Import Essentials Project ZIP", "synthetic-import-entry")
    tap_button(nodes, "Choose Essentials Project ZIP")
    deadline = time.monotonic() + 45
    picker_nodes: list[dict[str, str]] = []
    while time.monotonic() < deadline:
        picker_nodes = ui_nodes("synthetic-picker-entry")
        if any("documentsui" in node.get("package", "").casefold() for node in picker_nodes):
            break
        time.sleep(2)
    else:
        raise AssertionError("Primary ZIP File input did not open Android DocumentsUI")
    screenshot("synthetic-picker-entry")

    helper_path = Path(__file__).with_name("android-emulator-import-smoke.py")
    spec = importlib.util.spec_from_file_location("native_picker_helpers", helper_path)
    assert spec and spec.loader
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)

    # Prefer the exact DocumentsUI item and its clickable card, not an
    # unrelated text matching part of the filename or an arbitrary coordinate.
    selected = False
    for attempt in range(8):
        picker_nodes = ui_nodes(f"synthetic-picker-target-{attempt}")
        if not any("documentsui" in node.get("package", "").casefold()
                   for node in picker_nodes):
            break
        xml = (EVIDENCE / f"synthetic-picker-target-{attempt}.xml").read_text()
        card = helper.picker_file_card(xml, "EssentialsSynthetic.zip")
        if card:
            tap(card)
            time.sleep(4)
            selected = True
            continue
        list_toggle = helper.picker_list_view_control(picker_nodes)
        if list_toggle:
            tap(list_toggle)
            time.sleep(2)
            continue
        # Some document providers open in Recent, others in Downloads.
        folder = helper.picker_folder_row(xml, "Downloads") or helper.picker_folder_row(xml, "Download")
        if folder:
            tap(folder)
            time.sleep(2)
            continue
        download = locate(picker_nodes, "Downloads")
        if download:
            tap(download)
            time.sleep(2)
            continue
        roots = locate(picker_nodes, "Show roots") or locate(picker_nodes, "Browse")
        if roots:
            tap(roots)
            time.sleep(2)
            continue
        raise AssertionError("Cannot locate synthetic ZIP or Downloads in DocumentsUI: " +
                             repr([label(n) for n in picker_nodes if label(n)][-16:]))

    if not selected:
        raise AssertionError("DocumentsUI never selected the synthetic ZIP")
    # The portrait project overview now renders the real map tree rather than
    # the former summary phrase "maps available". Require app-owned project
    # identity AND its concrete imported map; a stale toast is not acceptance.
    project_nodes = wait_ui("Synthetic Map", "synthetic-project-loaded", timeout=100)
    if not imported_project_tree_ready(project_nodes, package):
        raise AssertionError("Imported project identity and map tree were not both rendered by the Android app")

    portrait = screenshot("portrait-project-overview")
    if portrait[0] >= portrait[1]:
        raise AssertionError(f"Project overview is not portrait: {portrait}")
    assert_visible_controls(project_nodes, ("Save all changes", "Export project ZIP",
                             "Projects", "Maps", "Sprites", "Settings"), portrait)

    # Select the actual rights-cleared map in the tree; inspect canvas and
    # palette on the full Android WebView before any UI state is reported passed.
    # The map name may appear in a static project heading as well as the
    # actionable tree entry. Never tap the first matching text node blindly.
    tap(clickable_imported_map(project_nodes, package, "Synthetic Map"))
    # Prove the canvas was actually opened before testing its contextual tools.
    # A project overview also contains Save/Export and can otherwise masquerade
    # as a map editor in a permissive accessibility smoke test.
    map_canvas = wait_ui("Map tile editing canvas", "portrait-map-canvas", timeout=70)
    if not any(n.get("package") == package and "Map tile editing canvas" in label(n)
               for n in map_canvas):
        raise AssertionError("Imported map canvas was not owned by the editor app")
    # A map canvas may remain mounted behind the Projects workspace. Explicitly
    # activate Maps through the real bottom navigation before inspecting tools;
    # canvas presence alone is not proof that its toolbar is the visible view.
    visible = ui_nodes("portrait-map-workspace-before")
    if not action(visible, "Show map tools") and not action(visible, "Hide map tools"):
        maps_tab = next((node for node in visible
                         if node.get("package") == package
                         and label(node).strip() == "Maps"
                         and node.get("class", "").endswith("Button")
                         and node.get("enabled") != "false"
                         and locate([node], "Maps")), None)
        if maps_tab is None:
            raise AssertionError("Imported canvas exists but Maps workspace navigation is unavailable")
        tap(locate([maps_tab], "Maps"))
    map_nodes = open_map_tools("portrait-map-editor", timeout=35)
    portrait_map = screenshot("portrait-map-editor")
    assert_visible_controls(map_nodes, ("Save all changes", "Export project ZIP",
                            "Choose another map", "Enable map editing", "Open tile palette"),
                            portrait_map)
    tap_button(map_nodes, "Open tile palette")
    tiles_nodes = open_map_tools("portrait-map-tiles", timeout=35)
    screenshot("portrait-map-tiles")
    tap_button(tiles_nodes, "Hide tile palette")

    # Rotate WHILE THE MAP is open, not merely on the start screen.
    landscape_nodes, landscape = rotate(True, "landscape-map-editor", "Show map tools")
    landscape_nodes = open_map_tools("landscape-map-tools")
    assert_visible_controls(landscape_nodes, ("Save all changes", "Export project ZIP",
                            "Choose another map", "Enable map editing", "Open tile palette"),
                            landscape)
    screenshot("landscape-map-editor")
    tap_button(landscape_nodes, "Open tile palette")
    landscape_tiles = open_map_tools("landscape-map-tiles", timeout=35)
    screenshot("landscape-map-tiles")
    tap_button(landscape_tiles, "Hide tile palette")

    # The landscape screen must keep mobile navigation and the existing
    # desktop-backed database, scripts and PBS entrypoints usable.
    current = wait_ui("Settings", "landscape-nav", timeout=20)
    tap_button(current, "Settings")
    settings = wait_ui("Project save and export", "landscape-settings", timeout=35)
    assert_visible_controls(settings, ("Save all changes", "Export project ZIP",
                            "Database", "Ruby Scripts", "PBS Data", "Sprite Editor"),
                            screenshot("landscape-settings"))
    portrait_settings, ps = rotate(False, "portrait-settings", "Project save and export")
    assert_visible_controls(portrait_settings, ("Save all changes", "Export project ZIP",
                            "Database", "Ruby Scripts", "PBS Data", "Sprite Editor"), ps)
    assert_visible_controls(portrait_settings, ("Projects", "Maps", "Sprites", "Settings"), ps)
    tap_button(portrait_settings, "Maps")
    # The mobile router may show the project map list after switching away
    # from the map workspace. This is allowed only if the saved map can be
    # explicitly reopened through its real hierarchy row, with no new import.
    navigation_mode = "retained-map"
    current = ui_nodes("portrait-map-return-start")
    if not locate(current, "Show map tools"):
        map_item = locate(current, "Synthetic Map")
        if map_item is None:
            current = wait_ui("Synthetic Map", "portrait-map-return-list", timeout=25)
            map_item = locate(current, "Synthetic Map")
        if map_item is None:
            raise AssertionError("Neither map canvas nor synthetic map entry is accessible after rotation")
        tap(map_item)
        navigation_mode = "map-list-reselected"
    back_map = open_map_tools("portrait-map-return", timeout=40)
    assert_visible_controls(back_map, ("Save all changes", "Export project ZIP",
                            "Enable map editing", "Open tile palette"),
                            screenshot("portrait-map-return"))
    native_edit = native_map_edit_and_save(package)
    return {
        "fixture_sha256": digest,
        "portrait_map_return_mode": navigation_mode,
        "native_map_edit": native_edit,
        "ui_checks": [
            "real synthetic RMXP ZIP selected with Android DocumentsUI",
            "project opened from original source ZIP", "portrait map canvas and tile drawer",
            "landscape map canvas and tile drawer", "landscape project data editor actions",
            "portrait project data editor actions", "map and toolbar survive rotation",
        ],
    }


def main() -> None:
    if not APK or not APK.is_file():
        raise RuntimeError("Pass the compiled x86_64 debug APK path")
    apk = APK.read_bytes()
    digest = hashlib.sha256(apk).hexdigest()
    aapt = sorted(Path(os.environ["ANDROID_HOME"]).glob("build-tools/*/aapt"))
    if not aapt:
        raise RuntimeError("Missing Android aapt build-tools")
    result = subprocess.run([str(aapt[-1]), "dump", "badging", str(APK)],
                            capture_output=True, text=True, check=True)
    matched = re.search(r"package: name='([^']+)'", result.stdout)
    if not matched:
        raise AssertionError("Built APK has no package ID")
    package = matched.group(1)

    abi = adb("shell", "getprop", "ro.product.cpu.abi").stdout.decode().strip()
    api = adb("shell", "getprop", "ro.build.version.sdk").stdout.decode().strip()
    if abi != "x86_64" or api != "35":
        raise AssertionError(f"Unexpected emulator device: ABI={abi}, API={api}")
    install = adb("install", "--no-streaming", "-r", str(APK), timeout=180)
    (EVIDENCE / "install.txt").write_bytes(install.stdout + install.stderr)
    if b"Success" not in install.stdout:
        raise AssertionError("ADB install did not confirm Success")
    package_path = adb("shell", "pm", "path", package).stdout.decode().strip()
    if not package_path.startswith("package:"):
        raise AssertionError("Package not registered after ADB install")

    launch(package)
    nodes = wait_ui("Import Essentials Project ZIP", "portrait-welcome")
    if not any(item.get("package", "") == package for item in nodes):
        raise AssertionError("Welcome control is not owned by the installed editor package")
    native_picker_label = "Use native Android document picker"
    assert_visible_controls(nodes, ("Choose Essentials Project ZIP", native_picker_label),
                            screenshot("portrait-welcome"))

    # The first orientation proof happens before fixture import. This
    # guarantees landscape evidence even if DocumentsUI import later fails.
    nodes, landscape_welcome = rotate(True, "landscape-welcome", "Import Essentials Project ZIP")
    assert_visible_controls(nodes, ("Choose Essentials Project ZIP", native_picker_label),
                            landscape_welcome)
    nodes, portrait_welcome = rotate(False, "portrait-welcome-return", "Import Essentials Project ZIP")
    assert_visible_controls(nodes, ("Choose Essentials Project ZIP", native_picker_label),
                            portrait_welcome)

    tap_button(nodes, native_picker_label)
    # The system document picker can appear under several Android package names.
    deadline = time.monotonic() + 60
    picker_found = False
    while time.monotonic() < deadline:
        nodes = ui_nodes("android-document-picker")
        if any("documentsui" in item.get("package", "").casefold() for item in nodes):
            picker_found = True
            break
        time.sleep(2)
    if not picker_found:
        raise AssertionError("Native Android DocumentsUI did not open")
    screenshot("native-document-picker")
    adb("shell", "input", "keyevent", "4")
    wait_ui("Import Essentials Project ZIP", "picker-return")

    nodes, portrait_size = rotate(False, "portrait-picker-return", "Import Essentials Project ZIP")
    assert_visible_controls(nodes, ("Choose Essentials Project ZIP", native_picker_label),
                            portrait_size)

    if len(sys.argv) < 3:
        raise AssertionError("Pass the rights-cleared synthetic RMXP fixture as the second argument")
    project_result = synthetic_project_ui(package, Path(sys.argv[2]))
    if not adb("shell", "pidof", package, check=False).stdout.strip():
        raise AssertionError("Application process exited during navigation")

    log = adb("logcat", "-d", "-v", "threadtime", timeout=60).stdout.decode(errors="replace")
    (EVIDENCE / "logcat.txt").write_text(log, encoding="utf-8")
    if any(f"ANR in {package}" in line for line in log.splitlines()):
        raise AssertionError("Android reported an editor ANR")
    if any("FATAL EXCEPTION" in line and package in "\n".join(log.splitlines()[i:i+15])
           for i, line in enumerate(log.splitlines())):
        raise AssertionError("Android reported a fatal exception in the editor")
    receipt = {
        "source_sha": os.environ.get("GITHUB_SHA", "unknown"),
        "test": "real Android x86_64 API35 native UI smoke",
        "package": package,
        "apk_sha256": digest,
        "emulator_api": int(api),
        "emulator_abi": abi,
        "checks": ["APK installed", "app-owned foreground WebView UI",
                   "portrait welcome accessibility", "landscape welcome accessibility",
                   "native SAF picker opened", "picker cancellation",
                   "synthetic Essentials ZIP imported through actual file picker",
                   "portrait and landscape map/tile UI", "portrait and landscape project editors",
                   "orientation roundtrip", "no detected editor ANR/crash"],
        "project_ui": project_result,
        "not_verified": ["ARM64 runtime", "physical Android",
                         "event/sprite content modification", "semantic Marshal map-value comparison",
                         "SAF ZIP export/reimport", "RPG Maker XP desktop", "JoiPlay"],
    }
    (EVIDENCE / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt, indent=2), flush=True)


if __name__ == "__main__":
    try:
        main()
    finally:
        try:
            (EVIDENCE / "final-logcat.txt").write_bytes(
                adb("logcat", "-d", "-v", "threadtime", timeout=45, check=False).stdout
            )
        except Exception:
            pass
        try:
            screenshot("final-screen")
        except Exception:
            pass
        # On failure, surface useful bounded diagnostics in CI in addition
        # to the full retained logcat and screenshot artifact. Never mistake
        # a Java/WebView crash for a UI selector timing issue.
        if sys.exc_info()[0] is not None:
            try:
                print("Android launcher output:", (EVIDENCE / "launch-command.txt").read_text(errors="replace")[-600:])
            except OSError:
                pass
            try:
                focus = adb("shell", "dumpsys", "activity", "activities", timeout=25,
                            check=False).stdout.decode(errors="replace")
                print("Android activities:", "\\n".join(
                    line for line in focus.splitlines()
                    if "Resumed" in line or "mFocused" in line or "essentials" in line.lower()
                )[-1500:], flush=True)
            except Exception as exc:
                print("Could not inspect resumed activity:", exc, flush=True)
