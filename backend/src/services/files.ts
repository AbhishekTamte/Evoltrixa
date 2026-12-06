
import {
  randomUUID,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "node:crypto";

import {
  mkdir,
  unlink,
  writeFile,
  readFile,
  rename,
} from "node:fs/promises";

import path from "node:path";
import { Resume } from "../models";
import { env } from "../config/env";
import { ApiError } from "../middleware/errors";
import { scanFile } from "./malware";

const root = path.resolve(__dirname, "../../storage");

export type Folder = "resumes" | "pictures";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const MAGIC = Buffer.from("EVOLENC1", "ascii");

const ALLOWED_EXTENSIONS: Record<Folder, Set<string>> = {
  resumes: new Set(["pdf", "docx"]),
  pictures: new Set(["jpg", "jpeg", "png", "webp"]),
};

// --------------------------------------------------
// Encryption key
// --------------------------------------------------

function encryptionKey(): Buffer {
  if (env.FILE_ENCRYPTION_KEY) {
    return Buffer.from(env.FILE_ENCRYPTION_KEY, "hex");
  }

  // Deterministic key exclusively for isolated automated tests.
  if (env.NODE_ENV === "test") {
    return createHash("sha256")
      .update("evoltrixa-isolated-file-storage-test-key")
      .digest();
  }

  throw new Error("FILE_ENCRYPTION_KEY is not configured.");
}

// --------------------------------------------------
// Path and extension validation
// --------------------------------------------------

function validateFolder(folder: Folder): void {
  if (folder !== "resumes" && folder !== "pictures") {
    throw new ApiError(
      400,
      "invalid_folder",
      "Invalid storage folder."
    );
  }
}

function validateExtension(
  folder: Folder,
  extension: string
): string {
  validateFolder(folder);

  const normalized = extension
    .toLowerCase()
    .replace(/^\./, "");

  if (!ALLOWED_EXTENSIONS[folder].has(normalized)) {
    throw new ApiError(
      400,
      "invalid_file_type",
      "Unsupported file type."
    );
  }

  return normalized;
}

/**
 * Strictly validate server-generated filenames.
 * Reject path traversal instead of silently removing path segments.
 */
export function filePath(
  folder: Folder,
  name: string
): string {
  validateFolder(folder);

  const pattern =
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[a-z0-9]{2,5}$/i;

  if (!pattern.test(name)) {
    throw new ApiError(
      400,
      "invalid_filename",
      "Invalid stored filename."
    );
  }

  validateExtension(
    folder,
    path.extname(name).slice(1)
  );

  return path.join(root, folder, name);
}

// --------------------------------------------------
// Encryption helpers
// --------------------------------------------------

/**
 * Detect the encrypted storage format.
 */
function isEncrypted(data: Buffer): boolean {
  return (
    data.length >= MAGIC.length &&
    data.subarray(0, MAGIC.length).equals(MAGIC)
  );
}

/**
 * Bind encrypted content to its original folder and filename.
 */
function associatedData(
  folder: Folder,
  name: string
): Buffer {
  return Buffer.from(`${folder}/${name}`, "utf8");
}

/**
 * AES-256-GCM authenticated encryption.
 *
 * Stored format:
 * MAGIC | IV | Authentication Tag | Ciphertext
 */
function encrypt(
  folder: Folder,
  name: string,
  data: Buffer
): Buffer {
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(
    ALGORITHM,
    encryptionKey(),
    iv,
    { authTagLength: TAG_LENGTH }
  );

  cipher.setAAD(associatedData(folder, name));

  const encrypted = Buffer.concat([
    cipher.update(data),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([
    MAGIC,
    iv,
    tag,
    encrypted,
  ]);
}

/**
 * Decrypt and authenticate a stored file.
 */
function decrypt(
  folder: Folder,
  name: string,
  data: Buffer
): Buffer {
  const minimumLength =
    MAGIC.length + IV_LENGTH + TAG_LENGTH;

  if (
    !isEncrypted(data) ||
    data.length < minimumLength
  ) {
    throw new Error("Invalid encrypted file format.");
  }

  const ivStart = MAGIC.length;
  const ivEnd = ivStart + IV_LENGTH;
  const tagEnd = ivEnd + TAG_LENGTH;

  const iv = data.subarray(ivStart, ivEnd);
  const tag = data.subarray(ivEnd, tagEnd);
  const ciphertext = data.subarray(tagEnd);

  const decipher = createDecipheriv(
    ALGORITHM,
    encryptionKey(),
    iv,
    { authTagLength: TAG_LENGTH }
  );

  decipher.setAAD(associatedData(folder, name));
  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
}

// --------------------------------------------------
// Secure file storage
// --------------------------------------------------

/**
 * Scan and encrypt a file before writing it to disk.
 */
export async function store(
  folder: Folder,
  extension: string,
  data: Buffer
): Promise<string> {
  const safeExtension = validateExtension(
    folder,
    extension
  );

  if (!Buffer.isBuffer(data) || !data.length) {
    throw new ApiError(
      400,
      "empty_file",
      "Cannot store an empty file."
    );
  }

  // Scan plaintext before encryption.
  await scanFile(data);

  await mkdir(path.join(root, folder), {
    recursive: true,
    mode: 0o700,
  });

  const name = `${randomUUID()}.${safeExtension}`;

  const encrypted = encrypt(
    folder,
    name,
    data
  );

  await writeFile(
    filePath(folder, name),
    encrypted,
    {
      flag: "wx",
      mode: 0o600,
    }
  );

  return name;
}

// --------------------------------------------------
// Secure file reading
// --------------------------------------------------


/**
 * Read and authenticate an encrypted stored file.
 * Plaintext files are no longer accepted.
 *
 * The calling route must verify file ownership first.
 */
export async function readStored(
  folder: Folder,
  name: string
): Promise<Buffer> {
  const data = await readFile(
    filePath(folder, name)
  );

  try {
    return decrypt(folder, name, data);
  } catch {
    console.error(JSON.stringify({
      level: "error",
      message: "Stored file authentication failed",
      folder,
      name,
    }));

    throw new ApiError(
      500,
      "file_integrity_error",
      "The stored file could not be accessed securely."
    );
  }
}

// --------------------------------------------------
// File deletion
// --------------------------------------------------

/**
 * Permanently remove a stored file.
 */
export async function discard(
  folder: Folder,
  name: string
): Promise<void> {
  await unlink(filePath(folder, name))
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
    });
}

// --------------------------------------------------
// Legacy plaintext file migration
// --------------------------------------------------

/**
 * Encrypt a legacy plaintext file without changing
 * its filename or database reference.
 *
 * Run only while the application server is stopped.
 */
export async function migrateStoredFile(
  folder: Folder,
  name: string
): Promise<"migrated" | "already_encrypted"> {
  const target = filePath(folder, name);

  const original = await readFile(target);

  // Verify already-encrypted files instead of
  // encrypting them a second time.
  if (isEncrypted(original)) {
    decrypt(folder, name, original);

    return "already_encrypted";
  }

  if (!original.length) {
    throw new Error(
      "Cannot migrate an empty file."
    );
  }

  // Scan existing plaintext content before encryption.
  await scanFile(original);

  const encrypted = encrypt(
    folder,
    name,
    original
  );

  // Verify encryption before replacing the original.
  const verified = decrypt(
    folder,
    name,
    encrypted
  );

  if (!verified.equals(original)) {
    throw new Error(
      "Migration integrity verification failed."
    );
  }

  // Write to a temporary file in the same directory.
  const temporary =
    `${target}.${randomUUID()}.tmp`;

  try {
    await writeFile(
      temporary,
      encrypted,
      {
        flag: "wx",
        mode: 0o600,
      }
    );

    // Replace the original only after successfully
    // writing and verifying the encrypted content.
    await rename(
      temporary,
      target
    );

    return "migrated";

  } finally {
    // Clean up temporary files when migration fails.
    await unlink(temporary).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") {
          throw error;
        }
      }
    );
  }
}

// --------------------------------------------------
// Generated resume management
// --------------------------------------------------

export const MAX_GENERATED = 15;

/**
 * Save a generated PDF and remove older generated resumes
 * beyond the owner's storage limit.
 */
export async function keepGenerated(
  userId: string,
  title: string,
  pdf: Buffer
) {
  const storedFile = await store(
    "resumes",
    "pdf",
    pdf
  );

  let resume;

  try {
    resume = await Resume.create({
      userId,
      originalName: title,
      storedFile,
      kind: "generated",
      size: pdf.length,
    });

  } catch (error) {
    // Avoid leaving an orphan file if database creation fails.
    await discard("resumes", storedFile)
      .catch((cleanupError) => {
        console.error(JSON.stringify({
          level: "error",
          message: "Orphan file cleanup failed",
          detail: (cleanupError as Error).message,
        }));
      });

    throw error;
  }

  const old = await Resume.find({
    userId,
    kind: "generated",
  })
    .sort({
      createdAt: -1,
      _id: -1,
    })
    .skip(MAX_GENERATED);

  for (const r of old) {
    await discard(
      "resumes",
      r.storedFile
    );

    await r.deleteOne();
  }

  return resume;
}
