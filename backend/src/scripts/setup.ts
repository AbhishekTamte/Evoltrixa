import { allModels } from "../models";
import { run } from "./run";
import { seed } from "./seedData";

void run(async () => {
  for (const m of allModels) {
    await m.createCollection();
    await m.createIndexes();
  }
  console.log(`Prepared ${allModels.length} collections and their indexes.`);
  await seed();
});
