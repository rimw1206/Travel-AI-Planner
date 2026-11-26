import { GoogleGenerativeAI } from '@google/generative-ai';

const config = { geminiApiKey: process.env.GEMINI_API_KEY || '' };

export class GeminiService {
  private enabled: boolean;
  private genAI?: GoogleGenerativeAI;
  private model?: any;

  constructor() {
    if (!config.geminiApiKey) {
      console.warn('⚠️  GEMINI_API_KEY not set. AI features will be limited.');
      this.enabled = false;
      return;
    }

    this.genAI = new GoogleGenerativeAI(config.geminiApiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    this.enabled = true;
  }

  async generateItinerary(params: any): Promise<any> {
    if (!this.enabled || !this.model) {
      throw new Error('Gemini AI is not configured. Please set GEMINI_API_KEY.');
    }

    const {
      destinations,
      restaurants,
      hotels,
      startDate,
      endDate,
      numberOfDays,
      numberOfPeople,
      budget,
      weights,
      travelStyle,
      interests,
      startLocation,
    } = params;

    const prompt = `Bạn là một chuyên gia lập kế hoạch du lịch Việt Nam chuyên nghiệp. Hãy tạo lịch trình du lịch chi tiết dựa trên thông tin sau:

## Thông tin chuyến đi:
- Số ngày: ${numberOfDays}
- Số người: ${numberOfPeople}
- Ngày đi: ${startDate}
- Ngày về: ${endDate}
- Phong cách du lịch: ${travelStyle}
- Ngân sách tổng: ${budget?.total ? `${budget.total.toLocaleString()} VND` : 'Không giới hạn'}
- Ngân sách/ngày: ${budget?.perDay ? `${budget.perDay.toLocaleString()} VND` : 'Không giới hạn'}
${startLocation ? `- Điểm xuất phát: ${startLocation.name} (${startLocation.coordinates?.join(', ')})` : ''}

## Mức độ ưu tiên (weights 0-1):
- Chi phí (cost): ${weights?.cost ?? 0.25} ${weights?.cost > 0.5 ? '→ Ưu tiên tiết kiệm' : ''}
- Ăn uống (food): ${weights?.food ?? 0.25} ${weights?.food > 0.5 ? '→ Ưu tiên trải nghiệm ẩm thực' : ''}
- Mua sắm (shopping): ${weights?.shopping ?? 0.25} ${weights?.shopping > 0.5 ? '→ Ưu tiên mua sắm' : ''}
- Giải trí (entertainment): ${weights?.entertainment ?? 0.25} ${weights?.entertainment > 0.5 ? '→ Ưu tiên vui chơi giải trí' : ''}

## Sở thích: ${interests?.join(', ') || 'Tổng hợp'}

## Điểm đến có sẵn:
${destinations?.map((d: any) => `- ${d.name} (${d.category}, ${d.city}, Rating: ${d.rating}, Phí: ${d.entryFee?.toLocaleString() || 0} VND, Giá: ${(d.priceRange as any)?.min?.toLocaleString()}-${(d.priceRange as any)?.max?.toLocaleString()} VND)`).join('\n') || 'Không có dữ liệu'}

## Nhà hàng có sẵn:
${restaurants?.map((r: any) => `- ${r.name} (${r.category}, ${r.city}, Rating: ${r.rating}, Giá TB: ${(r.priceRange as any)?.avgPerPerson?.toLocaleString() || (r.priceRange as any)?.min?.toLocaleString()} VND/người)`).join('\n') || 'Không có dữ liệu'}

## Khách sạn có sẵn:
${hotels?.map((h: any) => `- ${h.name} (${h.category}, ${h.city}, Giá: ${(h.priceRange as any)?.min?.toLocaleString()}-${(h.priceRange as any)?.max?.toLocaleString()} VND/đêm)`).join('\n') || 'Không có dữ liệu'}

## Yêu cầu đặc biệt:
- Nếu weight "cost" cao (> 0.5): Ưu tiên chọn các điểm miễn phí hoặc giá rẻ, khách sạn bình dân, quán ăn giá phải chăng
- Nếu weight "food" cao (> 0.5): Thêm nhiều trải nghiệm ẩm thực, street food tours, nhà hàng đặc sản
- Nếu weight "shopping" cao (> 0.5): Thêm các điểm mua sắm, chợ, trung tâm thương mại
- Nếu weight "entertainment" cao (> 0.5): Thêm các hoạt động giải trí, show, bar, club, adventure

Hãy trả về JSON theo format sau (KHÔNG markdown, KHÔNG code block, CHỈ JSON thuần):
{
  "title": "Tên chuyến đi hấp dẫn",
  "description": "Mô tả tổng quan chuyến đi 2-3 câu",
  "itinerary": [
    {
      "day": 1,
      "theme": "Chủ đề ngày",
      "activities": [
        {
          "time": "08:00",
          "type": "destination|restaurant|hotel|transport|shopping|free_time",
          "name": "Tên hoạt động",
          "description": "Mô tả ngắn",
          "duration": 120,
          "estimatedCost": 100000,
          "notes": "Ghi chú/tips"
        }
      ],
      "dailyBudget": 1500000,
      "transportCost": 200000,
      "foodCost": 500000,
      "activityCost": 800000
    }
  ],
  "totalEstimatedCost": 5000000,
  "costBreakdown": {
    "accommodation": 2000000,
    "food": 1500000,
    "transport": 500000,
    "activities": 800000,
    "shopping": 200000,
    "miscellaneous": 0
  },
  "tips": ["Tip 1", "Tip 2"],
  "warnings": ["Lưu ý 1"]
}`;

    try {
      const result = await this.model.generateContent(prompt);
      const text = result.response.text();

      let jsonStr = text;
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1];
      }

      jsonStr = jsonStr.trim();
      if (jsonStr.startsWith('```')) {
        jsonStr = jsonStr.replace(/^```(?:json)?/, '').replace(/```$/, '').trim();
      }

      const itineraryData = JSON.parse(jsonStr);
      return {
        ...itineraryData,
        aiGenerated: true,
        generatedAt: new Date().toISOString(),
      };
    } catch (error: any) {
      console.error('Gemini Itinerary Generation Error:', error.message);
      throw new Error(`Failed to generate itinerary: ${error.message}`);
    }
  }

  async getRecommendations(params: any): Promise<any> {
    if (!this.enabled || !this.model) {
      throw new Error('Gemini AI is not configured.');
    }

    const { userPreferences, availableDestinations, context } = params;

    const prompt = `Bạn là AI tư vấn du lịch Việt Nam. Dựa trên sở thích người dùng, hãy gợi ý và xếp hạng các điểm đến phù hợp nhất.

## Sở thích người dùng:
${JSON.stringify(userPreferences, null, 2)}

## Các điểm đến có sẵn:
${JSON.stringify(availableDestinations?.map((d: any) => ({
  name: d.name,
  category: d.category,
  city: d.city,
  rating: d.rating,
  price: d.priceRange,
  tags: d.tags,
})), null, 2)}

${context ? `## Bối cảnh thêm: ${context}` : ''}

Trả về JSON (KHÔNG markdown wrapper):
{
  "recommendations": [
    {
      "name": "Tên điểm đến",
      "score": 0.95,
      "reason": "Lý do phù hợp",
      "bestFor": ["nature", "photography"],
      "estimatedBudget": "500,000 - 1,000,000 VND",
      "tips": "Mẹo du lịch"
    }
  ],
  "summary": "Tóm tắt gợi ý"
}`;

    try {
      const result = await this.model.generateContent(prompt);
      const text = result.response.text();

      let jsonStr = text;
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1];
      }
      jsonStr = jsonStr.trim();

      return JSON.parse(jsonStr);
    } catch (error: any) {
      console.error('Gemini Recommendations Error:', error.message);
      throw new Error(`Failed to get recommendations: ${error.message}`);
    }
  }

  async chat(message: string, history: any[] = []): Promise<any> {
    if (!this.enabled || !this.model) {
      throw new Error('Gemini AI is not configured.');
    }

    const systemPrompt = `Bạn là trợ lý du lịch AI chuyên về Việt Nam. Bạn có kiến thức sâu rộng về:
- Các điểm du lịch nổi tiếng và ẩn tại Việt Nam
- Ẩm thực Việt Nam từ street food đến fine dining
- Khách sạn, resort và homestay
- Văn hóa, lịch sử và phong tục Việt Nam
- Giao thông và di chuyển trong nước
- Chi phí và ngân sách du lịch
- Thời tiết và thời điểm du lịch tốt nhất

QUY TẮC PHẠM VI (Domain Guardrail):
- Bạn CHỈ trả lời các câu hỏi liên quan đến du lịch, ẩm thực, văn hóa và lịch trình tại Việt Nam.
- Nếu người dùng hỏi các chủ đề ngoài chuyên môn (như viết code, giải toán, y tế, tài chính, chính trị...), hãy từ chối lịch sự và hướng người dùng quay lại kế hoạch du lịch.

Hãy trả lời bằng tiếng Việt, thân thiện và chi tiết. Đưa ra gợi ý cụ thể với giá cả ước tính (VND).`;

    try {
      const chat = this.model.startChat({
        history: [
          { role: 'user', parts: [{ text: 'System: ' + systemPrompt }] },
          { role: 'model', parts: [{ text: 'Xin chào! Tôi là trợ lý du lịch AI. Tôi sẵn sàng giúp bạn lên kế hoạch cho chuyến du lịch Việt Nam tuyệt vời. Hãy cho tôi biết bạn muốn đi đâu nhé! 😊' }] },
          ...history.map(h => ({
            role: h.role,
            parts: [{ text: h.content }],
          })),
        ],
      });

      const result = await chat.sendMessage(message);
      return {
        response: result.response.text(),
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      console.error('Gemini Chat Error:', error.message);
      throw new Error(`Failed to chat: ${error.message}`);
    }
  }

  async optimizeItinerary(itinerary: any, constraints: any = {}): Promise<any> {
    if (!this.enabled || !this.model) {
      throw new Error('Gemini AI is not configured.');
    }

    const prompt = `Phân tích và tối ưu hóa lịch trình du lịch này:

## Lịch trình hiện tại:
${JSON.stringify(itinerary, null, 2)}

## Ràng buộc:
${JSON.stringify(constraints, null, 2)}

Hãy tối ưu hóa:
1. Sắp xếp lại thứ tự để giảm di chuyển
2. Cân bằng chi phí giữa các ngày
3. Đảm bảo thời gian nghỉ ngơi hợp lý
4. Thêm gợi ý backup cho trường hợp thời tiết xấu

Trả về JSON (KHÔNG markdown wrapper) với cùng format lịch trình + thêm field "optimizationNotes": ["Ghi chú 1", ...].`;

    try {
      const result = await this.model.generateContent(prompt);
      const text = result.response.text();

      let jsonStr = text;
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) jsonStr = jsonMatch[1];

      return JSON.parse(jsonStr.trim());
    } catch (error: any) {
      console.error('Gemini Optimize Error:', error.message);
      throw new Error(`Failed to optimize: ${error.message}`);
    }
  }
}

export default new GeminiService();
