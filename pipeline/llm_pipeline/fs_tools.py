"""
File system tools for the LLM pipeline.

This module defines a few simple functions that expose read/write access
to the project's file tree.  When passed to an LLM agent's ``tools``
list the Agent Development Kit will automatically wrap these functions
as ``FunctionTool`` instances.  Each function includes a clear
docstring and type annotations so that the ADK can generate an input
schema for the language model.

Functions in this module are deliberately constrained: they operate
relative to the repository root and will create parent directories on
write.  They return dictionaries rather than raw strings to provide
structured responses to the LLM.  These tools are intended for use
within the project and are not meant to access arbitrary parts of the
filesystem outside of the repository.

Example usage in an agent definition::

    from .fs_tools import list_dir, read_file, write_file
    coder = LlmAgent(
        name="Coder",
        model="gpt-5",
        instruction=CODER_PROMPT,
        output_key="coder_json",
        tools=[list_dir, read_file, write_file],
    )

Refer to ``docs/llm_pipeline.md`` for a description of how these tools
fit into the generation pipeline and how the Coder agent can call
them.
"""

from __future__ import annotations

import os
from typing import Dict, List, Optional


def _resolve_path(path: str) -> str:
    """Resolve a user‑provided relative path into an absolute path.

    The base directory for resolution is the root of the repository
    (the directory containing the ``pipeline`` package).  A leading
    slash is stripped to avoid treating the path as absolute.  The
    returned value is an absolute path safe for reading or writing.

    :param path: Relative file or directory path supplied by the LLM.
    :return: An absolute path within the repository.
    """
    # Normalize separators and strip any leading slash
    normalised = path.lstrip("/\\").replace("\\", "/")
    # Compute the base directory (repository root)
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    abs_path = os.path.abspath(os.path.join(base_dir, normalised))
    # Ensure the resolved path is within the repository
    if not abs_path.startswith(base_dir):
        raise ValueError("Path must reside within the project directory")
    return abs_path


def list_dir(path: str, recursive: bool = False) -> Dict[str, List[str]]:
    """List the contents of a directory within the project.

    This tool returns a dictionary with two keys: ``files`` and
    ``dirs``.  Each is a list of names (not absolute paths) contained
    within the specified directory.  When ``recursive`` is true the
    returned lists include all files and directories in the subtree
    relative to the provided path.  The path is resolved relative to
    the project root (the directory containing the ``pipeline`` package).

    Args:
        path (str): The directory to list, relative to the project root.
        recursive (bool, optional): Whether to traverse subdirectories.
            Defaults to False.

    Returns:
        Dict[str, List[str]]: A dictionary with ``files`` and ``dirs``.

    Raises:
        FileNotFoundError: If the path does not exist or is not a directory.
    """
    abs_path = _resolve_path(path)
    if not os.path.isdir(abs_path):
        raise FileNotFoundError(f"Directory not found: {path}")
    result = {"files": [], "dirs": []}
    if recursive:
        for root, dirs, files in os.walk(abs_path):
            # Compute relative prefix from the root of the provided directory
            rel_prefix = os.path.relpath(root, abs_path)
            for d in dirs:
                entry = os.path.join(rel_prefix, d) if rel_prefix != "." else d
                result["dirs"].append(entry)
            for f in files:
                entry = os.path.join(rel_prefix, f) if rel_prefix != "." else f
                result["files"].append(entry)
    else:
        result["dirs"].extend(sorted([d for d in os.listdir(abs_path) if os.path.isdir(os.path.join(abs_path, d))]))
        result["files"].extend(sorted([f for f in os.listdir(abs_path) if os.path.isfile(os.path.join(abs_path, f))]))
    return result


def read_file(path: str) -> Dict[str, str]:
    """Read the contents of a file relative to the project root.

    Args:
        path (str): The file path relative to the project root.  Use
            forward slashes even on Windows.

    Returns:
        Dict[str, str]: A dictionary with a single key ``content``
            containing the file contents as a UTF‑8 string.

    Raises:
        FileNotFoundError: If the file does not exist.
        IsADirectoryError: If the path refers to a directory.
    """
    abs_path = _resolve_path(path)
    if os.path.isdir(abs_path):
        raise IsADirectoryError(f"Cannot read a directory: {path}")
    with open(abs_path, "r", encoding="utf-8") as f:
        data = f.read()
    return {"content": data}


def write_file(path: str, content: str, append: bool = False) -> Dict[str, str]:
    """Write text content to a file within the project.

    This tool creates the file if it does not exist and will also
    create any parent directories needed.  By default it overwrites
    existing files; set ``append`` to True to append to the end of the
    file instead.

    Args:
        path (str): The file path relative to the project root.
        content (str): The text to write to the file.
        append (bool, optional): If True, append to the file instead
            of overwriting.  Defaults to False.

    Returns:
        Dict[str, str]: A dictionary with a ``status`` key indicating
            success.

    Raises:
        IsADirectoryError: If the resolved path refers to a directory.
    """
    abs_path = _resolve_path(path)
    # Ensure the parent directories exist
    os.makedirs(os.path.dirname(abs_path), exist_ok=True)
    if os.path.isdir(abs_path) and not append:
        raise IsADirectoryError(f"Cannot write to a directory: {path}")
    mode = "a" if append else "w"
    with open(abs_path, mode, encoding="utf-8") as f:
        f.write(content)
    return {"status": "success"}


__all__ = ["list_dir", "read_file", "write_file"]