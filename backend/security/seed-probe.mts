/** Runs the seed script against a fake connection and reports whether it would wipe the database. */
import mongoose from "mongoose";
let wiped = 0;
(mongoose as any).connect = async () => mongoose;
(mongoose as any).disconnect = async () => {};
const M: any = mongoose.Model;
M.deleteMany = async () => { wiped++; return {}; };
M.syncIndexes = async () => [];
M.countDocuments = async () => 0;
M.insertMany = async (d: any[]) => d;
M.updateOne = async () => ({});
process.on("exit", () => console.log(`PROBE wiped=${wiped}`));
await import("../scripts/seed");
