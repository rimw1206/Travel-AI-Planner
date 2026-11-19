import "dotenv/config";

const baseUrl = (process.env.COLAB_LLM_URL || "").replace(/\/+$/, "");
const model = process.env.COLAB_MODEL_NAME || "Qwen/Qwen2.5-3B-Instruct";

if (!baseUrl) throw new Error("COLAB_LLM_URL chưa được cấu hình.");

async function request() {
  const startedAt = performance.now();
  const response = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "Trả lời ngắn gọn bằng tiếng Việt." },
        { role: "user", content: "Đà Lạt thuộc miền nào của Việt Nam?" },
      ],
      temperature: 0.1,
      max_tokens: 80,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const data: any = await response.json();
  const elapsedMs = performance.now() - startedAt;
  const completionTokens = data.usage?.completion_tokens ?? 0;
  return { elapsedMs, completionTokens, text: data.choices?.[0]?.message?.content ?? "" };
}

async function main() {
  console.log(`Model: ${model}\nEndpoint: ${baseUrl}`);
  console.log("Khởi động model (warm-up)...");
  await request();
  const samples = [];
  for (let index = 0; index < 3; index++) {
    const sample = await request();
    samples.push(sample);
    const tokenRate = sample.completionTokens ? sample.completionTokens / (sample.elapsedMs / 1_000) : 0;
    console.log(`Lần ${index + 1}: ${sample.elapsedMs.toFixed(0)}ms · ${tokenRate.toFixed(1)} token/giây`);
  }
  const meanMs = samples.reduce((sum, sample) => sum + sample.elapsedMs, 0) / samples.length;
  const sorted = [...samples].sort((a, b) => a.elapsedMs - b.elapsedMs);
  console.log(`Trung bình: ${meanMs.toFixed(0)}ms · Trung vị: ${sorted[1].elapsedMs.toFixed(0)}ms`);
  console.log(`Mẫu trả lời: ${samples[0].text}`);
}

main().catch((error) => {
  console.error(`Benchmark thất bại: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
