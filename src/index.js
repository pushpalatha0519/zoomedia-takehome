import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const DEFAULT_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const VALID_SENTIMENTS = new Set(["positive", "neutral", "negative"]);

async function main() {
  loadDotEnv();

  const args = process.argv.slice(2);

  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  const useMock = args.includes("--mock");
  const model = getFlagValue(args, "--model") || process.env.OPENAI_MODEL || DEFAULT_MODEL;
  const fileArg = getPositionalArgs(args)[0];

  const inputText = await readInput(fileArg);

  if (!inputText.trim()) {
    exitWithError("Input is empty. Pass a file path or pipe text through stdin.");
  }

  const result = useMock
    ? createMockResult(inputText)
    : await summarizeWithOpenAI(inputText, model);

  printResult(result, { model, mock: useMock });
}

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");

  try {
    const raw = requireText(envPath);

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }

      const separatorIndex = trimmed.indexOf("=");

      if (separatorIndex === -1) {
        continue;
      }

      const key = trimmed.slice(0, separatorIndex).trim();
      const value = trimmed.slice(separatorIndex + 1).trim().replace(/^["']|["']$/g, "");

      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
}

function requireText(filePath) {
  return readFileSync(filePath, "utf8");
}

async function readInput(fileArg) {
  if (fileArg) {
    const resolvedPath = path.resolve(process.cwd(), fileArg);

    try {
      return await fs.readFile(resolvedPath, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") {
        exitWithError(`Could not find input file: ${resolvedPath}`);
      }

      exitWithError(`Failed to read input file: ${error.message}`);
    }
  }

  if (process.stdin.isTTY) {
    return "";
  }

  let data = "";

  for await (const chunk of process.stdin) {
    data += chunk;
  }

  return data;
}

async function summarizeWithOpenAI(inputText, model) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    exitWithError("OPENAI_API_KEY is missing. Add it to your environment or .env file.");
  }

  const prompt = [
    "You turn unstructured text into compact structured summaries.",
    "Return valid JSON only.",
    'Use this exact schema: {"summary":"string","key_points":["string","string","string"],"sentiment":"positive|neutral|negative"}.',
    "The summary must be one sentence.",
    "The key_points array must contain exactly three concise bullets.",
    "Choose the sentiment label that best reflects the overall tone of the input."
  ].join(" ");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: inputText }
      ]
    })
  }).catch((error) => {
    exitWithError(`Request failed before reaching the API: ${error.message}`);
  });

  if (!response.ok) {
    const errorText = await response.text();
    exitWithError(`API request failed (${response.status} ${response.statusText}): ${errorText}`);
  }

  const payload = await response.json();
  const rawContent = payload?.choices?.[0]?.message?.content;

  if (!rawContent) {
    exitWithError("The API returned an empty response.");
  }

  let parsed;

  try {
    parsed = JSON.parse(rawContent);
  } catch (error) {
    exitWithError(`The model returned invalid JSON: ${error.message}`);
  }

  return validateResult(parsed);
}

function validateResult(result) {
  if (!result || typeof result !== "object") {
    exitWithError("The model response was not an object.");
  }

  const summary = typeof result.summary === "string" ? result.summary.trim() : "";
  const keyPoints = Array.isArray(result.key_points)
    ? result.key_points.map((item) => String(item).trim()).filter(Boolean)
    : [];
  const sentiment = typeof result.sentiment === "string" ? result.sentiment.trim().toLowerCase() : "";

  if (!summary) {
    exitWithError("The model response did not include a valid summary.");
  }

  if (keyPoints.length !== 3) {
    exitWithError("The model response did not include exactly three key points.");
  }

  if (!VALID_SENTIMENTS.has(sentiment)) {
    exitWithError("The model response included an invalid sentiment label.");
  }

  return {
    summary,
    key_points: keyPoints,
    sentiment
  };
}

function createMockResult(inputText) {
  const compact = inputText.replace(/\s+/g, " ").trim();
  const preview = compact.length > 110 ? `${compact.slice(0, 107)}...` : compact;

  return {
    summary: `This text discusses ${preview.toLowerCase()}.`,
    key_points: [
      "The CLI accepts either a file path or stdin input.",
      "The output always includes a summary, three key points, and a sentiment label.",
      "Mock mode exists only to demonstrate formatting without calling a live API."
    ],
    sentiment: "neutral"
  };
}

function printResult(result, meta) {
  console.log("");
  console.log("Structured Summary");
  console.log("==================");
  console.log(`Model: ${meta.mock ? "mock mode" : meta.model}`);
  console.log(`Sentiment: ${capitalize(result.sentiment)}`);
  console.log("");
  console.log("Summary");
  console.log(result.summary);
  console.log("");
  console.log("Key Points");

  result.key_points.forEach((point, index) => {
    console.log(`${index + 1}. ${point}`);
  });

  console.log("");
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function getFlagValue(args, flagName) {
  const index = args.indexOf(flagName);
  return index >= 0 ? args[index + 1] : undefined;
}

function getPositionalArgs(args) {
  const positional = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--model") {
      index += 1;
      continue;
    }

    if (arg.startsWith("-")) {
      continue;
    }

    positional.push(arg);
  }

  return positional;
}

function printHelp() {
  console.log(`
Usage:
  node src/index.js <file-path>
  cat <file> | node src/index.js

Options:
  --model <name>  Override the model name
  --mock          Skip the API call and print a demo response
  --help          Show this message
`);
}

function exitWithError(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

main().catch((error) => {
  exitWithError(error.message || String(error));
});
