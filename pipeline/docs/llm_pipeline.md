# LLM Pipeline for Procedural Game Generation

This document describes the multi‑agent workflow used to generate
deterministic 2D platformer games from natural language descriptions.  The
workflow is implemented with the **Google Agent Development Kit (ADK)** and
leverages the built‑in `SequentialAgent` class to orchestrate a set of
specialised large‑language model (LLM) agents.  Each agent performs one
step in the pipeline, passing its output to the next agent via the
session state.  Starting with a high‑level **Planner** that interprets
the user’s request, the pipeline proceeds through **Level Designer** and
**Coder** stages to produce both level layouts and custom JavaScript
modules.  The **Pack Assembler** merges these outputs into a complete
pack, which a **Validator** checks for schema correctness.  An optional
**Playtester** can then simulate gameplay to measure solvability.

## 1. Architecture Overview and Agent Roles

The pipeline uses the **Sequential Pipeline Pattern** from the ADK
multi‑agent guide.  Sub‑agents are executed in a fixed order and
communicate via **shared session state**.  Each agent performs a
specialised task and writes its output to a key in `session.state` for
subsequent agents to consume.

### Agent Roles

The pipeline is composed of the following agents.  Each performs a
specialised task and writes its output to a dedicated key in
`session.state`.  Understanding their responsibilities will help you
design prompts and interpret outputs:

* **Planner (writes `gdd_json`)** – Reads the user’s natural
  language description and produces a succinct **game design
  document (GDD)**.  The GDD summarises the theme, desired mechanics,
  number of levels, difficulty and any special rules.  The Planner
  outlines the creative vision and lists module names for any new
  mechanics but does not decide geometry or write code.

* **LevelDesigner (writes `levels_json`)** – Consumes the GDD and
  generates **concrete level definitions**.  These may be
  pack‑schema objects describing platforms, doors, triggers and presets
  or references to procedural modules (`impl.module` and
  `impl.export`).  The Level Designer focuses on pacing and spatial
  layout while leaving implementation details to the Coder.

* **Coder (writes `coder_json` and files)** – Reads the GDD and
  level definitions and writes **JavaScript modules** to implement
  custom mechanics and procedural levels.  The coder outputs a JSON
  manifest with three arrays: `world_modules` (module paths under
  `generated/`), `level_impls` (mapping levels to procedural builder
  modules) and `files` (an object mapping file paths to source code
  strings).  After running the pipeline you must write these files to
  the `generated/` directory so the engine can load them.  The Coder
  treats the engine as a toolbox: it may register new behaviours,
  entities or systems via the modding API, or call `ctx.spawn` from
  level builder modules to procedurally lay out content.

* **PackAssembler (writes `pack_json`)** – Combines the GDD, level
  definitions and coder manifest into a complete **pack**.  It sets
  `meta.name`, `meta.seed` and `meta.mode`, chooses a rule preset and
  an interaction policy preset, attaches level definitions, and
  inserts `worldModules` and `impl` references according to the
  coder’s output.  The Assembler does not alter coordinates or sizes
  produced by the Level Designer or code produced by the Coder.

* **Validator (writes `validated_pack_json`)** – Inspects the
  assembled pack for schema correctness and placement sanity.  It fills
  missing optional fields with safe defaults (e.g. spawn, goal, physics
  defaults), corrects minor numeric mistakes, logs warnings and raises
  errors for unresolved issues.  The Validator does not redesign
  content or invent geometry.  In test mode it also inserts fallback
  floors and expands layout intents to ensure LLM‑generated packs run.

* **Playtester (optional, writes `playtest_report`)** – Loads the
  validated pack into the engine and attempts to complete each level
  using deterministic inputs.  It returns statistics on solvability,
  deaths and completion times.  Playtesting requires an executable
  game; because early outputs may reference modules that are not yet
  implemented, the playtester is disabled by default.  Enable it only
  when your generation process is consistently producing runnable packs.

### Shared Session State

Agents share data through the session state: each agent writes its main
output to `session.state[output_key]`, where `output_key` is specified in
the agent configuration.  Later agents read these keys and consume the
data.  For example, the Level Designer reads
`session.state['gdd_json']`.  The Coder writes a JSON object to
`session.state['coder_json']` that lists module paths and provides
source code.  After running the pipeline you must write these code
strings to the corresponding files under `generated/` for the engine
to use them.

### Communication Model

