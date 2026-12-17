#!/usr/bin/env python3
"""Installs the Live2D runtime and models into public/live2d (git-ignored).

The model files may not be committed or re-uploaded (both models' terms), so every
machine that serves the app builds this folder itself from the official sources:

  python3 scripts/setup-live2d.py                      # runtime + DeepSeek-chan
  python3 scripts/setup-live2d.py --miku ~/Downloads/New1007-RetrynowMiku.zip

- Runtime: pixi.js 6.5.10, pixi-live2d-display 0.4 (patched) and Live2D Cubism Core,
  taken from the deepseek-harness-kr npm package (checked against its npm integrity hash),
  plus this project's patch (one shader set per WebGL context).
- DeepSeek-chan (大肥鱼): https://github.com/YJackie-Li/DeepSeek-chan (pinned commit).
- RetrynowMiku: only from the creators (https://ko-fi.com/rubybee or their Bilibili
  workshop); pass the downloaded zip with --miku.

Textures are downscaled (needs Pillow: `pip install pillow`) so phones can hold them.
"""

import argparse
import base64
import hashlib
import io
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "live2d"

HARNESS_URL = "https://registry.npmjs.org/deepseek-harness-kr/-/deepseek-harness-kr-1.0.4.tgz"
HARNESS_SHA512 = "/MzYezfKoxeDsXeMmOsNTSE3dgHGQYIeuSZutg70i3uMWGA3wr4u1owAmty/s7lIM/wF/xjx+W/rOoW/1kgqGA=="
VENDOR_FILES = ["pixi.min.js", "cubism4.patched.js", "live2dcubismcore.min.js"]

DAFEIYU_REPO = "https://github.com/YJackie-Li/DeepSeek-chan.git"
DAFEIYU_COMMIT = "824e03aa38c18c9eb2a9ee1344e3c8bed6671b1f"


def log(msg: str) -> None:
    print(f"[live2d] {msg}", flush=True)


def patch_renderer(path: Path) -> None:
    """Gives every WebGL context its own Cubism shader set.

    The renderer keeps shaders in one page-wide singleton; with two avatars (two
    canvases) the second one recompiles them for its context and the first goes blank.
    """
    s = path.read_text(encoding="utf-8")
    if "static forGl(gl)" in s:
        return
    head = "  class CubismShader_WebGL {\n    static getInstance() {"
    use = "CubismShader_WebGL.getInstance().setupShaderProgram(this, "
    reset = "      CubismShader_WebGL.getInstance()._shaderSets = [];"
    for needle in (head, use, reset):
        if s.count(needle) != 1:
            sys.exit(f"renderer patch: unexpected source near {needle[:40]!r}")
    s = s.replace(
        head,
        "  class CubismShader_WebGL {\n"
        "    // LOCAL PATCH (avatar-blind-date): one shader set per WebGL context, so several\n"
        "    // Live2D canvases on one page do not steal each other's compiled shaders.\n"
        "    static forGl(gl) {\n"
        "      let map = CubismShader_WebGL._byGl || (CubismShader_WebGL._byGl = new WeakMap());\n"
        "      let inst = map.get(gl);\n"
        "      if (!inst) {\n"
        "        inst = new CubismShader_WebGL();\n"
        "        inst.gl = gl;\n"
        "        map.set(gl, inst);\n"
        "      }\n"
        "      return inst;\n"
        "    }\n"
        "    static getInstance() {",
    )
    s = s.replace(use, "CubismShader_WebGL.forGl(this.gl).setupShaderProgram(this, ")
    s = s.replace(reset, "      CubismShader_WebGL.forGl(gl)._shaderSets = [];")
    path.write_text(s, encoding="utf-8")


def install_runtime() -> None:
    log("downloading runtime (deepseek-harness-kr 1.0.4)")
    data = urllib.request.urlopen(HARNESS_URL, timeout=120).read()
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode()
    if digest != HARNESS_SHA512:
        sys.exit("runtime download does not match the npm integrity hash; stopping")
    vendor = OUT / "vendor"
    vendor.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        for name in VENDOR_FILES:
            member = tar.getmember(f"package/assets/vendor/{name}")
            src = tar.extractfile(member)
            assert src is not None
            (vendor / name).write_bytes(src.read())
    patch_renderer(vendor / "cubism4.patched.js")


