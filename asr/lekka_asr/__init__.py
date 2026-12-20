"""Opeska speech recognition: shop speech (Kannada, Hindi, English, mixed) to text."""

import os
import sys
from pathlib import Path

__version__ = "0.1.0"


def _add_cuda_dlls() -> None:
    """Let CTranslate2 find NVIDIA's cuBLAS/cuDNN installed with pip (nvidia-*-cu12).

    pip puts the DLLs in site-packages/nvidia/*/bin, where Windows doesn't look.
    Without them the GPU isn't used and the server runs on the CPU.
    """
    if sys.platform != "win32":
        return
    for base in map(Path, sys.path):
        root = base / "nvidia"
        if not root.is_dir():
            continue
        for bin_dir in root.glob("*/bin"):
            os.add_dll_directory(str(bin_dir))
            os.environ["PATH"] = f"{bin_dir}{os.pathsep}{os.environ.get('PATH', '')}"
        return


_add_cuda_dlls()
