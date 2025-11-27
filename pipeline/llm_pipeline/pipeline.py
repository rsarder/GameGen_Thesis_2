"""
Multi‑agent pipeline definition
===============================

This module wires together the LLM agents defined in ``agents.py`` into a
sequential workflow using the Google Agent Development Kit (ADK).  It
provides convenience functions for constructing the pipeline and running
test scenarios.

The pipeline executes the following sequence:

1. **Planner** – Reads a user prompt and produces a game design document
   (GDD) saved to ``session.state['gdd_json']``.
2. **LevelDesigner** – Reads ``gdd_json`` and outputs a list of level
   definitions in ``session.state['levels_json']``.
3. **PackAssembler** – Reads the GDD and levels, and outputs the full
   pack JSON to ``session.state['pack_json']``.
4. **Validator** – Validates and corrects the pack, saving it as
   ``session.state['validated_pack_json']``.
5. **Playtester** – Uses the engine’s automation API to play through the
   pack and summarises the results to ``session.state['playtest_report']``.

The resulting ``SequentialAgent`` can be run via the ADK runtime.  For
example::

    from google.adk.runtime import AgentRuntime
    from llm_pipeline.pipeline import create_pipeline

    runtime = AgentRuntime()
    pipeline = create_pipeline(model="gemini-1.5-pro")
    runtime.set_agent(pipeline)
    runtime.run(user_input="Generate a fun two‑level game with bounce pads.")
    report = runtime.session.state['playtest_report']
    print(report)

To install the ADK and run the pipeline locally, follow the
instructions in ``docs/llm_pipeline.md``.
"""

from typing import List

try:
    from google.adk.agents import SequentialAgent
except ImportError:
    # Provide a stub for type hints when ADK is not installed.
    class SequentialAgent:  # type: ignore[define-annotation]
        def __init__(self, name: str, sub_agents: List[object]):
            self.name = name
            self.sub_agents = sub_agents

from .agents import (
    create_planner_agent,
    create_level_designer_agent,
    create_coder_agent,
    create_pack_assembler_agent,
    create_validator_agent,
    create_playtester_agent,
)


def create_pipeline(model: str = "gpt-5", include_playtester: bool = False) -> SequentialAgent:
    """Create the sequential multi‑agent pipeline.

    This pipeline wires together multiple specialised agents to transform a
    natural language prompt into a validated platformer pack.  The
    sequence is:

    1. **Planner** – Produces a high‑level game design document (GDD) and
       stores it as ``gdd_json``.
    2. **LevelDesigner** – Reads ``gdd_json`` and generates concrete
       level definitions, stored as ``levels_json``.
    3. **Coder** – Examines the GDD and levels and writes JavaScript
       modules for custom mechanics and procedural levels.  It writes a
       JSON manifest to ``coder_json`` and individual files under
       ``generated/``.
    4. **PackAssembler** – Combines the GDD, levels and coder output
       into a complete pack and stores it as ``pack_json``.
    5. **Validator** – Validates the pack and writes a corrected
       version to ``validated_pack_json``.
    6. **Playtester** (optional) – Runs a deterministic playtest and
       outputs ``playtest_report``.

    By default the playtester is omitted because generated games may
    contain incomplete logic or custom modules that fail to load.  You
    can enable it by setting ``include_playtester=True`` once your
    generation pipeline produces fully executable packs.

    :param model: Name of the LLM model to use for all agents. Defaults to ``"gpt-5"``.
    :param include_playtester: Whether to include the Playtester agent.
    :return: A configured ``SequentialAgent`` ready to run.
    """
    sub_agents = [
        create_planner_agent(model),
        create_level_designer_agent(model),
        create_coder_agent(model),
        create_pack_assembler_agent(model),
        create_validator_agent(model),
    ]
    if include_playtester:
        sub_agents.append(create_playtester_agent(model))
    return SequentialAgent(name="GameGenerationPipeline", sub_agents=sub_agents)