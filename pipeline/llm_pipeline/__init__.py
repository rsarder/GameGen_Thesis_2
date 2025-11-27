"""
LLM pipeline package

This package defines a multi‑agent workflow for generating deterministic 2D
platformer games from natural language prompts.  It uses the Google Agent
Development Kit (ADK) to compose a sequential pipeline of large language
model (LLM) agents.  Each sub‑agent specialises in a single phase of
generation: planning a high‑level game design, designing individual levels,
assembling a complete pack, validating the pack, and (optionally)
playtesting it.  The playtester is disabled by default because it requires
the generated game to be runnable.

The deterministic engine provided in this repository is intended as a
supplementary toolbox: it offers pre‑built mechanics and helper
functions, but agents are free to implement mechanics and levels via
custom JavaScript modules outside of the engine's pack schema.

To construct a pipeline run::

    from llm_pipeline.pipeline import create_pipeline
    # Use GPT‑5 as the model identifier
    pipeline = create_pipeline(model="gpt-5", include_playtester=False)
    # Then submit a user prompt via the pipeline's run() method.

See ``docs/llm_pipeline.md`` for more information.

This package also exposes a helper ``write_generated_files`` in
``llm_pipeline.post_process``.  After running a pipeline you can call
``write_generated_files(session.state)`` to write any generated code and
the validated pack JSON into the ``pipeline/generated`` folder so that the
game engine can load them.

"""
