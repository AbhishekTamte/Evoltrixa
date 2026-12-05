import mongoose from "mongoose";

export async function connectDb(uri: string): Promise<void> {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  } catch (error) {
    throw new Error(`Cannot connect to MongoDB. Is the service running? ${(error as Error).message}`);
  }
}