No direct messaging between agents is required; the pipeline uses shared
state exclusively.  If you implement more complex patterns (e.g. parallel
generation or hierarchical decomposition), refer to the ADK documentation
on *AgentTool*, *Transfer*, or *ParallelAgent* for guidance.

## 2. Installation and Setup

1. **Install dependencies.**  The project has both a Python and a Node
   component.  You need to install packages for the LLM pipeline and
   the game engine:

   *Python / ADK environment*

   ```bash
   # Optionally create and activate a virtual environment
   python3 -m venv venv
   source venv/bin/activate
   # Install dependencies listed in requirements.txt.  The requirements
   # file lives in the ``pipeline`` directory.
   pip install -r pipeline/requirements.txt
   ```

   Configure your OpenAI credentials (e.g. via the `OPENAI_API_KEY`
   environment variable) according to the ADK documentation so that
   GPT‑5 requests are authorised.

   *Node / game engine environment*

   ```bash
   cd pipeline  # folder containing index.html and package.json
   npm install  # installs Phaser and a simple static server
   npm start    # serves the engine at http://localhost:8080/
   ```

2. **Clone this repository** and ensure that the `pipeline` package is
   on your `PYTHONPATH`, or install it as an editable package with
   `pip install -e .`.  The LLM pipeline code resides in
   `pipeline/llm_pipeline` and the engine in `pipeline/game_engine`.

3. **Run the pipeline.**  There are two ways to run the multi‑agent system:

   **a. Using a Runner directly in code.**  The ADK exposes
   `google.adk.runners.InMemoryRunner` which bundles an in‑memory
   session, memory and artifact service.  You construct your pipeline
   with `create_pipeline()`, wrap it in an `InMemoryRunner`, create a
   session and then call `runner.run` with a user message.  For
   example, to generate a two‑level space‑cat game without
   playtesting:

   ```python
   from google.adk.runners import InMemoryRunner
   from pipeline.llm_pipeline.pipeline import create_pipeline

   # Create the root agent (our SequentialAgent) with the desired model
   agent = create_pipeline(model="gpt-5", include_playtester=False)
   # Wrap it in a Runner.  The app_name is arbitrary but required.
   runner = InMemoryRunner(agent=agent, app_name="GameGenApp")
   # Create a new session for this user and prompt
   session = runner.session_service.create_session()
   # Run the pipeline with the user’s message.  user_id is a string
   # identifying the end user; here we reuse the session ID.
   runner.run(user_id=session.session_id, session_id=session.session_id,
              new_message="Make a game about a cat exploring space in two challenging levels with bounce pads and dash.")
   # Inspect the session state for results
   state = runner.session_service.get_session(session.session_id).state
   print(state.get("validated_pack_json"))
   # Write generated modules to disk
   import json, os
   coder_manifest = json.loads(state.get("coder_json", "{}"))
   for rel_path, src in coder_manifest.get("files", {}).items():
       target = os.path.join("pipeline", "generated", rel_path)
       os.makedirs(os.path.dirname(target), exist_ok=True)
       with open(target, "w", encoding="utf-8") as f:
           f.write(src)
   print("Wrote", len(coder_manifest.get("files", {})), "generated modules.")
   ```

   When `runner.run` returns, the `session.state` dictionary holds
   `gdd_json`, `levels_json`, `coder_json`, `pack_json`,
   `validated_pack_json` and optionally `playtest_report`.  After
   writing the generated modules to disk you can load the pack in
   the engine.  If you enable `include_playtester=True` when creating
   the pipeline, `playtest_report` will contain solvability metrics.

   **b. Using the provided scripts.**  Two convenience scripts are
   available in this repository:

   - **`run_pipeline.py`** uses the older `google.adk.runtime.AgentRuntime`
     API to execute the pipeline with a command‑line interface.  It
     supports clearing the generated folder, toggling the playtester and
     printing session state.  This script remains for backwards
     compatibility but is superseded by the next script.

   - **`runtime_py.py`** (located in the `pipeline/` folder) shows
     how to run the pipeline using `google.adk.runners`.  It
     accepts the same command‑line arguments as `run_pipeline.py` but
     internally uses `InMemoryRunner` to manage sessions.  Running
     `python pipeline/runtime_py.py --prompt "..."` will clear
     the generated directory (if requested), execute the pipeline, write
     the coder’s files and pack JSON, and print a summary.  See the
     top of that file for detailed usage instructions.

   Choose whichever approach suits your workflow: direct code usage
   offers fine‑grained control, while the scripts provide a quick
   command‑line interface.

