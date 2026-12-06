
import { readdir } from "node:fs/promises";
import path from "node:path";
import {
  migrateStoredFile,
  type Folder,
} from "../services/files";

const root = path.resolve(__dirname, "../../storage");

const folders: Folder[] = [
  "resumes",
  "pictures",
];

async function main() {
  let migrated = 0;
  let alreadyEncrypted = 0;
  let failed = 0;
  let skipped = 0;

  console.log("========================================");
  console.log("Evoltrixa Secure Storage Migration");
  console.log("========================================");

  for (const folder of folders) {
    const directory = path.join(root, folder);

    console.log(`\nProcessing ${folder}...`);

    let entries;

    try {
      entries = await readdir(directory, {
        withFileTypes: true,
      });
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === "ENOENT"
      ) {
        console.log("Storage directory does not exist.");
        continue;
      }

      throw error;
    }

    for (const entry of entries) {
      if (!entry.isFile()) {
        skipped++;
        continue;
      }

      if (entry.name.endsWith(".tmp")) {
        console.warn(`[SKIPPED] Temporary file: ${entry.name}`);
        skipped++;
        continue;
      }

      try {
        const result = await migrateStoredFile(
          folder,
          entry.name
        );

        if (result === "migrated") {
          migrated++;
          console.log(`[ENCRYPTED] ${entry.name}`);
        } else {
          alreadyEncrypted++;
          console.log(`[VERIFIED] ${entry.name}`);
        }
      } catch (error) {
        failed++;

        console.error(
          `[FAILED] ${entry.name}: ${(error as Error).message}`
        );
      }
    }
  }

  console.log("\n========================================");
  console.log("Migration Summary");
  console.log("========================================");
  console.log(`Newly encrypted:    ${migrated}`);
  console.log(`Already encrypted:  ${alreadyEncrypted}`);
  console.log(`Skipped:            ${skipped}`);
  console.log(`Failed:             ${failed}`);
  console.log("========================================");

  if (failed > 0 || skipped > 0) {
    console.error(
      "Migration requires attention. Review failed and skipped files."
    );

    process.exitCode = 1;
  } else {
    console.log(
      "Storage migration completed successfully."
    );
  }
}

main().catch((error) => {
  console.error("Storage migration failed:", error);
  process.exitCode = 1;
});