def resize_textures(folder: Path, factor: int) -> None:
    try:
        from PIL import Image
    except ImportError:
        log("Pillow missing: textures kept at full size (pip install pillow to shrink them)")
        return
    for png in sorted(folder.glob("*.png")):
        with Image.open(png) as im:
            w, h = im.size
            small = im.resize((max(1, w // factor), max(1, h // factor)), Image.LANCZOS)
        small.save(png, optimize=True)


def write_model3(dest: Path, textures: int, motion: bool, blink_ids: list[str]) -> None:
    refs: dict = {
        "Moc": "model.moc3",
        "Textures": [f"tex/texture_{i:02d}.png" for i in range(textures)],
        "Physics": "physics3.json",
        "DisplayInfo": "cdi3.json",
    }
    if motion:
        refs["Motions"] = {
            "Idle": [{"File": "idle.motion3.json", "FadeInTime": 0.5, "FadeOutTime": 0.5}]
        }
    model = {
        "Version": 3,
        "FileReferences": refs,
        "Groups": [
            {"Target": "Parameter", "Name": "EyeBlink", "Ids": blink_ids},
            {"Target": "Parameter", "Name": "LipSync", "Ids": []},
        ],
    }
    (dest / "model.model3.json").write_text(json.dumps(model, indent=1), encoding="utf-8")


# The creators' VTube Studio hotkeys (expressions and pose animations), copied under
# ASCII names that src/lib/live2d-models.ts lists. Outfit and prop toggles are left out.
DAFEIYU_EXPRESSIONS = {
    "脸红": "blush",
    "爱心眼": "heart_eyes",
    "圈圈眼": "swirl_eyes",
    "＞＜": "xx_eyes",
    "屑屑眼": "smug_eyes",
    "流泪": "tears",
    "流冷汗": "sweat",
    "黑脸": "gloom",
    "兔牙": "fang",
    "加载": "loading",
    "黑框眼镜": "glasses",
    "单片眼镜": "monocle",
    "钢盆": "basin",
    "前倾": "lean",
}
DAFEIYU_MOTIONS = {
    "默认手切举手": "chest_on",
    "举手切默认手": "chest_off",
    "竖手指切出来动画": "finger_on",
    "竖手指切回默认": "finger_off",
    "狗尾草切换出来": "grass_on",
    "狗尾草切回默认手": "grass_off",
}
MIKU_EXPRESSIONS = {
    "Blush": "blush",
    "side Blush": "side_blush",
    "Crying": "crying",
    "Tears": "tears",
    "Dead Eyes": "dead_eyes",
    "Squinny Eyes": "squint_eyes",
    "Star": "star",
    "Fanged Smile": "fang",
    "Gloom": "gloom",
    "Sweat Drop": "sweat",
    "Wide Mouth": "wide_mouth",
    "Pink Paint": "pink_paint",
    "School Uniform": "uniform",
    "Uniform Magic Eyes": "magic_eyes",
    "Hand on Chest Pose": "hand_chest",
    "Open Arms": "open_arms",
    "Hold Staff2": "staff2",
    "Item Behind Back": "behind_back",
}


def install_dafeiyu() -> None:
    log("fetching DeepSeek-chan from the author's GitHub")
    with tempfile.TemporaryDirectory() as tmp:
        repo = Path(tmp) / "repo"
        subprocess.run(["git", "init", "-q", str(repo)], check=True)
        subprocess.run(["git", "-C", str(repo), "fetch", "-q", "--depth", "1", DAFEIYU_REPO, DAFEIYU_COMMIT], check=True)
        subprocess.run(["git", "-C", str(repo), "checkout", "-q", "FETCH_HEAD"], check=True)
        dest = OUT / "dafeiyu"
        shutil.rmtree(dest, ignore_errors=True)
        (dest / "tex").mkdir(parents=True)
        shutil.copy(repo / "大肥鱼.moc3", dest / "model.moc3")
        shutil.copy(repo / "大肥鱼.physics3.json", dest / "physics3.json")
        shutil.copy(repo / "大肥鱼.cdi3.json", dest / "cdi3.json")
        shutil.copy(repo / "Animation" / "IDLE.motion3.json", dest / "idle.motion3.json")
        shutil.copy(repo / "README.md", dest / "README-original.md")
        (dest / "exp").mkdir()
        for name, ident in DAFEIYU_EXPRESSIONS.items():
            shutil.copy(repo / "Exp3" / f"{name}.exp3.json", dest / "exp" / f"{ident}.exp3.json")
        (dest / "motion").mkdir()
        for name, ident in DAFEIYU_MOTIONS.items():
            shutil.copy(repo / "Animation" / f"{name}.motion3.json", dest / "motion" / f"{ident}.motion3.json")
        textures = sorted((repo / "大肥鱼.4096").glob("texture_*.png"))
        for i, png in enumerate(textures):
            shutil.copy(png, dest / "tex" / f"texture_{i:02d}.png")
    resize_textures(dest / "tex", 4)
    write_model3(dest, len(textures), True, ["ParamEyeROpen", "ParamEyeLOpen"])


def install_miku(zip_path: Path) -> None:
    log(f"installing RetrynowMiku from {zip_path}")
    dest = OUT / "miku"
    shutil.rmtree(dest, ignore_errors=True)
    (dest / "tex").mkdir(parents=True)
    with zipfile.ZipFile(zip_path) as z:
        names = z.namelist()

        def one(suffix: str) -> str:
            hits = [n for n in names if n.endswith(suffix)]
            if len(hits) != 1:
                sys.exit(f"{zip_path}: expected one {suffix}, found {len(hits)}")
            return hits[0]

        (dest / "model.moc3").write_bytes(z.read(one("RetrynowMiku.moc3")))
        (dest / "physics3.json").write_bytes(z.read(one("RetrynowMiku.physics3.json")))
        (dest / "cdi3.json").write_bytes(z.read(one("RetrynowMiku.cdi3.json")))
        (dest / "exp").mkdir()
        for name, ident in MIKU_EXPRESSIONS.items():
            (dest / "exp" / f"{ident}.exp3.json").write_bytes(z.read(one(f"/{name}.exp3.json")))
        terms = [n for n in names if n.endswith("English - Read Before Use.jpg")]
        if terms:
            (dest / "terms-of-use.jpg").write_bytes(z.read(terms[0]))
        textures = sorted(n for n in names if "RetrynowMiku.4096/texture_" in n and n.endswith(".png"))
        for i, name in enumerate(textures):
            (dest / "tex" / f"texture_{i:02d}.png").write_bytes(z.read(name))
    resize_textures(dest / "tex", 4)
    write_model3(dest, len(textures), False, ["ParamEyeLOpen", "ParamEyeROpen"])


README = """Live2D files for avatar-blind-date. Built by scripts/setup-live2d.py; never commit them.

vendor/live2dcubismcore.min.js — Live2D Cubism Core, Live2D Proprietary Software License.
vendor/pixi.min.js — pixi.js 6.5.10, MIT.
vendor/cubism4.patched.js — pixi-live2d-display 0.4 (MIT) with the deepseek-harness-kr patch
  (multiply/screen colours, 1024 clip masks, batched geometry upload) and this project's
  patch (one shader set per WebGL context).

dafeiyu/ — DeepSeek-chan (大肥鱼). 原画及拆分：神宫凉子, Live2D 建模：霓虹猫_NeonNeko.
  Free model, https://github.com/YJackie-Li/DeepSeek-chan (see README-original.md).
  Do not re-upload the model files.

miku/ — RetrynowMiku (Hatsune Miku "いますぐ輪廻" fan model). Art: Ruby_鸣哔うび, rigging: 慈善小霓.
  Unofficial fan work; personal, non-commercial use only; no re-uploading. Official sources:
  https://ko-fi.com/rubybee and the creators' Bilibili workshop. See miku/terms-of-use.jpg.

Textures are downscaled to a quarter for runtime only.
"""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--miku", type=Path, help="RetrynowMiku zip downloaded from the creators")
    parser.add_argument("--skip-dafeiyu", action="store_true")
    args = parser.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    install_runtime()
    if not args.skip_dafeiyu:
        install_dafeiyu()
    if args.miku:
        install_miku(args.miku.expanduser())
    else:
        log("no --miku zip given: the Miku character stays hidden in the app")
    (OUT / "README.md").write_text(README, encoding="utf-8")
    log(f"done: {OUT}")


if __name__ == "__main__":
    main()
