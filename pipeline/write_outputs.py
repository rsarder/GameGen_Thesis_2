"""
Helper functions for writing generated content to disk
====================================================

The multi‑agent LLM pipeline stores its intermediate and final results in
``session.state``.  After running the pipeline you often want to
persist the generated JavaScript modules and the validated pack JSON to
disk so that the game engine can load them.  This module provides a
simple helper to perform that post‑processing step.

Usage example::

    from google.adk.runtime import AgentRuntime
    from llm_pipeline.pipeline import create_pipeline
    from write_outputs import write_generated_files

    runtime = AgentRuntime()
    pipeline = create_pipeline(model="gpt-4", include_playtester=False)
    runtime.set_agent(pipeline)
    runtime.run(user_input="Generate a simple level with bounce pads")
    write_generated_files(runtime.session.state)

This will write any files defined in ``coder_json['files']`` under
``pipeline/generated/`` and save ``validated_pack_json`` as
``pipeline/generated/pack.runtime.json``.

If no ``coder_json`` or ``validated_pack_json`` are present in the
session state, the function does nothing.
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict


def _project_root() -> str:
    """Return the absolute path to the repository root (one level above this file)."""
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def write_generated_files(state: Dict[str, Any]) -> None:
    """Write generated modules and the pack JSON to disk.

    This helper inspects the ``coder_json`` and ``validated_pack_json`` entries
    of the provided ``state`` dictionary.  It writes each file listed in
    ``coder_json['files']`` into the ``pipeline/generated`` directory and
    serialises ``validated_pack_json`` into ``pipeline/generated/pack.runtime.json``.
    Missing keys are ignored.  Existing files are overwritten.

    :param state: A dictionary (usually ``session.state``) containing
        pipeline outputs.
    """
    project_root = _project_root()
    generated_dir = os.path.join(project_root, "pipeline", "generated")
    os.makedirs(generated_dir, exist_ok=True)

    coder_json = state.get("coder_json")
    if isinstance(coder_json, dict):
        files = coder_json.get("files", {})
        if isinstance(files, dict):
            for rel_path, content in files.items():
                # Normalize the relative path to avoid leading slashes
                normalised = rel_path.lstrip("/\\").replace("\\", "/")
                abs_path = os.path.join(generated_dir, normalised)
                os.makedirs(os.path.dirname(abs_path), exist_ok=True)
                with open(abs_path, "w", encoding="utf-8") as f:
                    f.write(content)

    validated_pack = state.get("validated_pack_json") or state.get("pack_json")
    if validated_pack:
        pack_path = os.path.join(generated_dir, "pack.runtime.json")
        with open(pack_path, "w", encoding="utf-8") as f:
            if isinstance(validated_pack, str):
                # Already serialised JSON string; write directly
                f.write(validated_pack)
            else:
                json.dump(validated_pack, f, ensure_ascii=False, indent=2)

__all__ = ["write_generated_files"]