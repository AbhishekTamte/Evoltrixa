import mongoose from "mongoose";
import { env } from "../config/env";
import { connectDb } from "../config/db";

export async function run(task: () => Promise<void>): Promise<void> {
  try {
    await connectDb(env.MONGODB_URI);
    await task();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
