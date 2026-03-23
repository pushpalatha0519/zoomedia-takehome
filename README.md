# Zoomedia Take-Home Assignment

A minimal Node.js command-line tool that accepts unstructured text and turns it into a structured summary with:

- a one-sentence summary
- three key points
- a sentiment label (`positive`, `neutral`, or `negative`)

## Why I chose this shape

I kept the solution intentionally small so the interesting part stays visible:

- input handling from either a file path or `stdin`
- a focused prompt that asks for strict JSON
- lightweight validation before printing output
- graceful error messages for the common failure cases

This felt closer to the spirit of the assignment than building a larger app around a simple core.

## Tech Choice

- Language: JavaScript (Node.js)
- LLM API: OpenAI Chat Completions API

I chose OpenAI because the API is straightforward for a small CLI task, and it makes it easy to ask the model for machine-readable JSON without adding much code.

## Setup

1. Copy `.env.example` to `.env`
2. Add your API key:

```bash
OPENAI_API_KEY=your_api_key_here
OPENAI_MODEL=gpt-4.1-mini
```

3. Run the tool with a file:

```bash
node src/index.js examples/sample-input.txt
```

4. Or pipe text through `stdin`:

```bash
echo "The product launch went smoothly and customers responded positively." | node src/index.js
```

## Example Input

The repository includes a sample file:

- `examples/sample-input.txt`

## Example Output

The example below shows the real terminal format produced by the tool. In this environment I do not have a live API key checked into the repo, so the included sample was generated using the built-in `--mock` mode purely to demonstrate output formatting.

```text
Structured Summary
==================
Model: mock mode
Sentiment: Neutral

Summary
This text discusses zoomedia is evaluating a take-home assignment for an ai developer intern role. the task is to build a small....

Key Points
1. The CLI accepts either a file path or stdin input.
2. The output always includes a summary, three key points, and a sentiment label.
3. Mock mode exists only to demonstrate formatting without calling a live API.
```

To generate this yourself:

```bash
node src/index.js --mock examples/sample-input.txt
```

## Prompt Design

The prompt is intentionally constrained:

- it tells the model to return JSON only
- it gives the exact schema expected by the parser
- it explicitly requires exactly three key points
- it limits sentiment to one of three labels

I wrote it this way to reduce ambiguity and keep post-processing simple. For a task this small, it is usually better to spend a few extra words in the prompt than to build a lot of downstream cleanup logic.

## Error Handling

The tool handles a few practical failure cases:

- empty input
- missing `OPENAI_API_KEY`
- missing file path
- API request failures
- invalid or incomplete model output

When something goes wrong, it exits with a clear error message instead of printing partial data.

## Trade-Offs / Shortcuts

- I used plain JavaScript instead of TypeScript to keep setup friction near zero.
- I manually load `.env` so the project does not need extra packages.
- I rely on prompt + validation rather than a heavier schema-enforcement library.
- I did not add tests because the assignment explicitly prioritises clarity and working integration over production polish.

## What I would add with more time

- a small test suite around parsing and validation
- optional batch processing for multiple files
- a `--json` flag for machine-readable output
- support for swapping providers via an adapter layer
- stronger structured output enforcement using a JSON schema aware SDK

## Files

- `src/index.js` - CLI entrypoint
- `.env.example` - required environment variables
- `examples/sample-input.txt` - sample input text
