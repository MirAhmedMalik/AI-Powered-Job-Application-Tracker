import mongoose from "mongoose";
import { env } from "./env.js";
import { log } from "../utils/logger.js";

mongoose.set("strictQuery", true);

export default async function connectDB(uri = env.MONGO_URI) {
  await mongoose.connect(uri, {
    maxPoolSize: 10, // free Atlas allows 500 connections in total
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
  });
  log.info("MongoDB connected");
  mongoose.connection.on("disconnected", () => log.warn("MongoDB disconnected, retrying"));
}

// 1 = connected (mongoose readyState)
export const dbReady = () => mongoose.connection.readyState === 1;
