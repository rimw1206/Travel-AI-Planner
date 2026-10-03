import { client } from "@gradio/client";

async function testColab() {
  console.log("Đang kết nối tới Colab...");
  // THAY ĐƯỜNG LINK DƯỚI ĐÂY BẰNG LINK TỪ COLAB CỦA BẠN (có đuôi .gradio.live)
  const app = await client("https://e2dd92eb806d6df9ec.gradio.live/"); 
  
  console.log("Đang gửi câu hỏi...");
  // Tương tác với endpoint chat mặc định của Gradio ChatInterface
  const result = await app.predict("/chat", [
    "Gợi ý cho tôi 2 quán ăn vặt ngon ở Đà Lạt", // tin nhắn của user
    [], // lịch sử chat (để rỗng cho câu đầu tiên)
  ]);
  
  console.log("\n🤖 Trả lời từ LLM Colab:\n");
  console.log(result.data);
}

testColab().catch(console.error);