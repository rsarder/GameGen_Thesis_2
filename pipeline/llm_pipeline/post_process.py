"""
Post‑processing helpers for writing generated outputs to disk.
============================================================

The multi‑agent pipeline stores generated code and pack definitions in
``session.state``.  After running the pipeline you often want to
persist this data so that the game engine can load it.  This module
provides a helper to perform that post‑processing step for Phase 0,
where procedural levels are not supported.

Example usage::

    from google.adk.runtime import AgentRuntime
    from llm_pipeline.pipeline import create_pipeline
    from llm_pipeline.post_process import write_generated_files

    runtime = AgentRuntime()
    pipeline = create_pipeline(model="gpt-4", include_playtester=False)
    runtime.set_agent(pipeline)
    runtime.run(user_input="Generate a simple level with bounce pads")
    write_generated_files(runtime.session.state)

This will write any files defined in ``coder_json['files']`` under
``pipeline/generated/`` and serialise ``validated_pack_json`` as
``pipeline/generated/pack.runtime.json``.

If no ``coder_json`` or ``validated_pack_json`` are present in the
session state, the function does nothing.
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict


def _project_root() -> str:
    """Return the absolute path to the repository root (two levels above this file)."""
    # ``__file__`` is ``.../llm_pipeline/post_process.py``; two dirs up is ``pipeline/pipeline``
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def write_generated_files(state: Dict[str, Any]) -> None:
    """Write generated modules and the pack JSON to disk.

    Inspect the ``coder_json`` and ``validated_pack_json`` entries of the
    provided ``state`` dictionary.  Write each file listed in
    ``coder_json['files']`` into the ``pipeline/generated`` directory and
    serialise ``validated_pack_json`` into ``pipeline/generated/pack.runtime.json``.
    Missing keys are ignored.  Existing files are overwritten.

    :param state: A dictionary (usually ``session.state``) containing pipeline outputs.
    """
    project_root = _project_root()
    generated_dir = os.path.join(project_root, "generated")
    os.makedirs(generated_dir, exist_ok=True)

    coder_json = state.get("coder_json")
    if isinstance(coder_json, dict):
        files = coder_json.get("files", {})
        if isinstance(files, dict):
            for rel_path, content in files.items():
                normalised = rel_path.lstrip("/\\").replace("\\", "/")
                abs_path = os.path.join(generated_dir, normalised)
                os.makedirs(os.path.dirname(abs_path), exist_ok=True)
                with open(abs_path, "w", encoding="utf-8") as f:
                    f.write(content)

    # Prefer validated pack JSON if available; fallback to pack_json
    pack_data = state.get("validated_pack_json") or state.get("pack_json")
    if pack_data:
        pack_path = os.path.join(generated_dir, "pack.runtime.json")
        with open(pack_path, "w", encoding="utf-8") as f:
            if isinstance(pack_data, str):
                f.write(pack_data)
            else:
                json.dump(pack_data, f, ensure_ascii=False, indent=2)


__all__ = ["write_generated_files"]