## 3. Prompt Design

The prompts used for each agent are defined in `pipeline/llm_pipeline/prompts.py`.
They point to the unified engine documentation (`docs/engine.md`) and empower the
LLM to **program the game** itself.  Key guidelines distilled from the prompts:

* **Creativity first:** The engine is a library; you can design new mechanics,
  entities and behaviours via world modules, custom tags and policies.  The
  deterministic engine is a **supplementary toolkit**, not ground truth:
  you can write your own JavaScript modules to implement mechanics or levels
  outside the engine’s pack schema.  Use its presets and helpers as
  shortcuts when they make sense, but do not feel constrained by them.
  Presets exist to save time, not to limit you.
* **Determinism:** Obey the core invariants: no unseeded randomness, no
  real‑time APIs, and use the sandbox (`registry` and `adapter`) for side effects.
* **Schema contract:** Each level must have a `spawn`, a `goal` and at least one
  platform; numeric fields must be finite; ids and references must match.  See
  `engine.md` for details.
* **Coordinate system:** `x` and `y` are top‑left coordinates; compute centres
  with `x + w/2` and `y + h/2`.  Consider jump height and horizontal reach when
  spacing platforms.
* **Tags & policies:** Assign semantic tags to entities (e.g. `["enemy","boss"]`,
  `"npc"`, `"grapple"`) and use `interactionPolicyPreset` plus `policyOverrides`
  to declare how tagged objects collide or overlap.
* **Modules:** Invent new mechanics by writing world modules under `generated/`
  and listing them in `meta.worldModules`.  Use `registerEntityType`,
  `registerBehaviour`, `registerAction` and `registerSystem` to extend the engine.
* **Validation:** The Validator agent enforces schema correctness and
  does not redesign content.  A separate Playtester agent can be enabled
  to use deterministic inputs to verify solvability and produce metrics,
  but it is disabled by default.

## Example Prompts

Below are some example user prompts and the sorts of outcomes they can
produce.  These examples demonstrate how to specify the theme, desired
mechanics, number of levels and any special conditions.  Use evocative
language to inspire the Planner and Level Designer.

- **“Make a medium‑length game set in an icy cave with two levels; include
  moving platforms, dash ability, and a boss enemy in the second level.”**

  The Planner may return `{ "theme": "icy cave", "mechanics": ["movers", "dash", "enemies"], "levelCount": 2, "difficulty": 3, "rules": ["boss in level 2"] }`.
  The Level Designer could produce two levels: the first with
  alternating platforms and occasional gaps, the second introducing a
  boss enemy using a custom module or the built‑in `chase` behaviour.

- **“Create a three‑level adventure in a jungle temple.  Start with simple
  jumps, then introduce double jump, and finish with traps and a chase
  enemy.”**

  A plausible GDD would set the theme to “jungle temple”, pick
  mechanics `["doubleJump", "enemies", "movers"]`, and set
  `levelCount: 3`.  The Level Designer might lay out gentle
  staircases in level 1, add taller gaps requiring a double jump in
  level 2 and scatter moving spikes or chase enemies in level 3.

- **“Design a single‑level platformer where the player must collect
  five coins to unlock a double jump before reaching the goal.”**

  Here the Planner would list mechanics `["collectibles", "doubleJump"]` and a
  rule such as “unlock doubleJump after collecting 5 coins”.  The Level
  Designer would place at least five collectibles and include a
  trigger that unlocks the double jump ability when the count is
  reached.  It might also provide a layout intent for a pit or
  staircase to enforce a jump puzzle.

These examples are starting points—feel free to experiment with your
own scenarios, mixing biomes, abilities and progression cues.  The
pipeline will translate your high‑level wishes into concrete packs
ready to load into the engine.

## 4. Extending the Pipeline

You can customise or extend the pipeline in several ways:

* **Custom Agents:** Write your own `LlmAgent` subclass to handle
  specialised tasks (e.g. narrative generation, art synthesis) and insert
  it into the pipeline.  Make sure to choose appropriate `output_key`s
  and update dependent agents.

* **Parallel Modules:** Use `ParallelAgent` to run multiple Level
  Designers concurrently (e.g. generating variations) and merge results
  with a later agent.

* **Generator‑Critic Loops:** Implement the Review/Critique pattern by
  placing a critic agent after the Level Designer that evaluates the
  proposed levels and instructs a refinment agent.

