export interface SeedItineraryItem {
  placeName?: string; // Tên của địa điểm trong SEED_PLACES để lookup lấy placeId
  title: string;
  category: "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY" | "TRANSPORT";
  startTime: string;
  estimatedCostVnd: number;
  description: string;
  includedInPackage?: boolean;
}

export interface SeedItineraryDay {
  dayIndex: number;
  estimatedCostVnd: number;
  items: SeedItineraryItem[];
}

export interface SeedItinerary {
  title: string;
  city: string;
  days: number;
  people: number;
  totalBudgetVnd: number;
  budgetCapVnd?: number;
  isPublic?: boolean;
  shareSlug?: string;
  itineraryDays: SeedItineraryDay[];
}

export const SEED_TRIPS: SeedItinerary[] = [
  // 1. Chuyến đi Đà Lạt
  {
    title: "Đà Lạt 3N2Đ: Săn mây đồi chè, cà phê thung lũng & ẩm thực phố núi",
    city: "Đà Lạt",
    days: 3,
    people: 2,
    totalBudgetVnd: 4650000,
    budgetCapVnd: 5000000,
    isPublic: true,
    shareSlug: "da-lat-3n2d-san-may-ca-phe",
    itineraryDays: [
      {
        dayIndex: 1,
        estimatedCostVnd: 1680000,
        items: [
          {
            placeName: "Khách Sạn Colline Đà Lạt",
            title: "Nhận phòng tại Khách Sạn Colline Đà Lạt",
            category: "HOTEL",
            startTime: "09:00",
            estimatedCostVnd: 1350000,
            description: "Gửi hành lý tại quầy lễ tân khách sạn trung tâm, nghỉ ngơi sau chuyến xe buýt / máy bay.",
            includedInPackage: true,
          },
          {
            placeName: "Bánh Mì Xíu Mại Ri 79",
            title: "Ăn sáng Bánh Mì Xíu Mại Ri 79",
            category: "RESTAURANT",
            startTime: "09:45",
            estimatedCostVnd: 70000,
            description: "Thưởng thức chén xíu mại nóng ấm béo ngậy kèm bánh mì giòn tan chuẩn phong vị Đà Lạt sớm mai.",
          },
          {
            placeName: "Ga Đà Lạt",
            title: "Tham quan Ga Đà Lạt cổ kính",
            category: "ATTRACTION",
            startTime: "11:00",
            estimatedCostVnd: 100000,
            description: "Check-in nhà ga xe lửa răng cưa cổ nhất Đông Dương, chụp ảnh cùng đầu tàu hơi nước cổ.",
          },
          {
            placeName: "Quảng trường Lâm Viên",
            title: "Dạo chơi Quảng trường Lâm Viên & Hồ Xuân Hương",
            category: "ATTRACTION",
            startTime: "15:00",
            estimatedCostVnd: 0,
            description: "Check-in hai biểu tượng bông dã quỳ và nụ Atiso khổng lồ hướng ra hồ Xuân Hương lộng gió.",
          },
          {
            placeName: "Lẩu Gà Lá É Tao Ngộ",
            title: "Ăn tối Lẩu Gà Lá É Tao Ngộ",
            category: "RESTAURANT",
            startTime: "18:30",
            estimatedCostVnd: 250000,
            description: "Nồi lẩu gà nóng hổi xua tan cái lạnh cao nguyên, nước dùng ngọt thanh the mát vị lá é rừng.",
          },
          {
            placeName: "Bánh Tráng Nướng Dì Đinh",
            title: "Ăn vặt Bánh Tráng Nướng Dì Đinh & Chợ đêm",
            category: "RESTAURANT",
            startTime: "20:30",
            estimatedCostVnd: 60000,
            description: "Thưởng thức 'Pizza Đà Lạt' giòn rụm thơm phức và dạo bước trong không khí náo nhiệt chợ đêm.",
          },
        ],
      },
      {
        dayIndex: 2,
        estimatedCostVnd: 2150000,
        items: [
          {
            placeName: "Săn Mây Đồi Đa Phú & Cắm Trại",
            title: "Săn mây bình minh tại Đồi Đa Phú",
            category: "ACTIVITY",
            startTime: "05:00",
            estimatedCostVnd: 150000,
            description: "Đón bình minh rực rỡ và ngắm nhìn biển mây bồng bềnh cuộn trôi qua các sườn đồi thông.",
          },
          {
            placeName: "Tiệm Cà Phê Túi Mơ To",
            title: "Thưởng thức cà phê ngắm thung lũng tại Túi Mơ To",
            category: "RESTAURANT",
            startTime: "08:30",
            estimatedCostVnd: 150000,
            description: "Ngồi giữa vườn cúc họa mi trắng tinh khôi, nhâm nhi tách latte thơm nồng và ngắm đồi thông xa xa.",
          },
          {
            placeName: "Trượt Máng Alpine Coaster Thác Datanla",
            title: "Trải nghiệm máng trượt xuyên rừng Thác Datanla",
            category: "ACTIVITY",
            startTime: "11:00",
            estimatedCostVnd: 360000,
            description: "Trượt máng tốc độ uốn lượn ngoạn mục qua rừng thông nguyên sinh và chiêm ngưỡng thác nước hùng vĩ.",
          },
          {
            placeName: "Lẩu Bò Ba Toa Quán Gỗ",
            title: "Ăn trưa Lẩu Bò Quán Gỗ Ba Toa",
            category: "RESTAURANT",
            startTime: "13:30",
            estimatedCostVnd: 300000,
            description: "Hương vị lẩu bò gia truyền đậm đà ngập tràn thịt nạm, gân và đuôi bò mềm chấm chao cay xé lưỡi.",
          },
          {
            placeName: "Chèo Thuyền SUP Hồ Tuyền Lâm",
            title: "Chèo thuyền SUP ngắm hoàng hôn Hồ Tuyền Lâm",
            category: "ACTIVITY",
            startTime: "16:00",
            estimatedCostVnd: 700000,
            description: "Lướt nhẹ mái chèo trên mặt hồ tĩnh lặng soi bóng rừng phong và đón ánh hoàng hôn ngũ sắc tuyệt đẹp.",
          },
          {
            placeName: "Dinh 1 Bảo Đại (King Palace)",
            title: "Ăn tối lãng mạn & dạo phố đêm Đà Lạt",
            category: "RESTAURANT",
            startTime: "19:30",
            estimatedCostVnd: 300000,
            description: "Ăn tối ấm cúng và thưởng thức ly sữa đậu nành nóng hổi bên bờ hồ Xuân Hương se lạnh.",
          },
        ],
      },
      {
        dayIndex: 3,
        estimatedCostVnd: 820000,
        items: [
          {
            placeName: "Chùa Linh Phước (Chùa Ve Chai)",
            title: "Chiêm bái Chùa Ve Chai (Linh Phước)",
            category: "ATTRACTION",
            startTime: "08:30",
            estimatedCostVnd: 0,
            description: "Chiêm ngưỡng công trình khảm sành sứ kỷ lục Việt Nam với con rồng dài 49m và tháp chuông 7 tầng linh thiêng.",
          },
          {
            placeName: "Dinh 1 Bảo Đại (King Palace)",
            title: "Tham quan Dinh 1 Bảo Đại",
            category: "ATTRACTION",
            startTime: "10:30",
            estimatedCostVnd: 180000,
            description: "Dạo bước giữa rừng thông và chiêm ngưỡng kiến trúc Pháp cổ điển xa hoa của vị hoàng đế cuối cùng.",
          },
          {
            placeName: "Quảng trường Lâm Viên",
            title: "Mua sắm đặc sản mứt dâu & trà Atiso làm quà",
            category: "ACTIVITY",
            startTime: "13:00",
            estimatedCostVnd: 500000,
            description: "Chọn mua các loại mứt hoa quả sấy dẻo, trà Atiso túi lọc và dâu tây tươi sạch tại các cửa hàng uy tín.",
          },
          {
            title: "Check-out khách sạn & khởi hành về",
            category: "TRANSPORT",
            startTime: "15:00",
            estimatedCostVnd: 140000,
            description: "Di chuyển ra bến xe / sân bay Liên Khương, khép lại hành trình 3N2Đ đáng nhớ tại phố sương mù.",
          },
        ],
      },
    ],
  },

  // 2. Chuyến đi Đà Nẵng & Hội An
  {
    title: "Đà Nẵng & Hội An 3N2Đ: Nắng vàng biển xanh & Đêm hoa đăng phố cổ",
    city: "Đà Nẵng",
    days: 3,
    people: 2,
    totalBudgetVnd: 5600000,
    budgetCapVnd: 6000000,
    isPublic: true,
    shareSlug: "da-nang-hoi-an-3n2d-bien-xanh-pho-co",
    itineraryDays: [
      {
        dayIndex: 1,
        estimatedCostVnd: 2280000,
        items: [
          {
            placeName: "Khách Sạn Mường Thanh Luxury Đà Nẵng",
            title: "Check-in Khách Sạn Mường Thanh Luxury view biển",
            category: "HOTEL",
            startTime: "09:30",
            estimatedCostVnd: 1650000,
            description: "Nhận phòng view biển trực diện bãi biển Mỹ Khê, nghỉ ngơi ngắm sóng biển dạt dào.",
            includedInPackage: true,
          },
          {
            placeName: "Mì Quảng Bà Mua",
            title: "Ăn trưa Mì Quảng Bà Mua",
            category: "RESTAURANT",
            startTime: "11:30",
            estimatedCostVnd: 110000,
            description: "Tô mì Quảng tôm ếch đậm đà rắc đậu phộng thơm phức ăn kèm bánh tráng mè nướng giòn.",
          },
          {
            placeName: "Bán Đảo Sơn Trà & Chùa Linh Ứng",
            title: "Khám phá Bán đảo Sơn Trà & Viếng Phật Bà Linh Ứng",
            category: "ATTRACTION",
            startTime: "14:30",
            estimatedCostVnd: 0,
            description: "Cung đường ven biển ngắm toàn cảnh vịnh Đà Nẵng, chiêm ngưỡng tượng Phật Bà Quan Âm 67m uy nghiêm.",
          },
          {
            placeName: "Bãi Biển Mỹ Khê",
            title: "Tắm biển & dạo mát bãi cát trắng Mỹ Khê",
            category: "ATTRACTION",
            startTime: "16:30",
            estimatedCostVnd: 0,
            description: "Hòa mình vào làn nước trong xanh của một trong những bãi biển đẹp nhất hành tinh.",
          },
          {
            placeName: "Hải Sản Năm Đảnh",
            title: "Ăn tối Hải Sản Năm Đảnh tươi sống",
            category: "RESTAURANT",
            startTime: "18:30",
            estimatedCostVnd: 360000,
            description: "Thưởng thức các món ốc hương xào bơ tỏi, ghẹ hấp xả, mực chiên mắm thơm lừng vừa cập bến.",
          },
          {
            placeName: "Cầu Rồng Đà Nẵng",
            title: "Ngắm Cầu Rồng phun lửa & dạo sông Hàn về đêm",
            category: "ATTRACTION",
            startTime: "20:45",
            estimatedCostVnd: 160000,
            description: "Chiêm ngưỡng màn biểu diễn phun lửa và phun nước tráng lệ của chú rồng thép khổng lồ bắc qua sông Hàn.",
          },
        ],
      },
      {
        dayIndex: 2,
        estimatedCostVnd: 1720000,
        items: [
          {
            placeName: "Bánh Tráng Cuốn Thịt Heo Quán Trần",
            title: "Ăn trưa Bánh Tráng Cuốn Thịt Heo Quán Trần",
            category: "RESTAURANT",
            startTime: "11:00",
            estimatedCostVnd: 280000,
            description: "Đặc sản thịt heo hai đầu da cuộn rau sống rừng tươi rói chấm mắm nêm đậm đà trứ danh xứ Quảng.",
          },
          {
            placeName: "Phố Cổ Hội An",
            title: "Di chuyển đến Phố Cổ Hội An & Dạo bước ngắm nhà cổ",
            category: "ATTRACTION",
            startTime: "14:00",
            estimatedCostVnd: 240000,
            description: "Mua vé tham quan các di tích tiêu biểu: Hội quán Phúc Kiến, Nhà cổ Tấn Ký, Nhà cổ Phùng Hưng.",
          },
          {
            placeName: "Chùa Cầu Nhật Bản",
            title: "Check-in Chùa Cầu 400 năm tuổi",
            category: "ATTRACTION",
            startTime: "16:00",
            estimatedCostVnd: 0,
            description: "Biểu tượng lịch sử văn hóa vô giá của phố cổ Hội An in trên tờ tiền 20.000 VNĐ.",
          },
          {
            placeName: "Trà Thảo Mộc Nước Mót Hội An",
            title: "Giải khát Trà thảo mộc hoa sen Nước Mót",
            category: "RESTAURANT",
            startTime: "17:00",
            estimatedCostVnd: 40000,
            description: "Thưởng thức ly trà sả chanh quế thơm mát điểm cánh sen hồng thanh nhã giữa phố đi bộ.",
          },
          {
            placeName: "Cơm Gà Bà Buội",
            title: "Ăn tối Cơm Gà Bà Buội gia truyền",
            category: "RESTAURANT",
            startTime: "18:00",
            estimatedCostVnd: 120000,
            description: "Dĩa cơm gà hạt vàng dẻo thơm, thịt gà ta xé bóp gỏi chua ngọt ăn kèm chén súp nóng hổi.",
          },
          {
            placeName: "Thuyền Thả Hoa Đăng Sông Hoài",
            title: "Thả đèn hoa đăng lung linh trên dòng sông Hoài",
            category: "ACTIVITY",
            startTime: "19:30",
            estimatedCostVnd: 300000,
            description: "Ngồi thuyền gỗ bồng bềnh giữa dòng sông lung linh ánh nến hoa đăng và ngắm phố cổ về đêm.",
          },
          {
            placeName: "Cao Lầu Bá Lễ",
            title: "Thưởng thức Cao lầu đêm & Chợ đêm Hội An",
            category: "RESTAURANT",
            startTime: "21:00",
            estimatedCostVnd: 90000,
            description: "Tô cao lầu dai giòn sần sật với thịt xá xíu đậm đà kết thúc buổi tối phố Hội trọn vẹn.",
          },
        ],
      },
      {
        dayIndex: 3,
        estimatedCostVnd: 1600000,
        items: [
          {
            placeName: "Khu Du Lịch Sun World Ba Na Hills",
            title: "Chinh phục Cầu Vàng trên đỉnh Bà Nà Hills",
            category: "ACTIVITY",
            startTime: "08:30",
            estimatedCostVnd: 1400000,
            description: "Tuyến cáp treo đạt nhiều kỷ lục thế giới đưa du khách đến cây Cầu Vàng kỳ vĩ và Làng Pháp mộng mơ giữa biển mây.",
          },
          {
            placeName: "Bánh Mì Phượng Hội An",
            title: "Ăn nhẹ Bánh Mì Phượng trứ danh",
            category: "RESTAURANT",
            startTime: "14:00",
            estimatedCostVnd: 70000,
            description: "Bánh mì giòn rụm ngập sốt bơ pate thịt nướng theo công thức nổi tiếng thế giới.",
          },
          {
            title: "Mua quà đặc sản Đà Nẵng & tạm biệt miền Trung",
            category: "ACTIVITY",
            startTime: "15:30",
            estimatedCostVnd: 130000,
            description: "Ghé chợ Hàn mua chả bò Đà Nẵng, mực một nắng, bánh khô mè Cẩm Lệ trước khi ra sân bay.",
          },
        ],
      },
    ],
  },

  // 3. Chuyến đi Cố Đô Huế
  {
    title: "Huế 2N1Đ: Nét trầm mặc Cố Đô & Khám phá Di sản Triều Nguyễn",
    city: "Huế",
    days: 2,
    people: 2,
    totalBudgetVnd: 3400000,
    budgetCapVnd: 4000000,
    isPublic: true,
    shareSlug: "hue-2n1d-di-san-trieu-nguyen",
    itineraryDays: [
      {
        dayIndex: 1,
        estimatedCostVnd: 2840000,
        items: [
          {
            placeName: "Khách Sạn Silk Path Grand Hue Hotel",
            title: "Check-in Khách Sạn Silk Path Grand Huế 5 sao",
            category: "HOTEL",
            startTime: "09:00",
            estimatedCostVnd: 2400000,
            description: "Nhận phòng khách sạn phong cách hoàng gia quý phái ngay trung tâm thành phố Huế.",
            includedInPackage: true,
          },
          {
            placeName: "Bún Bò Huế Mụ Rơi",
            title: "Ăn trưa Bún Bò Huế Mụ Rơi chuẩn vị gốc",
            category: "RESTAURANT",
            startTime: "11:00",
            estimatedCostVnd: 100000,
            description: "Tô bún bò nóng hổi thơm nức mùi mắm ruốc, chả cua quết tươi ngon và bắp bò mềm ngọt.",
          },
          {
            placeName: "Đại Nội Kinh Thành Huế",
            title: "Tham quan Hoàng Cung Đại Nội Huế",
            category: "ATTRACTION",
            startTime: "14:00",
            estimatedCostVnd: 400000,
            description: "Khám phá Ngọ Môn, Điện Thái Hòa, Thế Miếu, Tử Cấm Thành uy nghiêm lưu dấu 143 năm triều Nguyễn.",
          },
          {
            placeName: "Chùa Thiên Mụ",
            title: "Viếng Chùa Thiên Mụ cổ kính bên sông Hương",
            category: "ATTRACTION",
            startTime: "16:45",
            estimatedCostVnd: 0,
            description: "Ngôi cổ tự hơn 400 năm tuổi với tháp Phước Duyên soi bóng dòng sông Hương trong ánh tà dương.",
          },
          {
            placeName: "Du Thuyền Thuyền Rồng Nghe Ca Huế Sông Hương",
            title: "Đi thuyền rồng & Nghe Ca Huế trên sông Hương",
            category: "ACTIVITY",
            startTime: "19:00",
            estimatedCostVnd: 240000,
            description: "Trải nghiệm văn hóa tao nhã: du ngoạn sông Hương về đêm, lắng nghe những điệu ca Huế truyền cảm và thả hoa đăng cầu an.",
          },
        ],
      },
      {
        dayIndex: 2,
        estimatedCostVnd: 560000,
        items: [
          {
            placeName: "Lăng Vua Khải Định (Ứng Lăng)",
            title: "Chiêm ngưỡng tuyệt tác kiến trúc Lăng Khải Định",
            category: "ATTRACTION",
            startTime: "08:30",
            estimatedCostVnd: 300000,
            description: "Công trình đỉnh cao của nghệ thuật ghép mảnh sành sứ và thủy tinh độc nhất vô nhị trên sườn núi Châu Chữ.",
          },
          {
            placeName: "Bánh Bèo - Nậm - Lọc Quán Bà Đỏ",
            title: "Ăn trưa mẹt bánh Huế gia truyền Bà Đỏ",
            category: "RESTAURANT",
            startTime: "11:30",
            estimatedCostVnd: 140000,
            description: "Thưởng thức đĩa bánh bèo chén tôm chà giòn rụm, bánh nậm mềm thơm và bánh lọc tôm thịt trong veo.",
          },
          {
            title: "Mua đặc sản mè xửng & trà Cung Đình chợ Đông Ba",
            category: "ACTIVITY",
            startTime: "13:30",
            estimatedCostVnd: 120000,
            description: "Ghé chợ Đông Ba chọn mua mè xửng dẻo, nem chua Huế, hạt sen hồ Tịnh Tâm làm quà cho gia đình.",
          },
        ],
      },
    ],
  },
];
