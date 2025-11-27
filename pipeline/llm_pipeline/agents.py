"""
Agent constructors for the game generation pipeline.

Each function here returns an instance of ``google.adk.agents.LlmAgent``
configured with a particular instruction and output key.  The ADK uses
``session.state`` to pass information between agents in a sequential
pipeline.  Agents are named after the roles defined in the multi‑agent
pipeline: Planner, Level Designer, Pack Assembler, Validator, and
Playtester.  You can override the ``model`` argument to select a
different backend model (e.g. gemini‑1.5‑pro, gpt‑4, etc.).

Note: the ADK library must be installed in the runtime environment.  See
``docs/llm_pipeline.md`` for installation instructions.
"""

from typing import Optional

try:
    from google.adk.agents import LlmAgent
except ImportError:
    # Provide a stub for type hints when ADK is not installed.  This will
    # allow documentation builds to succeed.
    class LlmAgent:  # type: ignore[define-annotation]
        def __init__(self, name: str, model: str, instruction: str, output_key: Optional[str] = None):
            self.name = name
            self.model = model
            self.instruction = instruction
            self.output_key = output_key

from .prompts import (
    PLANNER_PROMPT,
    LEVEL_DESIGNER_PROMPT,
    PACK_ASSEMBLER_PROMPT,
    VALIDATOR_PROMPT,
    PLAYTESTER_PROMPT,
    CODER_PROMPT,
)

# Import file system tools.  When passed to the LlmAgent ``tools``
# parameter the ADK automatically wraps these functions into
# ``FunctionTool`` instances based on their docstrings and type
# annotations.  These tools allow the coder to inspect and modify the
# project's file tree.
from .fs_tools import list_dir, read_file, write_file


def create_planner_agent(model: str = "gpt-5", output_key: str = "gdd_json") -> LlmAgent:
    """Construct the Planner agent.

    The Planner reads the user’s natural language request and produces a
    game design document describing the high level concept and level
    breakdown.  It writes its main JSON output into ``session.state``
    under ``output_key``.

    :param model: Name of the LLM to use.  Defaults to Geminin 1.5 Pro.
    :param output_key: Session state key to store the GDD JSON.
    :return: Configured LlmAgent instance.
    """
    return LlmAgent(name="Planner", model=model, instruction=PLANNER_PROMPT, output_key=output_key)


def create_level_designer_agent(model: str = "gpt-5", output_key: str = "levels_json") -> LlmAgent:
    """Construct the Level Designer agent.

    The Level Designer reads the game design document from
    ``session.state['gdd_json']`` and produces a list of level objects.
    Unlike earlier iterations, this designer can choose between static
    JSON layouts, tilemaps and procedural builder functions.  For simple
    layouts the agent outputs a JSON level with ``spawn``, ``goal`` and
    ``platforms``.  For complex or dynamic designs it may attach an
    ``impl`` object (with ``module`` and ``export``) instructing the
    engine to load a level builder.  Tilemaps can also be passed
    through via a ``tilemap`` or ``tilemapPath`` property.  In all
    cases the result is saved as a JSON array under
    ``session.state[output_key]``.

    :param model: Name of the LLM to use.
    :param output_key: Session state key to store the levels array.
    :return: Configured LlmAgent instance.
    """
    return LlmAgent(name="LevelDesigner", model=model, instruction=LEVEL_DESIGNER_PROMPT, output_key=output_key)


def create_pack_assembler_agent(model: str = "gpt-5", output_key: str = "pack_json") -> LlmAgent:
    """Construct the Pack Assembler agent.

    The Pack Assembler merges the high‑level design and the concrete
    levels into a complete pack object for the engine.  It populates
    meta data (name, seed, mode, controls), attaches world modules
    provided by the Planner and Coder, copies level definitions and
    propagates any level ``impl`` or tilemap fields intact.  Where
    necessary it inserts fallback ``spawn``, ``goal`` and ``platform``
    definitions for JSON levels.  Its output is written to
    ``session.state[output_key]``.

    The assembler has access to safe file system tools (``list_dir``,
    ``read_file``) to verify referenced modules exist.

    :param model: Name of the LLM to use.
    :param output_key: Session state key to store the pack JSON.
    :return: Configured LlmAgent instance.
    """
    return LlmAgent(
        name="PackAssembler",
        model=model,
        instruction=PACK_ASSEMBLER_PROMPT,
        output_key=output_key,
        tools=[list_dir, read_file],
    )


def create_validator_agent(model: str = "gpt-5", output_key: str = "validated_pack_json") -> LlmAgent:
    """Construct the Validator agent.

    The Validator checks the assembled pack for obvious structural
    problems that could crash the engine.  It corrects minor numeric
    errors, inserts missing fallback objects on JSON levels, verifies
    that referenced modules and level builders exist, and ensures door
    and trigger integrity.  It does not redesign the game or enforce
    reachability.  Its result is saved under ``session.state[output_key]``.

    The validator can use read‑only file system tools to confirm that
    modules exist and to inspect their contents.

    :param model: Name of the LLM to use.
    :param output_key: Session state key to store the validated pack.
    :return: Configured LlmAgent instance.
    """
    return LlmAgent(
        name="Validator",
        model=model,
        instruction=VALIDATOR_PROMPT,
        output_key=output_key,
        tools=[list_dir, read_file],
    )


def create_playtester_agent(model: str = "gpt-5", output_key: str = "playtest_report") -> LlmAgent:
    """Construct the Playtester agent.

    The Playtester uses the deterministic automation API to attempt to
    complete each level in the validated pack.  It produces a report
    describing solvability, deaths and completion times.  The report is
    saved to ``session.state[output_key]``.

    :param model: Name of the LLM to use.
    :param output_key: Session state key to store the playtest report.
    :return: Configured LlmAgent instance.
    """
    return LlmAgent(name="Playtester", model=model, instruction=PLAYTESTER_PROMPT, output_key=output_key)


# Coder agent constructor
def create_coder_agent(model: str = "gpt-5", output_key: str = "coder_json") -> LlmAgent:
    """Construct the Coder agent.

    The Coder reads the game design document and level definitions from
    session state (``gdd_json`` and ``levels_json``) and emits JavaScript
    modules implementing both custom mechanics and procedural levels.
    For each file name in ``gdd_json.modules`` it writes a world module
    exporting ``register(registry, adapter)``.  For every level with an
    ``impl`` field it creates the referenced file and exports the named
    builder function.  All code must adhere to the deterministic
    sandbox constraints: use only the modding API and call ``ctx.rand()``
    for randomness.  It returns a JSON manifest with ``world_modules``
    and ``files`` mapping file names to code strings, and saves it
    under ``session.state[output_key]``.

    :param model: Name of the LLM to use.
    :param output_key: Session state key to store the coder output.
    :return: Configured LlmAgent instance.
    """
    # Attach file system tools so that the Coder can inspect and
    # manipulate files under the project root.  These functions will
    # automatically be exposed to the language model as structured
    # tools.  See ``fs_tools.py`` for implementation details.
    return LlmAgent(
        name="Coder",
        model=model,
        instruction=CODER_PROMPT,
        output_key=output_key,
        tools=[list_dir, read_file, write_file],
    )
