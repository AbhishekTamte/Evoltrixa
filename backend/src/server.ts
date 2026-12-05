import { env } from "./config/env";
import { connectDb } from "./config/db";
import { createApp } from "./app";

async function main(): Promise<void> {
  await connectDb(env.MONGODB_URI);
  createApp().listen(env.PORT, () => console.log(`Backend running at http://localhost:${env.PORT}`));
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