* **Hierarchical Decomposition:** Break complex prompts into sub‑tasks
  using `AgentTool` or `Transfer` to delegate to specialist agents
  (e.g. a Maze Designer or Puzzle Builder).

Consult the [ADK multi‑agent systems documentation](https://google.github.io/adk-docs/agents/multi-agents/)
for more patterns and examples.

## 5. A2A Protocol Considerations

The [A2A protocol](https://a2a-protocol.org/) defines a standard for
inter‑agent communication that is transport agnostic.  While the simple
pipeline here relies on shared session state, more complex setups may
benefit from A2A for loosely coupled agents or cross‑service interactions.
Implementing A2A is optional; if desired, define events and message
payloads that agents emit and subscribe to.  ADK supports A2A via
integration with AgentTool and third‑party connectors.

## 6. Utilities and Inspiration

The open‑source project [Cardiverse](https://github.com/danruili/Cardiverse)
demonstrates utilities for managing LLM prompts, caching results and
serialising agent interactions.  You may find inspiration there for
building helper functions around prompt formatting and tool usage.  For
example, you could implement a prompt loader that reads from markdown
files and injects session keys automatically.

## 7. Next Steps

With this infrastructure in place, you can begin experimenting with
LLM‑driven generation using the **GPT‑5** model.  Start by writing a few
prompts and observe how the Planner, Level Designer, Coder, Assembler,
Validator and Playtester collaborate.  Iterate on your prompts and
refine the modules you supply.  Encourage the LLM to implement new
mechanics via modules and policies.  Combine human feedback with
automated metrics to expand your mechanics library while preserving
the core deterministic guarantees.

## 8. File System Tools

The Coder agent is equipped with a small suite of **file system tools**
to help it inspect and modify the project’s directory tree.  These
functions are defined in `pipeline/llm_pipeline/fs_tools.py` and
exposed to the LLM via the agent’s `tools` parameter.  When the Coder
needs to see what modules already exist or write new code to disk, it
can call these tools directly.  The ADK automatically wraps plain
Python functions into `FunctionTool` objects, generating a JSON
schema for the LLM to understand their input and output parameters.

The available tools are:

| Tool | Description |
| --- | --- |
| **`list_dir(path: str, recursive: bool = False) → {files: [], dirs: []}`** | Returns a dictionary listing `files` and `dirs` under a given directory relative to the project root.  Set `recursive` to true to include all nested files and directories.  Useful for exploring `pipeline/generated` or reading existing examples. |
| **`read_file(path: str) → {content: str}`** | Reads a file relative to the project root and returns its contents.  Use this to reference existing module implementations or engine documentation. |
| **`write_file(path: str, content: str, append: bool = False) → {status: str}`** | Writes text to a file relative to the project root.  Creates parent directories if necessary.  If `append` is true it appends to the file; otherwise it overwrites.  The Coder uses this to create or modify modules under `generated/`. |

The tools perform basic validation (e.g. ensuring paths reside within
the repository) and return structured dictionaries rather than raw
strings, making it easier for the LLM to interpret their results.

## 9. Running via `run_pipeline.py`

To simplify experimentation and deployment you can drive the entire
pipeline from the command line using the provided script
`run_pipeline.py`.  This script handles argument parsing, clearing
prior outputs, invoking the ADK runtime, writing generated files and
pack JSON, and printing a summary.  It can be executed from the
repository root as follows:

```bash
python run_pipeline.py --prompt "Create a space station with zero gravity and grappling hooks" \
    --model gpt-5 --clear-generated
```

Key options:

| Option | Purpose |
| --- | --- |
| `--prompt <text>` | **Required.** The user’s natural language description of the desired game. |
| `--model <name>` | Choose which LLM to use for all agents (default: `gpt-5`). |
| `--include-playtester` | Include the optional Playtester agent after validation.  Only enable this when your generated modules compile and run successfully. |
| `--clear-generated` | Remove all existing files in `pipeline/generated` before running.  Useful to ensure a clean environment. |
| `--debug` | Print the raw session state (GDD, levels, coder output, pack JSON) for inspection. |

After the pipeline finishes the script writes all files from the
Coder’s manifest into `pipeline/generated/` and saves the pack JSON
(preferentially the validated version) as
`pipeline/generated/pack.runtime.json`.  Start the game engine with
`npm start` and open the browser to `http://localhost:8080` to play
your newly generated game.
