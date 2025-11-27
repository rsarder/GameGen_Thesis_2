#!/usr/bin/env python
"""
CLI runner for the platformer pipeline.

Usage examples
--------------

# 1) Prompt directly on the command line
python -m pipeline.run_cli "a short forest platformer with double jump and coins"

# 2) Prompt from a file
python -m pipeline.run_cli --prompt-file prompts/example.txt

# 3) Explicit output directory
python -m pipeline.run_cli \
    "cyberpunk city rooftop chase platformer" \
    --out-dir generated/


This script:

1. Resolves the user prompt (CLI arg or --prompt-file).
2. Builds/run the LLM pipeline (Planner → LevelDesigner → PackAssembler → Coder → Validator).
3. Calls write_generated_files(session.state) to emit:
   - generated/pack.json
   - generated/code/*.js
   - generated/assets/*  (if any assets are in meta.assets)
"""

import argparse
import asyncio
import os
import sys
from pathlib import Path

# --- Imports into your existing pipeline ------------------------------------
# Adjust these imports if your package layout is slightly different.
try:
    from pipeline.llm_pipeline import pipeline as llm_pipeline
    from pipeline.llm_pipeline.post_process import write_generated_files
except ImportError:
    # Fallback if package name is just `llm_pipeline` inside this folder
    try:
        import llm_pipeline as llm_pipeline  # type: ignore
        from llm_pipeline.post_process import write_generated_files  # type: ignore
    except ImportError as e:
        print(
            "ERROR: Could not import your LLM pipeline.\n"
            "Make sure this script is inside your project and that the "
            "package is importable (e.g. `pip install -e .` or add repo root "
            "to PYTHONPATH).\n\n"
            f"Original error: {e}",
            file=sys.stderr,
        )
        sys.exit(1)


def read_prompt_from_file(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"Prompt file not found: {path}")
    return path.read_text(encoding="utf-8").strip()


def resolve_prompt(args: argparse.Namespace) -> str:
    """Decide where the prompt comes from: CLI arg vs --prompt-file."""
    if args.prompt_file:
        return read_prompt_from_file(Path(args.prompt_file))
    if args.prompt:
        return args.prompt
    raise SystemExit(
        "You must supply either a prompt string or --prompt-file.\n\n"
        "Examples:\n"
        "  python -m pipeline.run_cli \"a cozy cave platformer\"\n"
        "  python -m pipeline.run_cli --prompt-file prompts/my_prompt.txt"
    )


async def run_once(prompt: str, out_dir: Path) -> None:
    """
    Run the full multi-agent pipeline for a single user prompt.

    This function is the logical "Runner" in ADK terms:
      * It receives the user query (prompt)
      * Calls the main pipeline (your multi-agent logic)
      * Then persists the resulting pack + code to disk via write_generated_files
    """
    out_dir.mkdir(parents=True, exist_ok=True)

    # ---- 1) Build a new session / pipeline instance ------------------------
    #
    # NOTE: This assumes you have something like
    #   session = llm_pipeline.build_default_session(prompt=prompt)
    #   await llm_pipeline.run_full_pipeline(session)
    #
    # If your actual API is different, adapt the three lines marked TODO below.
    #
    # The important bit (for ADK-style event loop) is that *all* agent work
    # happens inside this async function, and we only await it once here.

    # TODO: adapt this section to your actual pipeline API
    try:
        build_session = getattr(llm_pipeline, "build_default_session")
        run_pipeline = getattr(llm_pipeline, "run_full_pipeline")
    except AttributeError:
        raise RuntimeError(
            "llm_pipeline must expose `build_default_session(prompt)` and "
            "`run_full_pipeline(session)` (or update run_cli.py to match "
            "your actual entrypoints)."
        )

    # Create a new logical session / pipeline state object
    session = build_session(prompt=prompt)

    # Kick off the event loop of agents for this prompt.
    # This is conceptually the ADK Runner calling agent.run_async(...)
    await run_pipeline(session)

    # ---- 2) Persist outputs to disk ----------------------------------------
    #
    # write_generated_files(session.state, out_dir=...) is the helper we
    # previously added in llm_pipeline.post_process.
    state = getattr(session, "state", None)
    if state is None:
        raise RuntimeError(
            "Session object has no `.state` attribute. Make sure your "
            "build_default_session() returns a session with a `state` dict."
        )

    write_generated_files(state, out_dir=out_dir)
    print(f"\n✅ Generation complete. Files written to: {out_dir}\n")


def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the platformer game-generation pipeline once."
    )
    parser.add_argument(
        "prompt",
        nargs="?",
        help="Text description of the game to generate "
             "(ignored if --prompt-file is given).",
    )
    parser.add_argument(
        "--prompt-file",
        "-f",
        help="Path to a text file containing the prompt.",
    )
    parser.add_argument(
        "--out-dir",
        "-o",
        default="generated",
        help="Directory where pack.json, code/, and assets/ are written "
             "(default: ./generated).",
    )
    return parser.parse_args(argv)


def main(argv=None) -> None:
    args = parse_args(argv)
    prompt = resolve_prompt(args)
    out_dir = Path(args.out_dir)

    # ADK-style: we drive everything from a single asyncio event loop.
    asyncio.run(run_once(prompt, out_dir))


if __name__ == "__main__":
    main()
