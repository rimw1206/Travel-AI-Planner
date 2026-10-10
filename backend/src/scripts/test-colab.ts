import dotenv from "dotenv";
dotenv.config();

import { callLLM } from "../services/llmService";

async function test() {
  console.log("Calling Colab with small prompt...");
  try {
    const t0 = Date.now();
    const res = await callLLM("Xin chào, bạn là ai?");
    console.log(`Response in ${Date.now() - t0}ms:`, res.slice(0, 100));
  } catch (err: any) {
    console.error("Colab error:", err);
  }
}

test();
