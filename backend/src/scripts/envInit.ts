
import {
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

import { randomBytes } from "node:crypto";
import path from "node:path";
import dotenv from "dotenv";

const root = path.resolve(__dirname, "../..");
const projectRoot = path.resolve(root, "..");

const backendTarget = path.join(root, ".env");
const backendExample = path.join(root, ".env.example");

const aiTarget = path.join(
  projectRoot,
  "ai-service",
  ".env"
);

const aiExample = path.join(
  projectRoot,
  "ai-service",
  ".env.example"
);

const validKey = /^[a-fA-F0-9]{64}$/;

function readConfig(target: string, example: string) {
  const existed = existsSync(target);
  const template = readFileSync(example, "utf8");

  let content = existed
    ? readFileSync(target, "utf8")
    : template;

  const existing = dotenv.parse(content);

  const missing = template
    .split(/\r?\n/)
    .filter((line) => {
      if (!/^[A-Z0-9_]+=/.test(line)) {
        return false;
      }

      const name = line.split("=")[0];

      return !Object.prototype.hasOwnProperty.call(
        existing,
        name
      );
    });

  if (missing.length) {
    content +=
      "\n# Added by environment initialization.\n" +
      missing.join("\n") +
      "\n";
  }

  return {
    target,
    existed,
    content,
    added: missing.length,
    generated: 0,
    changed: !existed || missing.length > 0,
  };
}

type Config = ReturnType<typeof readConfig>;

function getValue(config: Config, name: string): string {
  return dotenv.parse(config.content)[name]?.trim() ?? "";
}

function setValue(
  config: Config,
  name: string,
  value: string
) {
  const pattern = new RegExp(
    `^[ \\t]*${name}[ \\t]*=[^\\r\\n]*`,
    "gm"
  );

  const matches = config.content.match(pattern) ?? [];

  if (matches.length > 1) {
    throw new Error(
      `Duplicate ${name} entries in ${path.basename(
        path.dirname(config.target)
      )}/.env. Remove duplicates before continuing.`
    );
  }

  if (matches.length === 1) {
    if (getValue(config, name) === value) {
      return;
    }

    config.content = config.content.replace(
      pattern,
      () => `${name}=${value}`
    );
  } else {
    config.content += `\n${name}=${value}\n`;
  }

  config.changed = true;
}

function ensureSecret(
  config: Config,
  name: string,
  bytes: number
) {
  if (getValue(config, name)) {
    return;
  }

  setValue(
    config,
    name,
    randomBytes(bytes).toString("hex")
  );

  config.generated++;
}

function save(config: Config, label: string) {
  if (config.changed) {
    writeFileSync(config.target, config.content, {
      encoding: "utf8",
      mode: 0o600,
    });

    console.log(`${label}/.env configured.`);

    if (config.added) {
      console.log(
        `Added ${config.added} environment setting(s).`
      );
    }

    if (config.generated) {
      console.log(
        `Generated ${config.generated} secure secret(s).`
      );
    }
  } else {
    console.log(
      `${label}/.env already configured; left unchanged.`
    );
  }
}

function initialize() {
  const backend = readConfig(
    backendTarget,
    backendExample
  );

  const ai = readConfig(
    aiTarget,
    aiExample
  );

  const backendKey = getValue(
    backend,
    "AI_SERVICE_KEY"
  );

  const aiKey = getValue(
    ai,
    "AI_SERVICE_KEY"
  );

  if (backendKey && !validKey.test(backendKey)) {
    throw new Error(
      "Invalid AI_SERVICE_KEY in backend/.env."
    );
  }

  if (aiKey && !validKey.test(aiKey)) {
    throw new Error(
      "Invalid AI_SERVICE_KEY in ai-service/.env."
    );
  }

  // Never silently replace conflicting existing keys.
  if (backendKey && aiKey && backendKey !== aiKey) {
    throw new Error(
      "AI_SERVICE_KEY differs between backend and AI service. " +
      "Synchronize both environment files before continuing."
    );
  }

  ensureSecret(backend, "JWT_SECRET", 48);
  ensureSecret(backend, "FILE_ENCRYPTION_KEY", 32);

  // Reuse an existing key, or generate one when both are empty.
  const sharedKey =
    backendKey ||
    aiKey ||
    randomBytes(32).toString("hex");

  setValue(
    backend,
    "AI_SERVICE_KEY",
    sharedKey
  );

  setValue(
    ai,
    "AI_SERVICE_KEY",
    sharedKey
  );

  save(backend, "backend");
  save(ai, "ai-service");

  // Verify synchronization without exposing credentials.
  const savedBackend = dotenv.parse(
    readFileSync(backendTarget, "utf8")
  ).AI_SERVICE_KEY;

  const savedAi = dotenv.parse(
    readFileSync(aiTarget, "utf8")
  ).AI_SERVICE_KEY;

  if (
    !savedBackend ||
    !validKey.test(savedBackend) ||
    savedBackend !== savedAi
  ) {
    throw new Error(
      "AI service key synchronization failed."
    );
  }

  console.log(
    "AI service authentication configured successfully."
  );

  console.log(
    "Environment initialization complete."
  );
}

try {
  initialize();
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : "Environment initialization failed."
  );

  process.exitCode = 1;
}
